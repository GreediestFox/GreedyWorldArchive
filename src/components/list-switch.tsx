"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useT } from "@/i18n/client";
import { LIST_COOKIE, type ListView } from "@/lib/list-view-cookie";

const ICONS: Record<ListView, string> = {
  table: "M1 2h14v3H1zM1 6.5h4V9H1zM6.5 6.5H15V9H6.5zM1 10.5h4V13H1zM6.5 10.5H15V13H6.5z",
  tiles: "M1 1h6v6H1zM9 1h6v6H9zM1 9h6v6H1zM9 9h6v6H9z",
};

function save(v: ListView) {
  document.cookie = `${LIST_COOKIE}=${v}; path=/; max-age=31536000; samesite=lax`;
}

/** Table or tiles: stands before the first list of a page and counts for every page. */
export function ListSwitch({ view }: { view: ListView }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const options: [ListView, string][] = [["table", t("Table view")], ["tiles", t("Tile view")]];
  return (
    <div className={`flex w-fit border border-line/20 ${pending ? "opacity-60" : ""}`} role="group" aria-label={t("View")} data-testid="list-switch">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => { save(v); start(() => router.refresh()); }}
          aria-pressed={view === v}
          className={`flex items-center gap-2 border-l border-line/20 px-3 py-1.5 text-sm first:border-l-0 ${view === v ? "bg-crimson text-on-accent" : "text-muted hover:text-accent"}`}
          data-testid={`list-${v}`}
        >
          <svg viewBox="0 0 16 16" className="size-4" aria-hidden><path fill="currentColor" d={ICONS[v]} /></svg>
          {label}
        </button>
      ))}
    </div>
  );
}
