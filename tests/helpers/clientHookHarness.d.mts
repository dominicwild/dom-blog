export type ClientHookHarnessState = {
  searchParams: URLSearchParams;
  stateValues: unknown[];
  effectCallbacks: (() => void)[];
};

export function installClientPageHarness(targetFileSuffix: string): ClientHookHarnessState;
export function waitForSettledState(hookState: ClientHookHarnessState, deadlineMs?: number): Promise<void>;
