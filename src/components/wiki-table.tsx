"use client";

import { useState, type ReactNode } from "react";

export type WikiCol = {
  key: string;
  label: string;
  /**
   * name = the row's title; pic = a picture (widePic for long things like
   * weapons and maps); text = long text; without a kind it is a short value.
   */
  kind?: "name" | "pic" | "widePic" | "text";
  /** Buttons and the like can't be sorted. */
  fixed?: boolean;
  /** Lets a short value break into lines (tags, long names). */
  wrap?: boolean;
};
/** `v` is what sorting compares (null = empty), `show` what is drawn if it isn't just the value. */
export type WikiCell = { v: string | number | null; show?: ReactNode };
export type WikiRow = {
  id: string;
  /** Id of the row on the page, for links that jump to it. */
  anchor?: string;
  dim?: boolean;
  cells: Record<string, WikiCell | undefined>;
};

const isPic = (c: WikiCol) => c.kind === "pic" || c.kind === "widePic";

const HEAD: Record<string, string> = { name: "w-40", pic: "w-36", widePic: "w-52 xl:w-80", text: "" };

/**
 * A list as a wiki table: click a heading to sort. A column nobody in the
 * table uses is left out. On phones and tablets every row is a block with its
 * picture on top, so nothing has to be scrolled sideways. Rows start in the
 * order they are given.
 */
export function WikiTable({ cols: all, rows, label, testId = "wiki-table" }: { cols: WikiCol[]; rows: WikiRow[]; label: string; testId?: string }) {
  const [sort, setSort] = useState<{ col: string; desc: boolean } | null>(null);
  const value = (r: WikiRow, c: string) => r.cells[c]?.v ?? null;
  const cols = all.filter((c) => c.kind === "name" || rows.some((r) => value(r, c.key) !== null));
  const title = all.find((c) => c.kind === "name")?.key ?? all[0].key;
  const byTitle = (a: WikiRow, b: WikiRow) => String(value(a, title) ?? "").localeCompare(String(value(b, title) ?? ""), "de");

  const sorted = !sort ? rows : [...rows].sort((a, b) => {
    const x = value(a, sort.col);
    const y = value(b, sort.col);
    // Empty cells stay at the bottom either way.
    if (x === null || y === null) return x === y ? byTitle(a, b) : x === null ? 1 : -1;
    const d = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "de", { numeric: true });
    return (sort.desc ? -d : d) || byTitle(a, b);
  });

  return (
    // The scroll bar is only a safety net for very long words in a cell.
    <div className="lg:overflow-x-auto">
    <table className="block w-full border-collapse lg:table lg:border lg:border-line/20 lg:bg-panel" aria-label={label} data-testid={testId}>
      <thead className="hidden lg:table-header-group">
        <tr className="bg-panel-2">
          {cols.map((c) => {
            const on = sort?.col === c.key;
            return (
              <th key={c.key} scope="col" aria-sort={on ? (sort.desc ? "descending" : "ascending") : undefined} className={`border border-line/20 px-2 py-2 font-bold ${c.kind ? HEAD[c.kind] : "w-px"}`}>
                {isPic(c) || c.fixed ? c.label : (
                  <button type="button" className="inline-flex items-center gap-1.5 hover:text-accent" onClick={() => setSort({ col: c.key, desc: on && !sort.desc })}>
                    {c.label} <span aria-hidden className={`text-[0.7rem] ${on ? "text-accent" : "text-muted"}`}>{on ? (sort.desc ? "▼" : "▲") : "⇅"}</span>
                  </button>
                )}
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody className="grid gap-3 sm:grid-cols-2 lg:table-row-group">
        {sorted.map((r) => (
          <tr key={r.id} id={r.anchor} className={`block min-w-0 scroll-mt-20 border border-line/15 border-t-[3px] border-t-crimson bg-panel p-3 target:bg-crimson/15 lg:table-row lg:border-0 lg:bg-transparent lg:p-0 lg:hover:bg-shade/20 ${r.dim ? "opacity-60" : ""}`} data-testid="wiki-row">
            {cols.map((c) => {
              const cell = r.cells[c.key];
              const labelled = !c.kind;
              return (
                <td
                  key={c.key}
                  className={`${value(r, c.key) === null ? "hidden" : labelled ? "flex gap-3 border-t border-line/10 py-1" : "block py-1"} align-middle [overflow-wrap:anywhere] lg:table-cell lg:border lg:border-line/20 lg:px-2 lg:py-1.5 lg:[overflow-wrap:break-word] ${c.kind === "widePic" ? "lg:w-52 lg:bg-shade/60 xl:w-80" : c.kind === "pic" ? "lg:w-36 lg:bg-shade/60" : c.kind === "text" ? "lg:min-w-40" : ""} ${labelled && !c.wrap ? "lg:whitespace-nowrap" : ""}`}
                >
                  {labelled && <span className="w-28 shrink-0 text-muted lg:hidden">{c.label}</span>}
                  {labelled ? <span className="min-w-0 lg:contents">{cell?.show ?? cell?.v}</span> : cell?.show ?? cell?.v}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}
