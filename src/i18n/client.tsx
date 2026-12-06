"use client";

import { createContext, use, useEffect, useMemo, type ReactNode } from "react";
import { DEFAULT_LANG, makeT, type Lang } from "./core";
import { de } from "./de";

const LangContext = createContext<Lang>(DEFAULT_LANG);

export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return <LangContext value={lang}>{children}</LangContext>;
}

export function useLang(): Lang {
  return use(LangContext);
}

/** t() for Client Components. */
export function useT() {
  const lang = useLang();
  return useMemo(() => makeT(lang === "de" ? de : null), [lang]);
}
