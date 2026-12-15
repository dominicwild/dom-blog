import fs from "node:fs";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extensions = [".ts", ".tsx", ".js", ".mjs"];

function resolveFile(basePath) {
  if (fs.existsSync(basePath) && fs.statSync(basePath).isFile()) {
    return basePath;
  }
  for (const ext of extensions) {
    const candidate = `${basePath}${ext}`;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  for (const ext of extensions) {
    const indexCandidate = path.join(basePath, `index${ext}`);
    if (fs.existsSync(indexCandidate) && fs.statSync(indexCandidate).isFile()) {
      return indexCandidate;
    }
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = resolveFile(path.join(repoRoot, specifier.slice(2)));
      if (target) {
        return {
          url: pathToFileURL(target).href,
          shortCircuit: true,
        };
      }
    }

    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL &&
      context.parentURL.startsWith("file://")
    ) {
      const parentPath = fileURLToPath(context.parentURL);
      if (!parentPath.includes(`${path.sep}node_modules${path.sep}`)) {
        const target = resolveFile(path.resolve(path.dirname(parentPath), specifier));
        if (target) {
          return {
            url: pathToFileURL(target).href,
            shortCircuit: true,
          };
        }
      }
    }

    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        "url" in error &&
        (error.code === "ERR_UNSUPPORTED_DIR_IMPORT" || error.code === "ERR_MODULE_NOT_FOUND") &&
        typeof error.url === "string" &&
        error.url.startsWith("file://")
      ) {
        const target = resolveFile(fileURLToPath(error.url));
        if (target) {
          return {
            url: pathToFileURL(target).href,
            shortCircuit: true,
          };
        }
      }
      throw error;
    }
  },

  load(url, context, nextLoad) {
    if (url.startsWith("file://")) {
      const filePath = fileURLToPath(url);
      if (
        !filePath.includes(`${path.sep}node_modules${path.sep}`) &&
        (filePath.endsWith(".ts") || filePath.endsWith(".tsx"))
      ) {
        const source = fs.readFileSync(filePath, "utf8");
        const transpiled = ts.transpileModule(source, {
          fileName: filePath,
          compilerOptions: {
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ES2022,
            jsx: ts.JsxEmit.ReactJSX,
            esModuleInterop: true,
          },
        });
        return {
          format: "module",
          source: transpiled.outputText,
          shortCircuit: true,
        };
      }
    }

    return nextLoad(url, context);
  },
});
