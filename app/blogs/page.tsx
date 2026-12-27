import React from 'react';
import BlogRootPageContent from "@/app/blogs/_components/PageContent";
import {getArticleCardData} from "@/articles/getArticles";
import type {Metadata} from "next";
import {absoluteUrl, siteDescription, siteImage, siteName} from "@/app/seo";

export const metadata: Metadata = {
    title: "Articles",
    description: siteDescription,
    alternates: {
        canonical: "/blogs",
    },
    openGraph: {
        type: "website",
        url: absoluteUrl("/blogs"),
        siteName,
        title: `Articles | ${siteName}`,
        description: siteDescription,
        images: [{url: absoluteUrl(siteImage), width: 1024, height: 1024, alt: siteName}],
    },
    twitter: {
        card: "summary_large_image",
        title: `Articles | ${siteName}`,
        description: siteDescription,
        images: [absoluteUrl(siteImage)],
    },
};

const Page = async () => {
    const blogs = await getArticleCardData()
    return (
        <div>
            <BlogRootPageContent blogs={blogs}/>
        </div>
    );
};

export default Page;
