import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { setTestAwsEnv, startMockAwsServer, type MockAwsServer } from "./helpers/mockAws";

describe("subscription lockout and serialisable Server Action errors", () => {
  let mockAws: MockAwsServer;

  before(async () => {
    mockAws = await startMockAwsServer();
    setTestAwsEnv(mockAws.url);
  });

  after(async () => {
    await mockAws.close();
  });

  it("limits requests from one source without blocking another", async () => {
    mockAws.reset();
    const { allowSubscriptionRequest } = await import("@/server/dynamo");
    for (let i = 0; i < 10; i++) {
      assert.equal(await allowSubscriptionRequest("first"), true);
    }
    assert.equal(await allowSubscriptionRequest("first"), false);
    assert.equal(await allowSubscriptionRequest("second"), true);
  });

  it("cleans up pending record on SES failure, returns a plain string error, and allows retrying", async () => {
    mockAws.reset();

    const { submitEmail } = await import("@/server/dynamo");

    mockAws.state.sesShouldFail = true;
    const firstAttempt = await submitEmail("bob@example.com");

    assert.equal(firstAttempt.success, false);
    assert.equal(typeof firstAttempt.error, "string");
    assert.ok(firstAttempt.error.length > 0);
    assert.equal(mockAws.state.items.size, 0);

    mockAws.state.sesShouldFail = false;
    mockAws.state.sesCalls.length = 0;

    const retryAttempt = await submitEmail("bob@example.com");
    assert.equal(retryAttempt.success, true);
    assert.equal(mockAws.state.sesCalls.length, 1);
    assert.equal(mockAws.state.items.size, 1);
  });

  it("does not count a resend that failed", async () => {
    mockAws.reset();
    const { submitEmail } = await import("@/server/dynamo");
    await submitEmail("dave@example.com");
    const [before] = [...mockAws.state.items.values()];

    mockAws.state.sesShouldFail = true;
    assert.equal((await submitEmail("dave@example.com")).success, false);
    assert.deepEqual([...mockAws.state.items.values()], [before]);
  });

  it("allows resending confirmation for an unconfirmed address and returns a plain error once confirmed", async () => {
    mockAws.reset();

    const { submitEmail, confirmEmailSubscription } = await import("@/server/dynamo");

    const first = await submitEmail("carol@example.com");
    assert.equal(first.success, true);

    const resend = await submitEmail("carol@example.com");
    assert.equal(resend.success, true);
    assert.equal(mockAws.state.sesCalls.length, 2);

    const storedRecord = [...mockAws.state.items.values()][0];
    const id = storedRecord.id.S ?? "";
    const confirmResult = await confirmEmailSubscription(id, "carol@example.com");
    assert.equal(confirmResult.success, true);

    const duplicate = await submitEmail("carol@example.com");
    assert.deepEqual(duplicate, {
      success: false,
      error: "Email already exists",
    });
  });

  it("returns plain serialisable errors instead of throwing for missing confirmation and unsubscribe IDs", async () => {
    mockAws.reset();

    const { confirmEmailSubscription, removeEmailSubscription } = await import("@/server/dynamo");

    const confirmMissing = await confirmEmailSubscription("missing-id", "nobody@example.com");
    assert.deepEqual(confirmMissing, {
      success: false,
      error: "Could not find provided email address.",
    });

    const removeMissing = await removeEmailSubscription("missing-id", "nobody@example.com");
    assert.deepEqual(removeMissing, {
      success: false,
      error: "Could not find provided email address.",
    });
  });
});
