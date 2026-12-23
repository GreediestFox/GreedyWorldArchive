"use client";

// Small pieces for equipment and inventory: line glyphs for the body slots
// (drawn here, no game art), item tiles with their durability bar, the
// weight bar and the status icons of the character overview.

import type { ReactNode } from "react";
import { useT } from "@/i18n/client";
import { durabilityTone } from "@/modules/rules/gear";

const fmt = (v: number) => String(Math.round(v * 100) / 100);

const GLYPHS: Record<string, ReactNode> = {
  head: <path d="M4 15a8 8 0 0 1 16 0v3H4zM9 18v-3.5h6V18M12 7V4" />,
  neck: <><path d="M5 4c0 6 3 10 7 10s7-4 7-10" /><path d="M12 14l-2 3 2 3 2-3z" /></>,
  ring: <><circle cx="12" cy="14" r="5.5" /><path d="M10 8.5l2-3 2 3" /></>,
  body: <path d="M8 4L4 7l2 4v9h12v-9l2-4-4-3-2 2h-4zM9 11h6M9 15h6" />,
  feet: <path d="M8 3h5v11l6 2.5V20H5v-4l3-2z" />,
  outfit: <path d="M9 3h6l1 3 3 1-1 6h-2v8h-3v-6h-2v6H8v-8H6L5 7l3-1zM12 6v6" />,
  back: <><rect x="6" y="7" width="12" height="13" rx="1" /><path d="M9 7V4h6v3M8 13h8M10 13v3h4v-3" /></>,
  hand: <path d="M19 4l-9 9M19 4h-4M19 4v4M7.5 11.5l5 5M5 19l3.5-3.5M4 20l1-1" />,
  weight: <><circle cx="12" cy="7" r="3" /><path d="M5 11h14l-2 9H7z" /></>,
  full: <><rect x="4" y="4" width="7" height="7" /><rect x="13" y="4" width="7" height="7" /><rect x="4" y="13" width="7" height="7" /><rect x="13" y="13" width="7" height="7" /><path d="M14 15l5 4M19 15l-5 4" /></>,
  broken: <path d="M5 19l5-5-2-2 6-6 2 2 3-3M13 11l2 2-3 3 2 2" />,
  wounded: <path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10zM11 9l2 3-2 2 1 2" />,
  mind: <><circle cx="12" cy="11" r="7" /><path d="M8 11c1.5-2 2.5 2 4 0s2.5 2 4 0M10 21h4" /></>,
  heavy: <path d="M19 4l-9 9M19 4h-4M19 4v4M7.5 11.5l5 5M5 19l3.5-3.5M15 15l5 5M20 15l-5 5" />,
  grip: <path d="M8 4h8l-1 6h-6zM9 10l-2 10h5l1-10" />,
  ammo: <path d="M7 20V9l2-5 2 5v11zM13 20V9l2-5 2 5v11zM7 15h4M13 15h4" />,
  muzzle: <path d="M3 10h10v4H3zM13 9h6v6h-6zM16 9v6M21 8v8" />,
  effect: <><circle cx="12" cy="12" r="3" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3" /></>,
  scope: <><rect x="3" y="9" width="18" height="6" rx="3" /><circle cx="17" cy="12" r="1.5" /><path d="M8 15v3M12 15v3" /></>,
};

/** A line glyph (slot placeholder or status). */
export function Glyph({ name, className = "size-6" }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {GLYPHS[name] ?? GLYPHS.hand}
    </svg>
  );
}

const TONE_BG = { good: "bg-good", yellow: "bg-warn", orange: "bg-orange", bad: "bg-bad" } as const;

/** Durability as a draining bar, coloured by how much is left. */
export function DurabilityBar({ pct, className = "h-1.5" }: { pct: number; className?: string }) {
  const tone = durabilityTone(pct);
  return (
    <span className={`block w-full bg-shade/70 ${className}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} data-testid="durability-bar" data-tone={tone}>
      <span className={`block h-full ${TONE_BG[tone]}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </span>
  );
}

/** An item's picture in a square, with its durability bar along the bottom and its amount. */
export function ItemTile({
  name,
  icon,
  pct,
  qty,
  dim,
  size = "size-16",
  faction,
}: {
  name: string;
  icon: string | null;
  /** Durability in percent; null = no durability. */
  pct: number | null;
  qty?: number;
  dim?: boolean;
  size?: string;
  /** The faction whose flag it carries: a small symbol in the top left corner. */
  faction?: FactionMark | null;
}) {
  return (
    <span className={`rules-thumb relative block ${size} overflow-hidden ${dim ? "opacity-50" : ""}`} data-testid="item-tile">
      {icon ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={icon} alt="" loading="lazy" className="absolute inset-0 size-full object-contain p-1" />
      ) : (
        <span className="absolute inset-0 grid place-items-center font-head text-2xl text-muted" data-no-i18n>{name.slice(0, 1)}</span>
      )}
      {faction && (
        <span className="absolute top-0.5 left-0.5">
          <FactionSymbol mark={faction} className="size-5" />
        </span>
      )}
      {qty !== undefined && qty !== 1 && (
        <span className="absolute top-0.5 right-0.5 bg-shade/80 px-1 font-head text-[0.75rem] leading-tight" data-no-i18n>×{fmt(qty)}</span>
      )}
      {pct !== null && (
        <span className="absolute inset-x-0.5 bottom-0.5">
          <DurabilityBar pct={pct} />
        </span>
      )}
      {pct === 0 && <span className="absolute inset-0 grid place-items-center bg-shade/40 text-bad"><Glyph name="broken" className="size-7" /></span>}
    </span>
  );
}

