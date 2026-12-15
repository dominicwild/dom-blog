import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import {
  putArticleList,
  putConfirmedSubscriber,
  setTestAwsEnv,
  startMockAwsServer,
  type MockAwsServer,
} from "./helpers/mockAws";

describe("post-deploy DynamoDB Scan pagination", () => {
  let mockAws: MockAwsServer;

  before(async () => {
    mockAws = await startMockAwsServer();
    setTestAwsEnv(mockAws.url);
  });

  after(async () => {
    await mockAws.close();
  });

  it("emails every confirmed subscriber across multiple DynamoDB Scan pages", async () => {
    mockAws.reset();

    const { getAllArticleParams } = await import("@/articles/getArticles");
    const { GET } = await import("@/app/api/post-deploy/route");

    const allDirs = await getAllArticleParams();
    for (let i = 1; i <= 3; i++) {
      putConfirmedSubscriber(mockAws.state, {
        id: `id-${i}`,
        emailHash: `hash-${i}`,
        email: `sub${i}@example.com`,
      });
    }
    putArticleList(
      mockAws.state,
      allDirs.filter((dir) => dir !== "boring-reality-of-ai")
    );
    mockAws.state.scanPageLimit = 1;

    const response = await GET(
      new Request("http://localhost/api/post-deploy", {
        headers: { authorization: "Bearer test-cron-secret" },
      })
    );

    assert.equal(response.status, 200);
    assert.deepEqual(
      mockAws.state.sesCalls.map((call) => call.to).sort(),
      ["sub1@example.com", "sub2@example.com", "sub3@example.com"]
    );
  });

  it("continues scanning when the first filtered page is empty but LastEvaluatedKey is present", async () => {
    mockAws.reset();

    const { getAllArticleParams } = await import("@/articles/getArticles");
    const { GET } = await import("@/app/api/post-deploy/route");

    const allDirs = await getAllArticleParams();
    putConfirmedSubscriber(mockAws.state, {
      id: "id-1",
      emailHash: "hash-1",
      email: "page2@example.com",
    });
    putArticleList(
      mockAws.state,
      allDirs.filter((dir) => dir !== "boring-reality-of-ai")
    );
    mockAws.state.scanEmptyFirstPage = true;

    const response = await GET(
      new Request("http://localhost/api/post-deploy", {
        headers: { authorization: "Bearer test-cron-secret" },
      })
    );

    assert.equal(response.status, 200);
    assert.deepEqual(
      mockAws.state.sesCalls.map((call) => call.to),
      ["page2@example.com"]
    );
  });
});
