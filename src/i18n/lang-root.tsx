import type { ReactNode } from "react";
import { LangProvider } from "./client";
import { getLang } from "./server";

/** Gives every Client Component below it the visitor's language. Sits inside <Suspense> in the root layout. */
export async function LangRoot({ children }: { children: ReactNode }) {
  return <LangProvider lang={await getLang()}>{children}</LangProvider>;
}
