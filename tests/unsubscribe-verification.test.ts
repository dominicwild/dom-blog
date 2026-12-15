import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { setTestAwsEnv, startMockAwsServer, type MockAwsServer } from "./helpers/mockAws";

describe("removeEmailSubscription email verification", () => {
  let mockAws: MockAwsServer;

  before(async () => {
    mockAws = await startMockAwsServer();
    setTestAwsEnv(mockAws.url);
  });

  after(async () => {
    await mockAws.close();
  });

  it("returns an error when the email does not match the stored record and succeeds when it matches", async () => {
    mockAws.reset();

    const { submitEmail, confirmEmailSubscription, removeEmailSubscription } = await import(
      "@/server/dynamo"
    );

    await submitEmail("alice@example.com");
    const storedRecord = [...mockAws.state.items.values()][0];
    const aliceId = storedRecord.id.S ?? "";

    const confirmed = await confirmEmailSubscription(aliceId, "alice@example.com");
    assert.equal(confirmed.success, true);

    const mismatchResult = await removeEmailSubscription(aliceId, "Alice@example.com");
    assert.deepEqual(mismatchResult, {
      success: false,
      error: "Your email could not be verified.",
    });
    assert.equal(mockAws.state.items.size, 1);

    const matchResult = await removeEmailSubscription(aliceId, "alice@example.com");
    assert.deepEqual(matchResult, { success: true });
    assert.equal(mockAws.state.items.size, 0);
  });
});
