// Lets plain Node run the app's TypeScript (with "@/" paths) for small tests:
// node --experimental-strip-types --import ./scripts/ts-register.mjs <file.ts>
import { existsSync } from "node:fs";
const ROOT = new URL("../src/", import.meta.url);
export async function resolve(spec, ctx, next) {
  let s = spec;
  if (s.startsWith("@/")) s = new URL(s.slice(2), ROOT).href;
  if ((s.startsWith("file://") || s.startsWith(".")) && !/\.[cm]?[jt]sx?$/.test(s)) {
    const url = s.startsWith(".") ? new URL(s, ctx.parentURL) : new URL(s);
    if (existsSync(url.pathname + ".ts")) s = url.href + ".ts";
  }
  return next(s, ctx);
}
