"use server"

import {headers} from "next/headers";
import * as subscriptions from "@/server/dynamo";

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
    if (!await subscriptions.allowSubscriptionRequest(address)) return {success: true};

    const result = await subscriptions.submitEmail(email.toLowerCase());
    if (!result.success && result.error !== subscriptions.alreadySubscribed) {
        return {success: false, error: "Could not send the confirmation email. Please try again."};
    }
    return {success: true};
}
