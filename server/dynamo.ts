import {Entity} from "electrodb";
import {ConditionalCheckFailedException, DynamoDBClient} from "@aws-sdk/client-dynamodb";
import {createHmac} from "node:crypto";
import {sendEmail, type SendEmailResult} from "@/server/email";
import {siteUrl} from "@/app/seo";

export async function getDb() {

    const client = new DynamoDBClient({
        region: "eu-west-1"
    });

    const table = process.env.DYNAMO_TABLE_NAME;

    const Email = new Entity(
        {
            model: {
                entity: "emails",
                version: "1",
                service: "blog",
            },
            attributes: {
                id: {
                    type: "string",
                    required: true,
                    default: () => crypto.randomUUID()
                },
                email: {
                    type: "string",
                },
                emailHash: {
                    type: "string",
                    required: true,
                },
                lastResentAt: {type: "number"},
                createdAt: {
                    type: "number",
                    required: true,
                    default: () => Date.now(),
                }
            },
            indexes: {
                byEmailHash: {
                    pk: {
                        field: "pk",
                        composite: ["emailHash"]
                    },
                    sk: {
                        field: "sk",
                        composite: ["emailHash"]
                    }
                },
                byId: {
                    index: "gsi1pk-gsi1sk-index",
                    pk: {
                        field: "gsi1pk",
                        composite: ["id"]
                    },
                    sk: {
                        field: "gsi1sk",
                        composite: ["id"]
                    }
                }
            },
        },
        {client, table},
    );

    const ArticleList = new Entity(
        {
            model: {
                entity: "articleList",
                version: "1",
                service: "blog",
            },
            attributes: {
                id: {
                    type: "string",
                    required: true,
                },
                articles: {
                    type: "list",
                    items: {
                        type: "string",
                    },
                    required: true,
                },
            },
            indexes: {
                byId: {
                    pk: {
                        field: "pk",
                        composite: ["id"]
                    },
                    sk: {
                        field: "sk",
                        composite: ["id"]
                    }
                },
            },
        },
        {client, table},
    );

    const SubscriptionRequests = new Entity({
        model: {entity: "subscriptionRequests", version: "1", service: "blog"},
        attributes: {
            source: {type: "string", required: true},
            hour: {type: "number", required: true},
            count: {type: "number", required: true},
        },
        indexes: {
            bySource: {
                pk: {field: "pk", composite: ["source"]},
                sk: {field: "sk", composite: ["source"]},
            },
        },
    }, {client, table});

    return {Email, ArticleList, SubscriptionRequests}
}

function hash(value: string) {
    return createHmac("sha256", process.env.HASH_KEY!).update(value).digest("hex");
}

function createEmailConfirmationLink(email: string, id: string) {
    return `${siteUrl}/confirm?email=${encodeURIComponent(email)}&id=${encodeURIComponent(id)}`;
}

export async function createUnsubscribeLink(email: string, id: string) {
    return `${siteUrl}/unsubscribe?email=${encodeURIComponent(email)}&id=${encodeURIComponent(id)}`;
}

export type SubscriptionActionResult =
    | { success: true }
    | { success: false; error: string };

const hourMs = 60 * 60 * 1000;

export async function allowSubscriptionRequest(address: string) {
    const source = hash(address);
    // Requests arriving together compete to write the count, so the losers count again.
    for (let attempt = 0; attempt < 10; attempt++) {
        const outcome = await countSubscriptionRequest(source);
        if (outcome !== "overtaken") return outcome === "allowed";
    }
    return false;
}

async function countSubscriptionRequest(source: string): Promise<"allowed" | "refused" | "overtaken"> {
    const {SubscriptionRequests} = await getDb();
    const hour = Math.floor(Date.now() / hourMs);
    const {data} = await SubscriptionRequests.get({source}).go({consistent: true});
    const count = data?.hour === hour ? data.count : 0;
    if (count >= 10) return "refused";

    try {
        await SubscriptionRequests.put({source, hour, count: count + 1})
            .where((fields, {eq, notExists}) => data
                ? `${eq(fields.hour, data.hour)} AND ${eq(fields.count, data.count)}`
                : notExists(fields.source))
            .go({originalErr: true});
        return "allowed";
    } catch (error) {
        if (error instanceof ConditionalCheckFailedException) return "overtaken";
        throw error;
    }
}

