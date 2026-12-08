"use client";

// Sheet blocks fed by the rules database (migration 0012): computed values,
// draining bars, skill bars with their progression, and lists of entries.
// The sheet works its numbers out once (computeSheet) and shares them here.

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useT } from "@/i18n/client";
import type { Character } from "@/lib/types";
import { DrainBar, ProgressionTrack, SkillBar } from "@/modules/rules/bars";
import { characterBase } from "@/modules/rules/base-values";
import { computeSheet, type Owned, type SheetResult } from "@/modules/rules/engine";
import type { RuleEntry } from "@/modules/rules/types";
import type { SheetBlock, SheetLayout } from "./templates";

/** What a sheet gets from the rules database. */
export type SheetRulesData = {
  entries: RuleEntry[];
  /** Signed icon links by storage path. */
  icons?: Record<string, string>;
  /** What the character has (stage 3 fills this in). */
  owned?: Owned[];
};

type Ctx = { result: SheetResult; data: SheetRulesData };
const RulesCtx = createContext<Ctx | null>(null);

/** Works the character's numbers out and hands them to the blocks below. */
export function SheetRulesProvider({ c, layout, data, children }: { c: Character; layout: SheetLayout; data?: SheetRulesData; children: ReactNode }) {
  const value = useMemo(() => {
    const d = data ?? { entries: [] };
    return { data: d, result: computeSheet(characterBase(c, layout), d.entries, d.owned ?? []) };
  }, [c, layout, data]);
  return <RulesCtx.Provider value={value}>{children}</RulesCtx.Provider>;
}

function useRules(): Ctx {
  const ctx = useContext(RulesCtx);
  if (!ctx) throw new Error("SheetRulesProvider missing");
  return ctx;
}

const fmt = (v: number) => String(Math.round(v * 100) / 100);

/** A worked-out "Own values" field. */
export function ComputedValue({ label }: { label: string }) {
  const { result } = useRules();
  const v = result.get(label);
  return <>{v ? fmt(v.value) : "—"}</>;
}

/** A modifier, signed (+2 / −1); nothing when the name isn't known. */
export function ComputedMod({ label }: { label: string }) {
  const { result } = useRules();
  const v = result.get(label);
  if (!v) return null;
  return <>{v.value >= 0 ? "+" : "−"}{fmt(Math.abs(v.value))}</>;
}

export function BarBlock({ block }: { block: SheetBlock }) {
  const t = useT();
  const { result } = useRules();
  const v = result.get(block.value || "HP")?.value ?? 0;
  const max = result.get(block.max || "Max HP")?.value ?? 0;
  const temp = (block.value || "HP").toLowerCase() === "hp" ? result.get("Temp HP")?.value ?? 0 : 0;
  return <DrainBar label={t(block.value || "HP")} value={v} max={max} temp={temp} />;
}

/** The attributes from the rules database, as boxes with their modifier. */
export function RuleAttrsBlock({ block }: { block: SheetBlock }) {
  const t = useT();
  const { result, data } = useRules();
  const attrs = data.entries.filter((e) => e.kind === "attribute" && (!block.tag || e.tags.includes(block.tag)));
  if (!attrs.length) return <p className="text-sm italic text-muted">{t("No attributes in the rules database for this sheet yet.")}</p>;
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-1.5" data-testid="rule-attributes">
      {attrs.map((e) => {
        const v = result.get(e.ref || e.name);
        const mod = e.modifier ? result.get(`${e.ref || e.name} Mod`) : undefined;
        const short = String(e.data?.short ?? "");
        return (
          <li key={e.id} className="flex min-w-0 flex-col items-center border border-border bg-shade/30 px-2 py-1 text-center" title={e.short_desc || undefined}>
            <span className="max-w-full hyphens-auto break-words font-sc text-[0.7rem] uppercase tracking-[0.04em] text-muted">{short || e.name}</span>
            <span className="font-head text-2xl font-bold">{v ? fmt(v.value) : "—"}</span>
            {mod && <span className="border border-line/20 px-2 text-sm text-accent">{mod.value >= 0 ? "+" : "−"}{fmt(Math.abs(mod.value))}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export function SkillBarsBlock({ block, mode }: { block: SheetBlock; mode: "overview" | "full" }) {
  const t = useT();
  const { result, data } = useRules();
  const [open, setOpen] = useState<string | null>(null);
  const skills = data.entries.filter((e) => e.kind === "skill" && (!block.tag || e.tags.includes(block.tag)));
  if (!skills.length) return <p className="text-sm italic text-muted">{t("No skills in the rules database for this sheet yet.")}</p>;
  return (
    <ul className="space-y-2.5">
      {skills.map((e) => {
        const v = result.get(e.ref || e.name);
        const value = v?.value ?? 0;
        const base = v?.base ?? 0;
        const max = e.max_value ?? Math.max(10, value);
        const isOpen = open === e.id;
        return (
          <li key={e.id} data-testid="sheet-skill">
            {mode === "full" && e.milestones.length > 0 ? (
              <button type="button" className="w-full text-left" onClick={() => setOpen(isOpen ? null : e.id)} aria-expanded={isOpen}>
                <SkillBar label={e.name} value={value} base={base} max={max} milestones={e.milestones} />
              </button>
            ) : (
              <SkillBar label={e.name} value={value} base={base} max={max} milestones={e.milestones} />
            )}
            {v && v.parts.length > 0 && mode === "full" && (
              <p className="mt-0.5 text-[0.8rem] text-muted">
                {fmt(v.base)} {v.parts.map((p) => `${p.op} ${fmt(p.amount)} ${p.label === "Points" ? t("Points") : p.label}`).join(" ")}
              </p>
            )}
            {isOpen && (
              <div className="mt-2 border-l-2 border-crimson/40 pl-3">
                <ProgressionTrack
                  value={value}
                  base={base}
                  max={max}
                  milestones={e.milestones}
                  unlockName={(id) => data.entries.find((x) => x.id === id)?.name ?? null}
                  reachedText={t("Reached")}
                  nextText={t("Next")}
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function EntriesBlock({ block }: { block: SheetBlock }) {
  const t = useT();
  const { result, data } = useRules();
  const list = data.entries.filter((e) => e.kind === (block.entryKind ?? "ability") && result.owned.has(e.id));
  if (!list.length) return <p className="text-sm italic text-muted">{t("None yet.")}</p>;
  return (
    <ul className="space-y-1.5">
      {list.map((e) => {
        const icon = e.icon_path ? data.icons?.[e.icon_path] : null;
        const off = result.blocked.has(e.id);
        return (
          <li key={e.id} className={`flex items-start gap-2 ${off ? "opacity-50" : ""}`}>
            <span className="rules-thumb relative size-9 shrink-0 border border-line/10">
              {icon ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={icon} alt="" className="absolute inset-0 size-full object-contain" />
              ) : (
                <span className="absolute inset-0 grid place-items-center font-head text-muted">{e.name.slice(0, 1)}</span>
              )}
            </span>
            <span className="min-w-0">
              <b className="font-head">{e.name}</b>
              {e.short_desc && <span className="block text-sm text-muted">{e.short_desc}</span>}
              {off && <span className="block text-[0.8rem] text-bad">{t("Not active right now")}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
