import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { setTestAwsEnv, startMockAwsServer, type MockAwsServer } from "./helpers/mockAws";

describe("email link generation", () => {
  let mockAws: MockAwsServer;

  before(async () => {
    mockAws = await startMockAwsServer();
    setTestAwsEnv(mockAws.url);
  });

  after(async () => {
    await mockAws.close();
  });

  it("includes https:// on confirmation, unsubscribe and article links when VERCEL_PROJECT_PRODUCTION_URL is a bare hostname", async () => {
    mockAws.reset();
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "blog.dominicwild.com";

    const { submitEmail, createUnsubscribeLink } = await import("@/server/dynamo");
    const { createNewArticleEmailTemplate } = await import("@/app/api/post-deploy/emailBuilder");

    await submitEmail("alice@example.com");
    assert.equal(mockAws.state.sesCalls.length, 1);

    const confirmHtml = mockAws.state.sesCalls[0].html ?? "";
    const confirmHrefs = [...confirmHtml.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(confirmHrefs.length, 2);
    assert.match(confirmHrefs[0], /^https:\/\/blog\.dominicwild\.com\/confirm\?email=alice%40example\.com&id=/);
    assert.match(confirmHrefs[1], /^https:\/\/blog\.dominicwild\.com\/unsubscribe\?email=alice%40example\.com&id=/);

    const unsubscribeUrl = await createUnsubscribeLink("alice@example.com", "sub-1");
    assert.equal(
      unsubscribeUrl,
      "https://blog.dominicwild.com/unsubscribe?email=alice%40example.com&id=sub-1"
    );

    const articleHtml = createNewArticleEmailTemplate(
      [
        {
          title: "The Boring Reality of AI",
          description: "Summary",
          tags: ["AI"],
          image: "/articles/boring-reality-of-ai/cover.webp",
          date: new Date("2026-01-01"),
          show: true,
          folder: "boring-reality-of-ai",
        },
      ],
      unsubscribeUrl
    );

    const articleHrefs = [...articleHtml.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(articleHrefs, [
      "https://blog.dominicwild.com/blogs/boring-reality-of-ai",
      "https://blog.dominicwild.com/blogs/boring-reality-of-ai",
      "https://blog.dominicwild.com",
      unsubscribeUrl,
    ]);

    const imgSrcs = [...articleHtml.matchAll(/src="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(imgSrcs, [
      "https://blog.dominicwild.com/articles/boring-reality-of-ai/cover.webp",
    ]);
  });

  it("does not double-prepend https:// when VERCEL_PROJECT_PRODUCTION_URL already includes a scheme", async () => {
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "https://blog.dominicwild.com/";

    const { createUnsubscribeLink } = await import("@/server/dynamo");
    const { createNewArticleEmailTemplate } = await import("@/app/api/post-deploy/emailBuilder");

    const unsubscribeUrl = await createUnsubscribeLink("alice@example.com", "sub-1");
    assert.equal(
      unsubscribeUrl,
      "https://blog.dominicwild.com/unsubscribe?email=alice%40example.com&id=sub-1"
    );

    const articleHtml = createNewArticleEmailTemplate(
      [
        {
          title: "The Boring Reality of AI",
          description: "Summary",
          tags: ["AI"],
          image: "/articles/boring-reality-of-ai/cover.webp",
          date: new Date("2026-01-01"),
          show: true,
          folder: "boring-reality-of-ai",
        },
        {
          title: "External Cover",
          description: "Summary",
          tags: ["AI"],
          image: "https://cdn.example.com/cover.webp",
          date: new Date("2026-01-02"),
          show: true,
          folder: "external-cover",
        },
        {
          title: "Protocol-Relative Cover",
          description: "Summary",
          tags: ["AI"],
          image: "//cdn.example.com/relative-cover.webp",
          date: new Date("2026-01-03"),
          show: true,
          folder: "protocol-relative-cover",
        },
      ],
      unsubscribeUrl
    );

    const imgSrcs = [...articleHtml.matchAll(/src="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(imgSrcs, [
      "https://blog.dominicwild.com/articles/boring-reality-of-ai/cover.webp",
      "https://cdn.example.com/cover.webp",
      "https://cdn.example.com/relative-cover.webp",
    ]);

    const articleHrefs = [...articleHtml.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(articleHrefs.every((href) => !href.startsWith("https://https://")));
    assert.ok(articleHrefs.includes("https://blog.dominicwild.com/blogs/boring-reality-of-ai"));
    assert.ok(articleHrefs.includes("https://blog.dominicwild.com"));
  });

  it("rejects missing or invalid VERCEL_PROJECT_PRODUCTION_URL without storing a pending email", async () => {
    mockAws.reset();
    const { getProductionBaseUrl } = await import("@/server/url");
    const { submitEmail } = await import("@/server/dynamo");

    process.env.VERCEL_PROJECT_PRODUCTION_URL = "   ";
    assert.throws(() => getProductionBaseUrl(), /VERCEL_PROJECT_PRODUCTION_URL is not configured/);
    await assert.rejects(() => submitEmail("charlie@example.com"), /VERCEL_PROJECT_PRODUCTION_URL/);
    assert.equal(mockAws.state.items.size, 0);

    process.env.VERCEL_PROJECT_PRODUCTION_URL = "https://";
    assert.throws(() => getProductionBaseUrl(), TypeError);
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "blog.dominicwild.com";
  });
});
