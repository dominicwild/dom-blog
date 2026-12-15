import { registerHooks } from "node:module";

export function installConfirmPageHarness(targetFileSuffix) {
  const hookState = {
    searchParams: new URLSearchParams(),
    stateValues: [],
    effectCallbacks: [],
  };

  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "next/navigation") {
        return { url: "test-harness:next-navigation", shortCircuit: true };
      }
      if (specifier === "next/link") {
        return nextResolve("next/link.js", context);
      }
      if (specifier === "react" && context.parentURL?.endsWith(targetFileSuffix)) {
        return { url: "test-harness:react-hooks", shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (url === "test-harness:next-navigation") {
        return {
          format: "module",
          shortCircuit: true,
          source: `
            export function useSearchParams() {
              return globalThis.__clientHookHarness.searchParams;
            }
          `,
        };
      }
      if (url === "test-harness:react-hooks") {
        return {
          format: "module",
          shortCircuit: true,
          source: `
            export function useState(initial) {
              const idx = globalThis.__clientHookHarness.stateValues.length;
              globalThis.__clientHookHarness.stateValues.push(initial);
              return [
                initial,
                (next) => {
                  globalThis.__clientHookHarness.stateValues[idx] = next;
                },
              ];
            }
            export function useEffect(callback) {
              globalThis.__clientHookHarness.effectCallbacks.push(callback);
            }
          `,
        };
      }
      return nextLoad(url, context);
    },
  });

  globalThis.__clientHookHarness = hookState;
  return hookState;
}
