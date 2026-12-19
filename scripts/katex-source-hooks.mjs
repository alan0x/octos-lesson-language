// Module resolve hook for scripts/derive-latex-allowlist.mjs: KaTeX's TypeScript sources import siblings without a file
// extension ("./symbols"), which Node's ESM loader does not resolve. This adds ".ts", ".js" or "/index.ts".
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

export async function resolve(specifier, context, next) {
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL && !/\.(m?js|ts|json)$/u.test(specifier)) {
    for (const extension of [".ts", ".js", "/index.ts"]) {
      const candidate = new URL(specifier + extension, context.parentURL);
      if (existsSync(fileURLToPath(candidate))) return next(candidate.href, context);
    }
  }
  return next(specifier, context);
}
