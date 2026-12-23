"use client";

import Link from "next/link";
import { useState } from "react";
import { useT } from "@/i18n/client";

export type WeaponRow = {
  id: string;
  name: string;
  href: string;
  /** GM only: the editor. */
  edit: string | null;
  hidden: boolean;
  icon: string | null;
  /** Calibres; href = the ammunition of that calibre in the rules. */
  calibers: { name: string; href: string | null }[];
  modes: string[];
  magazine: number | null;
  damage: string;
  range: string;
  /** For sorting: tiles, or the first number of the range text. */
  rangeNum: number | null;
  hit: string;
  effects: string[];
  weight: number | null;
  desc: string;
};

type Col = "name" | "image" | "caliber" | "modes" | "magazine" | "damage" | "range" | "effects" | "weight" | "desc";
const LABEL: Record<Col, string> = {
  name: "Name", image: "Picture", caliber: "Cartridge", modes: "Fire modes", magazine: "Magazine",
  damage: "Damage", range: "Range", effects: "Effects", weight: "Weight", desc: "Description",
};
const ORDER = Object.keys(LABEL) as Col[];

function value(r: WeaponRow, c: Col): string | number | null {
  switch (c) {
    case "name": return r.name;
    case "image": return null;
    case "caliber": return r.calibers.map((x) => x.name).join(" ") || null;
    case "modes": return r.modes.join(" ") || null;
    case "magazine": return r.magazine;
    case "damage": return r.damage || null;
    case "range": return r.rangeNum ?? (r.range || null);
    case "effects": return r.effects.join(" ") || null;
    case "weight": return r.weight;
    case "desc": return r.desc || null;
  }
}

/**
 * One weapon class as a wiki table: click a heading to sort. A column nobody
 * in the table uses is left out. On phones every weapon is a block with its
 * picture on top, so nothing has to be scrolled sideways.
 */
export function WeaponTable({ rows, label }: { rows: WeaponRow[]; label: string }) {
  const t = useT();
  const [sort, setSort] = useState<{ col: Col; desc: boolean }>({ col: "name", desc: false });
  const gun = rows.some((r) => r.calibers.length);
  const cols = ORDER.filter((c) => c === "name" || c === "image" || (c === "weight" && gun ? false : rows.some((r) => value(r, c) !== null)));

  const sorted = [...rows].sort((a, b) => {
    const x = value(a, sort.col);
    const y = value(b, sort.col);
    // Empty cells stay at the bottom either way.
    if (x === null || y === null) return x === y ? a.name.localeCompare(b.name, "de") : x === null ? 1 : -1;
    const d = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "de", { numeric: true });
    return (sort.desc ? -d : d) || a.name.localeCompare(b.name, "de");
  });

  const cell = (r: WeaponRow, c: Col) => {
    switch (c) {
      case "name":
        return (
          <>
            <Link href={r.href} className="font-head text-2xl text-accent hover:underline md:text-lg">{r.name}</Link>
            {r.hidden && <span className="ml-1 text-[0.8rem] text-muted" title={t("Left off the players' list")}>⊘</span>}
            {r.edit && <Link href={r.edit} className="ml-1.5 text-[0.85rem] text-muted hover:text-accent" aria-label={t("Edit {name}", { name: r.name })}>✎</Link>}
          </>
        );
      case "image":
        return (
          <Link href={r.href} tabIndex={-1} aria-hidden className="block">
            {r.icon ? (
              // Signed URL, changes every hour.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={r.icon} alt="" loading="lazy" className="mx-auto h-36 w-full object-contain md:h-24" />
            ) : (
              <span className="grid h-20 place-items-center font-head text-4xl text-muted/50">{r.name.slice(0, 1)}</span>
            )}
          </Link>
        );
      case "caliber":
        return r.calibers.map((x) => <span key={x.name} className="block">{x.href ? <Link href={x.href} className="text-accent hover:underline">{x.name}</Link> : x.name}</span>);
      case "modes":
        return (
          <span className="flex flex-wrap gap-x-2 md:block md:divide-y md:divide-line/30">
            {r.modes.map((m) => <span key={m} className="md:block md:py-1">{t(m)}</span>)}
          </span>
        );
      case "range":
        return <>{r.range}{r.hit && <small className="ml-1.5 text-muted md:ml-0 md:block">{r.hit}</small>}</>;
      case "effects":
        return r.effects.map((x) => <span key={x} className="block">{x}</span>);
      default:
        return value(r, c);
    }
  };

  return (
    <table className="block w-full border-collapse text-[0.98rem] md:table md:border md:border-line/20 md:bg-panel" aria-label={label} data-testid="weapon-table">
      <thead className="hidden md:table-header-group">
        <tr className="bg-panel-2">
          {cols.map((c) => {
            const on = sort.col === c;
            return (
              <th key={c} scope="col" aria-sort={on ? (sort.desc ? "descending" : "ascending") : undefined} className={`border border-line/20 px-2 py-2 font-sc text-[0.9rem] font-normal tracking-wide ${c === "image" ? "w-60" : c === "desc" ? "" : c === "name" ? "w-40" : "w-px whitespace-nowrap"}`}>
                {c === "image" ? t(LABEL[c]) : (
                  <button type="button" className="inline-flex items-center gap-1.5 hover:text-accent" onClick={() => setSort({ col: c, desc: on && !sort.desc })}>
                    {t(LABEL[c])} <span aria-hidden className={`text-[0.7rem] ${on ? "text-accent" : "text-muted"}`}>{on ? (sort.desc ? "▼" : "▲") : "⇅"}</span>
                  </button>
                )}
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody className="block space-y-3 md:table-row-group">
        {sorted.map((r) => (
          <tr key={r.id} className={`block border border-line/15 border-t-[3px] border-t-crimson bg-panel p-3 md:table-row md:border-0 md:bg-transparent md:p-0 md:hover:bg-shade/20 ${r.hidden ? "opacity-60" : ""}`} data-testid="weapon-row">
            {cols.map((c) => {
              const empty = c !== "image" && value(r, c) === null;
              const labelled = c !== "name" && c !== "image" && c !== "desc";
              return (
                <td key={c} className={`${empty ? "hidden" : labelled ? "flex gap-3 border-t border-line/10 py-1" : "block py-1"} align-middle md:table-cell md:border md:border-line/20 md:px-2 md:py-1.5 ${c === "image" ? "md:w-60" : ""} ${labelled && c !== "effects" ? "md:whitespace-nowrap" : ""}`}>
                  {labelled && <span className="w-28 shrink-0 font-sc text-muted md:hidden">{t(LABEL[c])}</span>}
                  {labelled ? <span className="md:contents">{cell(r, c)}</span> : cell(r, c)}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
