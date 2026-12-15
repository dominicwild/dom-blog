import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import {
  installClientPageHarness,
  waitForSettledState,
  type ClientHookHarnessState,
} from "./helpers/clientHookHarness.mjs";
import { setTestAwsEnv, startMockAwsServer, type MockAwsServer } from "./helpers/mockAws";

describe("unsubscribe email verification", () => {
  let mockAws: MockAwsServer;
  let hookState: ClientHookHarnessState;

  before(async () => {
    hookState = installClientPageHarness("UnsubscribePage.tsx");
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

  it("shows error state in UnsubscribePage on mismatch and success state when email matches", async () => {
    mockAws.reset();

    const { submitEmail, confirmEmailSubscription } = await import("@/server/dynamo");
    const { UnsubscribePage } = await import("@/app/unsubscribe/_components/UnsubscribePage");

    await submitEmail("alice@example.com");
    const storedRecord = [...mockAws.state.items.values()][0];
    const aliceId = storedRecord.id.S ?? "";
    await confirmEmailSubscription(aliceId, "alice@example.com");

    hookState.searchParams = new URLSearchParams({
      id: aliceId,
      email: "Alice@example.com",
    });
    hookState.stateValues = [];
    hookState.effectCallbacks = [];

    UnsubscribePage();
    for (const effect of hookState.effectCallbacks) {
      effect();
    }
    await waitForSettledState(hookState);

    assert.equal(hookState.stateValues[0], "error");
    assert.equal(hookState.stateValues[1], "Your email could not be verified.");
    assert.equal(mockAws.state.items.size, 1);

    hookState.searchParams = new URLSearchParams({
      id: aliceId,
      email: "alice@example.com",
    });
    hookState.stateValues = [];
    hookState.effectCallbacks = [];

    UnsubscribePage();
    for (const effect of hookState.effectCallbacks) {
      effect();
    }
    await waitForSettledState(hookState);

    assert.equal(hookState.stateValues[0], "success");
    assert.equal(mockAws.state.items.size, 0);
  });
});
