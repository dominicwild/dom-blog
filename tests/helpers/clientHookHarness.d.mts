export type ClientHookHarnessState = {
  searchParams: URLSearchParams;
  stateValues: unknown[];
  effectCallbacks: (() => void)[];
};

export function installConfirmPageHarness(targetFileSuffix: string): ClientHookHarnessState;
