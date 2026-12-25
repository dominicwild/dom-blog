"use server"

import * as subscriptions from "@/server/dynamo";

// Every export here can be called by anyone on the internet, so only the three form actions belong in this file.
export async function submitEmail(email: string) {
    return subscriptions.submitEmail(email);
}

export async function confirmEmailSubscription(id: string, email: string) {
    return subscriptions.confirmEmailSubscription(id, email);
}

export async function removeEmailSubscription(id: string, email: string) {
    return subscriptions.removeEmailSubscription(id, email);
}