/** Carried weight as a bar filling up towards the carrying capacity. */
export function WeightBar({ weight, max, over }: { weight: number; max: number | null; over: boolean }) {
  const t = useT();
  const pct = max && max > 0 ? Math.min(100, (weight / max) * 100) : 0;
  return (
    <div className="space-y-1" data-testid="weight-bar">
      <div className="flex items-baseline justify-between gap-2 font-sc text-[0.9rem] tracking-wide">
        <span className="flex items-center gap-1.5"><Glyph name="weight" className="size-4" />{t("Weight")}</span>
        <span className={over ? "text-bad" : "text-accent"} data-testid="weight-text">
          {fmt(weight)}{max !== null && <span className="text-muted"> / {fmt(max)}</span>} <span data-no-i18n>kg</span>
        </span>
      </div>
      <div className="relative h-3 border border-line/25 bg-shade/50">
        <div className={`absolute inset-y-0 left-0 ${over ? "bg-bad" : "bg-accent"}`} style={{ width: `${max ? pct : 0}%` }} />
      </div>
      {max === null && <p className="text-[0.75rem] text-muted">{t("Give the sheet a value \"Traglast\" to fill this bar.")}</p>}
    </div>
  );
}

/** A faction's name and symbol (picture link), for the flag on gear. */
export type FactionMark = { name: string; icon: string | null };

/** A faction's symbol or flag in a small square; its first letter when it has no picture. */
export function FactionSymbol({ mark, className = "size-6" }: { mark: FactionMark; className?: string }) {
  return (
    <span className={`relative grid ${className} shrink-0 place-items-center overflow-hidden border border-line/40 bg-shade/80`} title={mark.name} data-testid="faction-symbol">
      {mark.icon ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mark.icon} alt={mark.name} className="size-full object-contain" />
      ) : (
        <span className="font-head text-[0.7rem] leading-none text-accent" data-no-i18n>{mark.name.slice(0, 1)}</span>
      )}
    </span>
  );
}

/** "Taken for": the factions whose flags the character wears or holds, with the pieces. */
export function SeenAs({ list, empty }: { list: { mark: FactionMark; pieces: string[] }[]; empty?: string }) {
  const t = useT();
  if (!list.length) return empty ? <p className="text-sm italic text-muted">{empty}</p> : null;
  return (
    <div data-testid="seen-as">
      <p className="font-sc text-[0.7rem] uppercase tracking-[0.1em] text-muted">{t("Taken for")}</p>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {list.map((r) => (
          <li key={r.mark.name} title={r.pieces.join(", ")} className="flex items-center gap-1.5 border border-line/30 bg-shade/30 px-2 py-1" data-testid="seen-as-faction">
            <FactionSymbol mark={r.mark} className="size-6" />
            <span className="font-sc text-[0.8rem] tracking-wide" data-no-i18n>{r.mark.name}</span>
            <span className="text-[0.75rem] text-muted">{r.pieces.length === 1 ? t("1 piece") : t("{n} pieces", { n: r.pieces.length })}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type Status = { id: string; glyph: string; label: string; detail?: string; tone: "bad" | "orange" | "warn"; /** Shown instead of the glyph (a status effect's own symbol). */ emoji?: string };

const TONE_TEXT = { bad: "text-bad border-bad/60", orange: "text-orange border-orange/60", warn: "text-warn border-warn/60" } as const;

/** Effect icons: overencumbered, inventory full, broken gear, badly wounded… */
export function StatusIcons({ list, empty }: { list: Status[]; empty?: string }) {
  if (!list.length) return empty ? <p className="text-sm italic text-muted">{empty}</p> : null;
  return (
    <ul className="flex flex-wrap gap-1.5" data-testid="status-icons">
      {list.map((s) => (
        <li key={s.id} title={s.detail ? `${s.label}: ${s.detail}` : s.label} className={`flex items-center gap-1.5 border bg-shade/30 px-2 py-1 ${TONE_TEXT[s.tone]}`} data-testid={`status-${s.id}`}>
          {s.emoji ? <span className="text-base leading-none" aria-hidden>{s.emoji}</span> : <Glyph name={s.glyph} className="size-5" />}
          <span className="font-sc text-[0.8rem] tracking-wide">{s.label}</span>
        </li>
      ))}
    </ul>
  );
}
