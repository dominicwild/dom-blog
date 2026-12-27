"use server"

import {headers} from "next/headers";
import * as subscriptions from "@/server/dynamo";

// Every export here can be called by anyone on the internet, so only the three form actions belong in this file.
export async function confirmEmailSubscription(id: string, email: string) {
    return subscriptions.confirmEmailSubscription(id, email);
}

export async function removeEmailSubscription(id: string, email: string) {
    return subscriptions.removeEmailSubscription(id, email);
}

export async function subscribe(email: string): Promise<subscriptions.SubscriptionActionResult> {
    if (typeof email !== "string" || email.length > 254 || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) {
        return {success: false, error: "Enter a valid email address."};
    }

    const address = (await headers()).get("x-forwarded-for")?.split(",")[0].trim();
    if (!address) throw new Error("Missing subscription request address");
    if (!await subscriptions.allowSubscriptionRequest(address)) {
        return {success: false, error: "Too many requests. Try again in an hour."};
    }

    return subscriptions.submitEmail(email);
}
