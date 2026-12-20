"use client";

// Sheet blocks fed by the rules database (migration 0012): computed values,
// draining bars, skill bars with their progression, and lists of entries.
// The sheet works its numbers out once (computeSheet) and shares them here.

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { useT } from "@/i18n/client";
import type { Character } from "@/lib/types";
import { DrainBar, ProgressionTrack, SkillBar } from "@/modules/rules/bars";
import { refKey } from "@/lib/formula";
import { characterBase } from "@/modules/rules/base-values";
import { computeSheet, WEIGHT_NAMES, type Computed, type Owned, type SheetResult } from "@/modules/rules/engine";
import { CARRY_NAMES, GEAR_KINDS, gearWeight, inventoryBoxes, loadOf, OVERLOAD_NAMES } from "@/modules/rules/gear";
import { seenAs } from "@/modules/rules/factions";
import { SeenAs, StatusIcons } from "./gear-ui";
import { gearStatuses } from "./statuses";
import { DODGE_PCT_NAMES, dodgeChance, HP_MAX_NAMES, MIND_MAX_NAMES, MOD_NAMES, type ArmorDcs } from "@/modules/damage/dcs";
import type { RuleEntry } from "@/modules/rules/types";
import type { SheetBlock, SheetLayout } from "./templates";

/** What a sheet gets from the rules database. */
export type SheetRulesData = {
  entries: RuleEntry[];
  /** Signed icon links by storage path. */
  icons?: Record<string, string>;
  /** What the character has (stage 3 fills this in). */
  owned?: Owned[];
  /** From the damage system: current HP and mind, and armour taken off. */
  body?: { hp: number | null; hp_max: number | null; mind: number | null; defaultHp: number; notWorn: string[] };
};

/** Names a sheet can use for the damage system's current HP and mind (bars: value / maximum). */
export const HP_NOW_NAMES = ["Lebenspunkte", "Lebenspunkte jetzt", "HP now"];
export const MIND_NOW_NAMES = ["Verstand", "Verstand jetzt", "Mind now"];

/**
 * Adds the damage system's current HP and mind to the worked-out values, so
 * a bar block can show "Lebenspunkte" against "Lebenspunkte max". A rules
 * value that already has one of these names keeps it.
 */
/** No damage record (or the editor's preview hero): full HP and full mind. */
const NO_BODY: NonNullable<SheetRulesData["body"]> = { hp: null, hp_max: null, mind: null, defaultHp: 50, notWorn: [] };

function withBody(r: SheetResult, body: NonNullable<SheetRulesData["body"]>): SheetResult {
  const first = (names: readonly string[]) => { for (const n of names) { const v = r.get(n); if (v) return v.value; } return null; };
  const extra = new Map<string, Computed>();
  const put = (names: readonly string[], value: number, force = false) => {
    for (const name of names) if (force || !r.get(name)) extra.set(refKey(name), { name, value, base: value, parts: [] });
  };
  const hpMax = Math.max(1, Math.round(body.hp_max ?? first(HP_MAX_NAMES) ?? body.defaultHp));
  put(HP_MAX_NAMES, hpMax, body.hp_max !== null);
  put(HP_NOW_NAMES, Math.min(hpMax, body.hp ?? hpMax));
  const mindMax = first(MIND_MAX_NAMES);
  if (mindMax !== null) put(MIND_NOW_NAMES, Math.min(Math.round(mindMax), body.mind ?? Math.round(mindMax)));
  return { ...r, get: (name: string) => extra.get(refKey(name)) ?? r.get(name) };
}

/** A skill check: d20 + the skill's value + the check bonus of its current step. */
type Roll = { id: number; label: string; d20: number; value: number; check: number; step: string | null };

function d20(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return (buf[0]! % 20) + 1;
}

type Ctx = { result: SheetResult; data: SheetRulesData; roll: (label: string, v: Computed | undefined) => void };
const RulesCtx = createContext<Ctx | null>(null);

/** Works the character's numbers out and hands them to the blocks below. */
export function SheetRulesProvider({ c, layout, data, children }: { c: Character; layout: SheetLayout; data?: SheetRulesData; children: ReactNode }) {
  const [rolls, setRolls] = useState<Roll[]>([]);
  const seq = useRef(0);
  const roll = useCallback((label: string, v: Computed | undefined) => {
    const r: Roll = { id: ++seq.current, label, d20: d20(), value: v?.value ?? 0, check: v?.check?.amount ?? 0, step: v?.check?.step ?? null };
    setRolls((prev) => [r, ...prev].slice(0, 5));
  }, []);
  const value = useMemo(() => {
    const d = data ?? { entries: [] };
    return { data: d, roll, result: withBody(computeSheet(characterBase(c, layout), d.entries, d.owned ?? []), d.body ?? NO_BODY) };
  }, [c, layout, data, roll]);
  return (
    <RulesCtx.Provider value={value}>
      {children}
      {rolls.length > 0 && <RollLog rolls={rolls} onClose={() => setRolls([])} />}
    </RulesCtx.Provider>
  );
}

