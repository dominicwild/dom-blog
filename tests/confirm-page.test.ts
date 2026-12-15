import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { installConfirmPageHarness, type ClientHookHarnessState } from "./helpers/clientHookHarness.mjs";
import { setTestAwsEnv, startMockAwsServer, type MockAwsServer } from "./helpers/mockAws";

async function waitForSettledState(hookState: ClientHookHarnessState, deadlineMs = 3000) {
  const start = Date.now();
  while (Date.now() - start < deadlineMs) {
    if (hookState.stateValues[0] !== "loading") {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe("ConfirmPage verification state", () => {
  let mockAws: MockAwsServer;
  let hookState: ClientHookHarnessState;

  before(async () => {
    hookState = installConfirmPageHarness("ConfirmPage.tsx");
    mockAws = await startMockAwsServer();
    setTestAwsEnv(mockAws.url);
  });

  after(async () => {
    await mockAws.close();
  });

  it("stays in error state when email verification fails instead of falling through to success", async () => {
    mockAws.reset();

    const { submitEmail } = await import("@/server/dynamo");
    const { ConfirmPage } = await import("@/app/confirm/_components/ConfirmPage");

    await submitEmail("bob@example.com");
    const bobRecord = [...mockAws.state.items.values()][0];
    const bobId = bobRecord.id.S ?? "";

    hookState.searchParams = new URLSearchParams({
      id: bobId,
      email: "Bob@example.com",
    });
    hookState.stateValues = [];
    hookState.effectCallbacks = [];

    ConfirmPage();
    for (const effect of hookState.effectCallbacks) {
      effect();
    }
    await waitForSettledState(hookState);

    assert.equal(hookState.stateValues[0], "error");
    assert.equal(hookState.stateValues[1], "Your email could not be verified.");
    assert.equal(bobRecord.email, undefined);
  });

  it("moves to success state and confirms the subscription when email matches", async () => {
    mockAws.reset();

    const { submitEmail } = await import("@/server/dynamo");
    const { ConfirmPage } = await import("@/app/confirm/_components/ConfirmPage");

    await submitEmail("bob@example.com");
    const bobRecord = [...mockAws.state.items.values()][0];
    const bobId = bobRecord.id.S ?? "";

    hookState.searchParams = new URLSearchParams({
      id: bobId,
      email: "bob@example.com",
    });
    hookState.stateValues = [];
    hookState.effectCallbacks = [];

    ConfirmPage();
    for (const effect of hookState.effectCallbacks) {
      effect();
    }
    await waitForSettledState(hookState);

    assert.equal(hookState.stateValues[0], "success");
    const updatedRecord = [...mockAws.state.items.values()][0];
    assert.equal(updatedRecord.email?.S, "bob@example.com");
  });
});
