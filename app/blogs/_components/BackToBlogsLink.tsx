"use client";

import {usePathname} from "next/navigation";
import {ArrowLeft} from "lucide-react";
import {UnderlineLink} from "@/app/_components/UnderlineLink";

const blogIndexPath = "/blogs";

export function BackToBlogsLink() {
    if (usePathname() === blogIndexPath) {
        return null;
    }

    return (
        <UnderlineLink href={blogIndexPath}
                       className="text-slate-400 hover:text-white transition-colors py-1"
        >
            <div className={"flex items-center"}>
                <ArrowLeft className={"mr-2"}/>
                Back to Blogs
            </div>
        </UnderlineLink>
    );
}
