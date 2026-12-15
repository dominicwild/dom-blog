export function getProductionBaseUrl(): string {
    const rawUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
    if (!rawUrl) {
        throw new Error("VERCEL_PROJECT_PRODUCTION_URL is not configured.");
    }

    const withProtocol = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    return new URL(withProtocol).toString().replace(/\/+$/, "");
}