export async function submitEmail(email: string): Promise<SendEmailResult> {
    const db = await getDb();

    const emailHash = hash(email);
    const emailExists = await db.Email.query.byEmailHash({
        emailHash
    }).go();

    const existingRecord = emailExists.data[0];
    if (existingRecord?.email) {
        return {success: false, error: "Email already exists"};
    }

    const recordId = existingRecord?.id ?? crypto.randomUUID();
    const now = Date.now();
    try {
        if (existingRecord) {
            const resendBefore = now - hourMs;
            await db.Email.put({...existingRecord, lastResentAt: now})
                .where(({id, email, lastResentAt}, {eq, notExists, lt}) =>
                    `${eq(id, recordId)} AND ${notExists(email)} AND (${notExists(lastResentAt)} OR ${lt(lastResentAt, resendBefore)})`)
                .go({originalErr: true});
        } else {
            await db.Email.create({emailHash, id: recordId}).go({originalErr: true});
        }
    } catch (error) {
        if (error instanceof ConditionalCheckFailedException) return {success: true};
        throw error;
    }

    const confirmationLink = createEmailConfirmationLink(email, recordId);
    const unsubscribeLink = await createUnsubscribeLink(email, recordId);

    const emailResult = await sendEmail({
        to: email,
        subject: "Confirm your subscription to Dominic's Blog",
        htmlBody: `
            <h1>Thanks for subscribing!</h1>
            <p>
                Please confirm your email at&#32;
                <a href="${confirmationLink}">this link</a>
                and then you will receive updates when articles are posted!
            </p>
            <p>Best regards,<br>Dominic</p>
            <small>If you wish to unsubscribe, use&#32;
            <a href="${unsubscribeLink}">this link</a>.
            </small>
        `,
        textBody: "Please confirm your email for blog updates. Best regards, Dominic"
    });

    if (!emailResult.success) {
        const undo = existingRecord
            ? db.Email.put(existingRecord)
                .where(({id, email, lastResentAt}, {eq, notExists}) =>
                    `${eq(id, recordId)} AND ${notExists(email)} AND ${eq(lastResentAt, now)}`)
                .go({originalErr: true})
            : db.Email.delete({emailHash})
                .where(({id, email, lastResentAt}, {eq, notExists}) =>
                    `${eq(id, recordId)} AND ${notExists(email)} AND ${notExists(lastResentAt)}`)
                .go({originalErr: true});
        await undo.catch(error => {
            if (!(error instanceof ConditionalCheckFailedException)) throw error;
        });
    }

    return emailResult;
}

export async function confirmEmailSubscription(id: string, email: string): Promise<SubscriptionActionResult> {
    const emailHash = hash(email);
    const db = await getDb();
    const {data} = await db.Email.query.byId({id}).go();

    if (data.length === 0) {
        return {success: false, error: "Could not find provided email address."};
    }
    if (data.length !== 1) {
        return {success: false, error: "Duplicate ID exists."};
    }

    const record = data[0];

    if (record.emailHash !== emailHash) {
        return {success: false, error: "Your email could not be verified."};
    }

    if (!record.email) {
        await db.Email.put({
            emailHash,
            id,
            email,
        }).go();
    }

    return {success: true};
}

export async function removeEmailSubscription(id: string, email: string): Promise<SubscriptionActionResult> {
    const emailHash = hash(email);
    const db = await getDb();
    const {data} = await db.Email.query.byId({id}).go();

    if (data.length === 0) {
        return {success: false, error: "Could not find provided email address."};
    }

    let deletedCount = 0;
    for (const record of data) {
        const isVerified = record.emailHash === emailHash;

        if (isVerified) {
            await db.Email.delete({
                emailHash: record.emailHash
            }).go();
            deletedCount++;
        }
    }

    if (deletedCount === 0) {
        return {success: false, error: "Your email could not be verified."};
    }

    return {success: true};
}