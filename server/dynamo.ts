"use server"

import {Entity} from "electrodb";
import {DynamoDBClient} from "@aws-sdk/client-dynamodb";
import {createHmac} from "node:crypto";
import {sendEmail, type SendEmailResult} from "@/server/email";
import {siteUrl} from "@/app/seo";

const dbCache = new Map<string, ReturnType<typeof createDb>>();

function createDb(table: string | undefined) {
    const client = new DynamoDBClient({
        region: "eu-west-1"
    });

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

    return {Email, ArticleList};
}

export async function getDb() {
    const table = process.env.DYNAMO_TABLE_NAME;
    const endpoint = process.env.AWS_ENDPOINT_URL_DYNAMODB ?? "";
    const cacheKey = `${table ?? ""}|${endpoint}`;
    let cached = dbCache.get(cacheKey);
    if (!cached) {
        cached = createDb(table);
        dbCache.set(cacheKey, cached);
    }
    return cached;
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

    const createdNewRecord = !existingRecord;
    const recordId = existingRecord
        ? existingRecord.id
        : (await db.Email.put({emailHash}).go()).data.id;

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

    if (!emailResult.success && createdNewRecord) {
        await db.Email.delete({emailHash}).go();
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