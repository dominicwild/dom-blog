import * as fs from "node:fs";
import path from "node:path";
import {cache} from "react";
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkStringify from 'remark-stringify';
import strip from 'strip-markdown';

export type ArticleMetaData = {
    title: string,
    description: string,
    icon?: string,
    tags: string[],
    image?: string,
    date: Date,
    dateModified?: Date,
    show?: boolean
}

const articlesDirectory = "articles";

function fetchArticleDirectories() {
    const fileNames = fs.readdirSync(articlesDirectory)
    const articleDirs: string[] = []

    for (const fileName of fileNames) {
        const fileToCheck = path.join(articlesDirectory, fileName);
        const fileInfo = fs.statSync(fileToCheck)
        if (fileInfo.isDirectory()) {
            articleDirs.push(fileName)
        }
    }
    return articleDirs;
}

export async function getAllArticleParams() {
    return fetchArticleDirectories();
}

async function getReadingTimeEstimation(markdown: string) {
    const text = await unified()
        .use(remarkParse)
        .use(strip, {keep: ['text']}) // removes formatting, tables, HTML
        .use(remarkStringify)
        .process(markdown)

    const allWords = String(text).split(/\s+/).map(word => word.trim());
    const filteredWords = allWords.filter(word =>
        word.length > 0
        && !word.match(/[^\w\s]/)
        && word.length < 20
    );
    const wordsPerMinute = 220
    return Math.max(1, Math.round(filteredWords.length / wordsPerMinute));
}

export async function getVisibleArticleSummaries() {
    const articleDirs = fetchArticleDirectories();
    const summaries = await Promise.all(
        articleDirs.map(async (dir) => {
            const metadata = await getMetadataForArticle(dir);
            return {
                ...metadata,
                folder: dir,
            };
        })
    );
    return summaries
        .filter((article) => Boolean(article.show))
        .sort(byArticleDateDescending());
}

export async function getArticleCardData() {
    const visibleArticles = await getVisibleArticleSummaries();

    const cardData = visibleArticles.map(async (metadata) => {
        const markdownFilePath = path.join(articlesDirectory, metadata.folder, "article.md");
        const content = fs.readFileSync(markdownFilePath, "utf8");
        const timeToReadMinutes = await getReadingTimeEstimation(content);

        return {
            ...metadata,
            timeToReadMinutes
        };
    });

    return Promise.all(cardData);
}

async function getMetadataForArticle(dir: string) {
    return (await import(`../${articlesDirectory}/${dir}/metadata`)).default as ArticleMetaData;
}

export type RecentArticles = ReturnType<typeof getRecentArticlesMetadata>
export type RecentArticle = Awaited<ReturnType<typeof getRecentArticlesMetadata>>[number]

function byArticleDateDescending() {
    return (metadata: { date: Date }, metadata2: {
        date: Date
    }) => -(metadata.date.getTime() - metadata2.date.getTime());
}

export async function getRecentArticlesMetadata() {
    const visibleArticles = await getVisibleArticleSummaries();
    return visibleArticles.slice(0, 3);
}

export const getArticleMetaData = cache(async (folderName: string) => {
    const articleFolderFilePath = path.join(articlesDirectory, folderName);
    if (!fs.existsSync(articleFolderFilePath)) {
        return null;
    }

    const stat = fs.statSync(articleFolderFilePath)
    if (!stat.isDirectory()) {
        return null;
    }

    const metadata = await getMetadataForArticle(folderName);

    const markdownFilePath = path.join(articlesDirectory, folderName, "article.md");
    const markdownContent = fs.readFileSync(markdownFilePath, "utf8");
    return {
        ...metadata,
        content: markdownContent,
        folder: folderName,
    }
});
