import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import {
  getStoredArticleList,
  putArticleList,
  putConfirmedSubscriber,
  setTestAwsEnv,
  startMockAwsServer,
  type MockAwsServer,
} from "./helpers/mockAws";

describe("post-deploy hidden article handling", () => {
  let mockAws: MockAwsServer;

  before(async () => {
    mockAws = await startMockAwsServer();
    setTestAwsEnv(mockAws.url);
  });

  after(async () => {
    await mockAws.close();
  });

  it("requires the daily job to be configured before processing articles", async () => {
    const { GET } = await import("@/app/api/post-deploy/route");
    const original = process.env.CRON_SECRET;
    assert.ok(original);
    try {
      delete process.env.CRON_SECRET;
      const response = await GET(new Request("http://localhost/api/post-deploy", {
        headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      }));
      assert.equal(response.status, 401);
    } finally {
      process.env.CRON_SECRET = original;
    }
  });

  it("does not send an empty email or mark a show:false article as announced", async () => {
    mockAws.reset();

    const { getAllArticleParams } = await import("@/articles/getArticles");
    const { GET } = await import("@/app/api/post-deploy/route");

    const allDirs = await getAllArticleParams();
    putConfirmedSubscriber(mockAws.state, {
      id: "sub-1",
      emailHash: "hash-1",
      email: "alice@example.com",
    });
    putArticleList(
      mockAws.state,
      allDirs.filter((dir) => dir !== "article1")
    );

    const response = await GET(
      new Request("http://localhost/api/post-deploy", {
        headers: { authorization: "Bearer test-cron-secret" },
      })
    );

    assert.equal(response.status, 200);
    assert.equal(mockAws.state.sesCalls.length, 0);
    assert.ok(!getStoredArticleList(mockAws.state).includes("article1"));
  });

  it("only records announced visible articles when deployed alongside a hidden draft", async () => {
    mockAws.reset();

    const { getAllArticleParams } = await import("@/articles/getArticles");
    const { GET } = await import("@/app/api/post-deploy/route");

    const allDirs = await getAllArticleParams();
    putConfirmedSubscriber(mockAws.state, {
      id: "sub-1",
      emailHash: "hash-1",
      email: "alice@example.com",
    });
    putArticleList(
      mockAws.state,
      allDirs.filter((dir) => dir !== "article1" && dir !== "boring-reality-of-ai")
    );

    const response = await GET(
      new Request("http://localhost/api/post-deploy", {
        headers: { authorization: "Bearer test-cron-secret" },
      })
    );

    assert.equal(response.status, 200);
    assert.equal(mockAws.state.sesCalls.length, 1);

    const storedArticles = getStoredArticleList(mockAws.state);
    assert.ok(!storedArticles.includes("article1"));
    assert.equal(
      storedArticles.filter((slug) => slug === "boring-reality-of-ai").length,
      1
    );
  });
});