const signed = (n: number) => (n >= 0 ? `+ ${fmt(n)}` : `− ${fmt(Math.abs(n))}`);

function RollLog({ rolls, onClose }: { rolls: Roll[]; onClose: () => void }) {
  const t = useT();
  return (
    <aside
      className="fixed inset-x-2 bottom-2 z-40 ml-auto max-w-sm border border-border bg-panel p-3 shadow-[0_20px_60px_-20px_var(--glow)] sm:right-4 sm:bottom-4"
      aria-live="polite"
      data-testid="roll-log"
      data-no-print
    >
      <div className="mb-1 flex items-center justify-between">
        <p className="label mb-0">{t("Checks")}</p>
        <button type="button" className="btn-ghost px-2 py-0" onClick={onClose} aria-label={t("Close")}>×</button>
      </div>
      <ul className="space-y-1">
        {rolls.map((r, i) => (
          <li key={r.id} className={i === 0 ? "" : "text-sm text-muted"} data-testid={i === 0 ? "roll-latest" : undefined}>
            <p className="flex items-baseline gap-3">
              <span className={`font-head font-bold ${i === 0 ? "text-3xl text-accent" : ""} ${r.d20 === 20 ? "text-good" : r.d20 === 1 ? "text-bad" : ""}`} data-testid={i === 0 ? "roll-total" : undefined}>
                {fmt(r.d20 + r.value + r.check)}
              </span>
              <span className="truncate">{r.label}</span>
            </p>
            {i === 0 && (
              <p className="text-xs text-muted" data-testid="roll-parts">
                d20 {r.d20} {signed(r.value)} {t("value")}
                {r.check !== 0 && ` ${signed(r.check)} ${t("check bonus")}${r.step ? ` (${r.step})` : ""}`}
                {r.d20 === 20 ? t(" · natural 20") : r.d20 === 1 ? t(" · natural 1") : ""}
              </p>
            )}
          </li>
        ))}
      </ul>
    </aside>
  );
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
  const { result, data, roll } = useRules();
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
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                {mode === "full" && e.milestones.length > 0 ? (
                  <button type="button" className="w-full text-left" onClick={() => setOpen(isOpen ? null : e.id)} aria-expanded={isOpen}>
                    <SkillBar label={e.name} value={value} base={base} max={max} milestones={e.milestones} />
                  </button>
                ) : (
                  <SkillBar label={e.name} value={value} base={base} max={max} milestones={e.milestones} />
                )}
              </div>
              <button
                type="button"
                className="btn-ghost shrink-0 px-2 py-0.5 text-base leading-none"
                onClick={() => roll(e.name, v)}
                title={t("Roll a {skill} check", { skill: e.name })}
                aria-label={t("Roll a {skill} check", { skill: e.name })}
                data-testid="skill-roll"
                data-no-print
              >
                🎲
              </button>
            </div>
            {v?.check && v.check.amount !== 0 && (
              <p className="mt-0.5 text-[0.8rem] text-accent" data-testid="skill-check">
                {t("Check")} {signed(v.check.amount)} · {v.check.step}
              </p>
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
                replacedText={t("replaced")}
                  nextText={t("Next")}
                  self={[e.name, e.ref]}
                  checkText={t("Check")}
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

/**
 * Skills or attributes as plain numbers with a unit, picked by tag:
 * resistances in %, carrying capacity in kg, or (warn) how many kg too much.
 */
export function ValuesBlock({ block, mode = "full" }: { block: SheetBlock; mode?: "overview" | "full" }) {
  const t = useT();
  const { result, data } = useRules();
  // On the overview, weight values give way to the weight bar (inventory) and the status icons.
  const list = data.entries.filter((e) => (e.kind === "skill" || e.kind === "attribute") && (!block.tag || e.tags.includes(block.tag)) && (mode === "full" || !isWeightName(e.ref || e.name)));
  if (!list.length) return <p className="text-sm italic text-muted">{t("No values with this tag in the rules database yet.")}</p>;
  const unit = block.unit ? ` ${block.unit}` : "";
  // The Kurzname if set; "Thermisch Widerstand %" shows as "Thermisch Widerstand" when the unit is already %.
  const labelOf = (e: RuleEntry) => {
    const short = String(e.data?.short ?? "").trim();
    if (short) return short;
    return block.unit?.includes("%") ? e.name.replace(/\s*%$/, "") : e.name;
  };
  return (
    <ul className="divide-y divide-line/10" data-testid="sheet-values">
      {list.map((e) => {
        const v = result.get(e.ref || e.name);
        const value = v?.value ?? 0;
        const bad = block.warn && value > 0;
        return (
          <li key={e.id} className="flex items-baseline justify-between gap-3 py-1" title={e.short_desc || undefined} data-testid="sheet-value">
            <span className="min-w-0 [overflow-wrap:anywhere]">{labelOf(e)}</span>
            <span className={`shrink-0 font-head text-lg font-bold ${bad ? "text-bad" : block.warn ? "text-muted" : ""}`}>
              {v ? fmt(value) : "—"}<span className="text-sm font-normal" data-no-i18n>{unit}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export { dodgeChance };

/** Carrying capacity, overload and weight values (shown as a bar and icons, not as numbers on the overview). */
export function isWeightName(name: string): boolean {
  const k = refKey(name);
  return [...CARRY_NAMES, ...OVERLOAD_NAMES, ...WEIGHT_NAMES.flatMap((w) => w.names)].some((n) => refKey(n) === k);
}

/** A values block that is only about weight (unit kg): left off the overview. */
export const isWeightBlock = (b: SheetBlock) => b.kind === "values" && /\bkg\b/i.test(b.unit ?? "");

/** The character's state as effect icons, for the overview. */
export function OverviewStatus() {
  const t = useT();
  const { result, data } = useRules();
  const owned = data.owned ?? [];
  const get = (n: string) => result.get(n)?.value;
  const first = (names: readonly string[]) => { for (const n of names) { const v = get(n); if (v !== undefined) return v; } return undefined; };
  const boxes = inventoryBoxes(get, owned, data.entries);
  const load = loadOf(get, gearWeight(data.entries, owned).all);
  const byId = new Map(data.entries.map((e) => [e.id, e]));
  const packCount = owned.filter((o) => o.uid && !o.slot && GEAR_KINDS.has(byId.get(o.entryId)?.kind ?? "")).length;
  const hpNow = first(HP_NOW_NAMES);
  const hpMax = first(HP_MAX_NAMES);
  const mindNow = first(MIND_NOW_NAMES);
  const mindMax = first(MIND_MAX_NAMES);
  const list = gearStatuses(t, {
    get, owned, entries: data.entries, result, load, boxes: boxes.total, packCount,
    hp: data.body && hpNow !== undefined && hpMax !== undefined ? { now: hpNow, max: hpMax } : null,
    mind: mindNow !== undefined && mindMax !== undefined ? { now: mindNow, max: mindMax } : null,
  });
  const taken = seenAs(owned, data.entries).map((x) => ({
    mark: { name: x.faction.name, icon: x.faction.icon_path ? data.icons?.[x.faction.icon_path] ?? null : null },
    pieces: x.pieces,
  }));
  if (!taken.length) return <StatusIcons list={list} />;
  return (
    <div className="space-y-2">
      <StatusIcons list={list} />
      <SeenAs list={taken} />
    </div>
  );
}

/** The armour the character wears and the chance to dodge, from the value Ausweichen. */
export function DefenseBlock() {
  const t = useT();
  const { result, data } = useRules();
  const off = new Set(data.body?.notWorn ?? []);
  const owned = data.owned ?? [];
  const worn = data.entries.filter((e) => e.kind === "armor" && result.owned.has(e.id) && !off.has(e.id) && owned.some((o) => o.entryId === e.id && (o.where ?? "worn") === "worn"));
  const evade = (() => { for (const n of MOD_NAMES.evade) { const v = result.get(n); if (v) return v.value; } return null; })();
  const dodgeOwn = (() => { for (const n of DODGE_PCT_NAMES) { const v = result.get(n); if (v) return v.value; } return null; })();
  const dodge = dodgeOwn !== null ? Math.round(Math.min(100, Math.max(0, dodgeOwn))) : evade !== null ? dodgeChance(evade) : null;
  const arOf = (e: (typeof worn)[number]) => {
    const d = (e.dcs ?? {}) as ArmorDcs;
    return d.layers?.length ? d.layers.reduce((a, l) => a + (Number(l.ar) || 0), 0) : Number(e.data?.armor) || 0;
  };
  return (
    <div className="flex flex-wrap items-start gap-x-6 gap-y-3" data-testid="sheet-defense">
      <div className="min-w-0 flex-1">
        <p className="font-sc text-[0.7rem] uppercase tracking-[0.1em] text-muted">{t("Armour worn")}</p>
        {worn.length ? (
          <ul className="mt-1 space-y-0.5">
            {worn.map((e) => (
              <li key={e.id} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 [overflow-wrap:anywhere]">{e.name}</span>
                <span className="shrink-0 font-head font-bold">{t("AR")} {fmt(arOf(e))}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm italic text-muted">{t("No armour worn.")}</p>
        )}
      </div>
      {dodge !== null && (
        <div className="flex flex-col items-center border border-border px-3 py-1 text-center" data-testid="sheet-dodge" title={dodgeOwn !== null ? undefined : t("Chance to dodge an attack without an Accuracy bonus (Ausweichen {n}).", { n: fmt(evade ?? 0) })}>
          <span className="font-head text-3xl font-bold leading-tight">{dodge}<span className="text-lg" data-no-i18n> %</span></span>
          <span className="font-sc text-[0.7rem] uppercase tracking-[0.1em] text-muted">{t("Dodge")}</span>
        </div>
      )}
    </div>
  );
}
