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

describe("post-deploy SES failure handling", () => {
  let mockAws: MockAwsServer;

  before(async () => {
    mockAws = await startMockAwsServer();
    setTestAwsEnv(mockAws.url);
  });

  after(async () => {
    await mockAws.close();
  });

  it("returns 500 and leaves ArticleList unchanged when SES fails, then succeeds after recovery", async () => {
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
      allDirs.filter((dir) => dir !== "boring-reality-of-ai")
    );

    mockAws.state.sesShouldFail = true;
    const failedResponse = await GET(
      new Request("http://localhost/api/post-deploy", {
        headers: { authorization: "Bearer test-cron-secret" },
      })
    );

    assert.equal(failedResponse.status, 500);
    assert.ok(!getStoredArticleList(mockAws.state).includes("boring-reality-of-ai"));

    mockAws.state.sesShouldFail = false;
    mockAws.state.sesCalls.length = 0;

    const retryResponse = await GET(
      new Request("http://localhost/api/post-deploy", {
        headers: { authorization: "Bearer test-cron-secret" },
      })
    );

    assert.equal(retryResponse.status, 200);
    assert.equal(mockAws.state.sesCalls.length, 1);
    assert.equal(mockAws.state.sesCalls[0].to, "alice@example.com");
    assert.equal(
      getStoredArticleList(mockAws.state).filter((slug) => slug === "boring-reality-of-ai").length,
      1
    );
  });

  it("returns 500 but marks articles sent when only some subscriber sends fail, so nobody gets the email twice", async () => {
    mockAws.reset();

    const { getAllArticleParams } = await import("@/articles/getArticles");
    const { GET } = await import("@/app/api/post-deploy/route");

    const allDirs = await getAllArticleParams();
    putConfirmedSubscriber(mockAws.state, {
      id: "sub-1",
      emailHash: "hash-1",
      email: "bad@example.com",
    });
    putConfirmedSubscriber(mockAws.state, {
      id: "sub-2",
      emailHash: "hash-2",
      email: "good@example.com",
    });
    putArticleList(
      mockAws.state,
      allDirs.filter((dir) => dir !== "boring-reality-of-ai")
    );

    mockAws.state.sesFailForRecipient = (email) => email === "bad@example.com";

    const response = await GET(
      new Request("http://localhost/api/post-deploy", {
        headers: { authorization: "Bearer test-cron-secret" },
      })
    );

    assert.equal(response.status, 500);
    assert.deepEqual(
      mockAws.state.sesCalls.map((call) => call.to).sort(),
      ["bad@example.com", "good@example.com"]
    );
    assert.ok(getStoredArticleList(mockAws.state).includes("boring-reality-of-ai"));

    mockAws.state.sesCalls.length = 0;
    const rerun = await GET(
      new Request("http://localhost/api/post-deploy", {
        headers: { authorization: "Bearer test-cron-secret" },
      })
    );
    assert.equal(rerun.status, 200);
    assert.equal(mockAws.state.sesCalls.length, 0);
  });
});
