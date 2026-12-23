// Pure; runs on the server and in the browser (the sheet builder), unlike data.ts.

/** The entries a sheet template uses (all, or those with one of its tags). Factions (flags on gear) and statuses always come along. */
export function entriesForLayout<E extends { tags: string[]; kind?: string }>(entries: E[], layout: { rules?: { mode: string; tags: string[] } } | null | undefined): E[] {
  const r = layout?.rules;
  if (!r || r.mode !== "tags") return entries;
  return entries.filter((e) => e.kind === "faction" || e.kind === "status" || e.tags.some((tg) => r.tags.includes(tg)));
}
