import {ConditionalCheckFailedException} from "@aws-sdk/client-dynamodb";
import {createUnsubscribeLink, getDb} from "@/server/dynamo";
import {getAllArticleParams, getArticleMetaData} from "@/articles/getArticles";
import {sendEmail} from "@/server/email";
import {createNewArticleEmailTemplate} from "@/app/api/post-deploy/emailBuilder";

export async function GET(request: Request) {
    const authHeader = request.headers.get('authorization');
    const secret = process.env.CRON_SECRET;
    if (!secret || authHeader !== `Bearer ${secret}`) {
        return new Response('Unauthorized', {
            status: 401,
        });
    }

    const result = await sendNewArticleEmail();
    if (!result.ok) {
        return new Response('Failed to send article notification emails', {
            status: 500,
        });
    }

    return new Response('Request validated', {
        status: 200,
    });
}

const ARTICLE_LIST_ID = "1" as const;

async function getAllEmails() {
    const {Email} = await getDb();
    const {data} = await Email.scan
        .where(({email}, {exists}) => exists(email))
        .go({pages: "all"});

    return data;
}


async function getMissingArticleMetaData(missingArticles: string[]) {
    const articleMetaData = await Promise.all(missingArticles.map(article => getArticleMetaData(article)));

    const nonNullArticleMetaData = articleMetaData
        .filter(metadata => metadata !== null)
        .filter(metadata => metadata.show);

    const nullMetadata = articleMetaData.filter(metadata => metadata === null)

    if (nullMetadata.length > 0) {
        console.warn(`A missing article failed to have its metadata fetched, which is one of ${JSON.stringify(missingArticles)}`)
    }

    return nonNullArticleMetaData;
}

async function sendNewArticleEmail(): Promise<{ ok: true } | { ok: false; failedCount: number }> {
    const {ArticleList} = await getDb();

    const result = await ArticleList.get({id: ARTICLE_LIST_ID}).go();

    let articles: string[] = []
    if (result.data) {
        articles = result.data.articles;
    }

    const existingArticles = await getAllArticleParams();
    const missingArticles = existingArticles.filter(article => !articles.includes(article));

    if (missingArticles.length === 0) {
        console.log("No new articles have been published. Skipping sending emails.")
        return {ok: true};
    }

    const articleMetaData = await getMissingArticleMetaData(missingArticles);

    if (articleMetaData.length === 0) {
        console.log("No new visible articles have been published. Skipping sending emails.");
        return {ok: true};
    }

    const emails = await getAllEmails();
    const confirmedEmails = emails.filter(
        (record): record is typeof record & { email: string } => Boolean(record.email)
    );

    if (confirmedEmails.length === 0) {
        console.log("No users with confirmed emails to send emails to.")
        return {ok: true};
    }

    const updatedArticles = [...articles, ...articleMetaData.map(article => article.folder)];
    function replaceArticles(previous: string[], next: string[]) {
        return ArticleList.put({id: ARTICLE_LIST_ID, articles: next})
            .where((fields, {size, escape}) => `${size(fields.articles)} = ${escape(previous.length)}`)
            .go({originalErr: true});
    }

    try {
        if (result.data) {
            await replaceArticles(articles, updatedArticles);
        } else {
            await ArticleList.create({id: ARTICLE_LIST_ID, articles: updatedArticles}).go({originalErr: true});
        }
    } catch (error) {
        if (error instanceof ConditionalCheckFailedException) {
            console.log("Another run has claimed these articles.");
            return {ok: true};
        }
        throw error;
    }

    let failedCount = 0;

    for (const emailRecord of confirmedEmails) {
        const unsubscribeLink = await createUnsubscribeLink(emailRecord.email, emailRecord.id);
        const sendResult = await sendEmail({
            to: emailRecord.email,
            subject: "Dominic's Blog - New Article Posted",
            textBody: "Dominic has posted an article!",
            htmlBody: createNewArticleEmailTemplate(articleMetaData, unsubscribeLink)
        });
        if (!sendResult.success) {
            failedCount++;
        }
    }

    if (failedCount === confirmedEmails.length) {
        await replaceArticles(updatedArticles, articles);
    }

    if (failedCount > 0) {
        console.error(`Failed to send ${failedCount} of ${confirmedEmails.length} article notifications.`);
        return {ok: false, failedCount};
    }
    return {ok: true};
}


