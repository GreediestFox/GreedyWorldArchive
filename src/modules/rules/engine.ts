// Works out a character's numbers from the rules database: base values,
// skill formulas, bonuses of the entries the character has, conditions and
// progression milestones. Pure; runs on the server and in the browser.
import { evalFormula, parseFormula, refKey, type FormulaNode } from "@/lib/formula";
import { ALWAYS_PRESENT, hasTag, modFormula, type RuleEffect, type RuleEntry, type RuleMilestone } from "./types";

import { entrySlot, GEAR_KINDS, gearWeight, isModEntry, isEquippedPiece, isWeaponLocal, pieceEffects, type GearPlace, type Owned } from "./gear";
export { defaultPlace, GEAR_KINDS, GEAR_PLACES, gearWeight, isEquipped, type GearPlace, type Owned } from "./gear";

/**
 * The weight values formulas can use: [Weight] / [Gewicht] for everything,
 * and one per place. Names: English first, then German.
 */
export const WEIGHT_NAMES: { key: "all" | GearPlace; names: string[] }[] = [
  { key: "all", names: ["Weight", "Gewicht"] },
  { key: "worn", names: ["Weight worn", "Gewicht getragen"] },
  { key: "hands", names: ["Weight in hands", "Gewicht Hände"] },
  { key: "pack", names: ["Weight in backpack", "Gewicht Rucksack"] },
];

/** Kinds a "values" tag bonus reaches (every attribute and skill with the tag). */
export const TAG_VALUE_KINDS = new Set(["attribute", "skill"]);

/** A tag bonus that applies to one piece of gear ("+2 Treffsicherheit" from a perk, for Sowjetische Waffe). */
export type GearBonus = { target: string; op: RuleEffect["op"]; amount: number; label: string; tag: string; from: string };

export type ValuePart = { label: string; op: RuleEffect["op"]; amount: number; from?: string };

export type Computed = {
  name: string;
  value: number;
  base: number;
  parts: ValuePart[];
  entryId?: string;
  max?: number | null;
  /**
   * Skill check bonus: what the current step of the skill's own progression
   * adds to a roll ("Geschick + 6" on Geschick's own "Legende" step). Only the
   * highest step reached counts; it doesn't change the value itself.
   */
  check?: { amount: number; step: string };
};

/** The highest step a value has reached. */
export function currentStep<M extends { at: number }>(milestones: M[] | undefined, value: number): M | undefined {
  let best: M | undefined;
  for (const m of milestones ?? []) if (value >= m.at && (!best || m.at > best.at)) best = m;
  return best;
}

/** What a milestone's calculation changes: steps that replace others only replace ones on the same thing. */
const effectKey = (fx: RuleEffect) => `${fx.on ?? ""}|${fx.tag ? refKey(fx.tag) : ""}|${refKey(fx.target)}`;

/**
 * The reached steps whose calculations count: a later reached step marked
 * "replaces earlier steps" switches off the earlier ones on the same value.
 */
export function countingSteps<M extends Pick<RuleMilestone, "at" | "effect" | "replaces">>(reached: M[]): M[] {
  return reached.filter((m) => !m.effect || !reached.some((n) => n !== m && n.replaces && n.effect && n.at > m.at && effectKey(n.effect) === effectKey(m.effect!)));
}

/** Sheet values that hold the attack bonus / extra damage; a weapon skill's steps aimed at them count only for its own weapons. */
const WEAPON_ACC = ["Treffsicherheit", "Treffersicherheit", "Accuracy"].map(refKey);
const WEAPON_DMG = ["Schaden", "Damage"].map(refKey);
const isWeaponSkillTarget = (target: string) => { const k = refKey(target); return WEAPON_ACC.includes(k) || WEAPON_DMG.includes(k); };

/** Whether a milestone's effect points back at its own skill (a check bonus, not a value change). */
export function isSelfEffect(entry: Pick<RuleEntry, "name" | "ref">, effect: RuleEffect | null | undefined): boolean {
  if (!effect?.target.trim()) return false;
  const k = refKey(effect.target);
  return k === refKey(entry.ref || entry.name) || k === refKey(entry.name);
}

export type SheetResult = {
  get(name: string): Computed | undefined;
  values: Map<string, Computed>;
  /** Entries the character has, incl. ones unlocked by milestones. */
  owned: Set<string>;
  /** Entries whose condition fails right now. */
  blocked: Set<string>;
  /** Milestones reached, by skill entry id. */
  reached: Map<string, RuleMilestone[]>;
  /** Problems: unknown names, loops, broken formulas. */
  problems: string[];
  /** Whether the character meets an entry's requirements (perks), and what is missing. */
  meets(entry: Pick<RuleEntry, "reqs">): { ok: boolean; missing: { ref: string; min: number; have: number }[] };
  /** Tag bonuses ("gear") that reach this weapon, armour or item, whether it is equipped or not. */
  gearBonuses(item: Pick<RuleEntry, "tags">): GearBonus[];
  /** Whether owned gear is equipped (not in the backpack). */
  equipped(entryId: string): boolean;
  /**
   * Steps of a skill aimed at Treffsicherheit or Schaden: they count only for
   * weapons that use that skill as their Fertigkeit (tag = the skill's name).
   */
  skillBonuses(skill: string): GearBonus[];
};

type Base = Record<string, number | string>;

const cache = new Map<string, FormulaNode | null | Error>();
function tree(src: string): FormulaNode | null {
  const hit = cache.get(src);
  if (hit instanceof Error) throw hit;
  if (hit !== undefined) return hit;
  try {
    const n = parseFormula(src);
    if (cache.size > 2000) cache.clear();
    cache.set(src, n);
    return n;
  } catch (e) {
    cache.set(src, e as Error);
    throw e;
  }
}

/**
 * base   values the sheet itself holds (HP, Strength, the GM's own values),
 *        as numbers or formulas, by reference name
 * entries every rules entry the sheet uses
 * owned  what the character has (skills are always there; abilities, items
 *        and the rest only when owned)
 */
export function computeSheet(base: Base, entries: RuleEntry[], ownedIn: Owned[]): SheetResult {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const byName = new Map<string, RuleEntry>();
  for (const e of entries) {
    if (!byName.has(refKey(e.ref || e.name))) byName.set(refKey(e.ref || e.name), e);
    if (!byName.has(refKey(e.name))) byName.set(refKey(e.name), e);
  }
  const baseMap = new Map(Object.entries(base).map(([k, v]) => [refKey(k), { name: k, v }]));
  // What the gear weighs, for formulas such as [Gewicht] / [Stärke] (unless the sheet has its own value of that name).
  const weights = gearWeight(entries, ownedIn);
  for (const w of WEIGHT_NAMES) for (const n of w.names) if (!baseMap.has(refKey(n))) baseMap.set(refKey(n), { name: n, v: weights[w.key] });
  const points = new Map<string, number>();
  const owned = new Set<string>();
  const places = new Map<string, boolean>();
  // Effects of equipped pieces: the GM's own per piece and those of fitted mods.
  // On a weapon, accuracy / damage / its skill only count for that weapon (see weapons.ts).
  const pieceFx: RuleEntry[] = [];
  for (const o of ownedIn) {
    const e = byId.get(o.entryId);
    if (!e) continue;
    owned.add(o.entryId);
    if (GEAR_KINDS.has(e.kind)) {
      const on = isEquippedPiece(e.kind, o);
      places.set(o.entryId, (places.get(o.entryId) ?? false) || on);
      const fx = on ? pieceEffects(o, byId).filter((x) => e.kind !== "weapon" || !isWeaponLocal(x.effect.target, String(e.data?.skill ?? ""))) : [];
      if (fx.length) pieceFx.push({ ...e, id: `piece:${o.uid ?? e.id}`, name: fx[0]!.from, requires: "", milestones: [], unlocks: [], effects: fx.map((x) => ({ ...x.effect, label: x.effect.label || x.from })) });
    }
    if (o.points) points.set(o.entryId, (points.get(o.entryId) ?? 0) + o.points);
  }

  let result!: SheetResult;
  for (let pass = 0; pass < 8; pass++) {
    result = runPass(baseMap, byName, entries, owned, points, places, pieceFx);
    let grew = false;
    for (const ms of result.reached.values())
      for (const m of ms) if (m.unlock && byId.has(m.unlock) && !owned.has(m.unlock)) { owned.add(m.unlock); grew = true; }
    // Entries a character has (and that work right now) unlock others, e.g. a perk → an ability.
    for (const id of [...owned]) {
      const e = byId.get(id)!;
      if (!e.unlocks?.length || result.blocked.has(id)) continue;
      for (const u of e.unlocks) if (byId.has(u) && !owned.has(u)) { owned.add(u); grew = true; }
    }
    if (!grew) break;
  }
  return result;
}

function runPass(
  baseMap: Map<string, { name: string; v: number | string }>,
  byName: Map<string, RuleEntry>,
  entries: RuleEntry[],
  owned: Set<string>,
  points: Map<string, number>,
  places: Map<string, boolean>,
  pieceFx: RuleEntry[] = [],
): SheetResult {
  const problems = new Set<string>();
  const values = new Map<string, Computed>();
  const busy = new Set<string>();
  const condMemo = new Map<string, boolean>();
  const condBusy = new Set<string>();
  const reachedMemo = new Map<string, RuleMilestone[]>();

  const present = (e: RuleEntry) => ALWAYS_PRESENT.has(e.kind) || owned.has(e.id);
  // "<Attribute> Mod" for attributes with a modifier formula.
  const modOf = new Map<string, RuleEntry>();
  for (const e of entries) if (e.kind === "attribute" && e.modifier?.trim()) modOf.set(refKey(`${e.ref || e.name} Mod`), e);

  // Effects by target name, from owned entries and reached milestones.
  type Src = { effect: RuleEffect; entry: RuleEntry; milestone?: RuleMilestone };
  const effectsFor = new Map<string, Src[]>();
  const pushEffect = (s: Src) => {
    const k = refKey(s.effect.target);
    if (!effectsFor.has(k)) effectsFor.set(k, []);
    effectsFor.get(k)!.push(s);
  };
  // Tag bonuses: "values" fan out to every attribute/skill with the tag; "gear" wait for gearBonuses().
  const gearSrcs: Src[] = [];
  // A skill's steps on Treffsicherheit / Schaden: only for weapons using that skill.
  const skillSrcs: Src[] = [];
  const weaponSkills = new Set(entries.filter((e) => e.kind === "weapon").map((e) => refKey(String(e.data?.skill ?? ""))).filter(Boolean));
  const isWeaponSkill = (e: RuleEntry) => e.kind === "skill" && (weaponSkills.has(refKey(e.ref || e.name)) || weaponSkills.has(refKey(e.name)));
  const route = (s: Src) => {
    const { on, tag } = s.effect;
    if (on === "gear" && tag) return void gearSrcs.push(s);
    if (!on && s.milestone && isWeaponSkill(s.entry) && isWeaponSkillTarget(s.effect.target) && !isSelfEffect(s.entry, s.effect)) return void skillSrcs.push(s);
    if (on === "values" && tag) {
      for (const x of entries)
        if (TAG_VALUE_KINDS.has(x.kind) && hasTag(x, tag)) pushEffect({ ...s, effect: { ...s.effect, target: x.ref || x.name } });
      return;
    }
    pushEffect(s);
  };
  for (const e of entries) {
    if (!present(e)) continue;
    // Gear that goes on the body (or into a weapon as a mod) only works while equipped;
    // a mod's effects come with the weapon it is fitted to.
    const slotted = GEAR_KINDS.has(e.kind) && entrySlot(e) !== "";
    if (!slotted || (places.get(e.id) && !isModEntry(e)))
      for (const effect of e.effects ?? []) route({ effect, entry: e });
    for (const m of e.milestones ?? []) if (m.effect) route({ effect: m.effect, entry: e, milestone: m });
  }
  for (const e of pieceFx) for (const effect of e.effects) route({ effect, entry: e });

  const scope = {
    get: (name: string) => value(name)?.value,
    has: (name: string) => {
      const e = byName.get(refKey(name));
      if (!e) return false;
      if (ALWAYS_PRESENT.has(e.kind)) return owned.has(e.id) || (value(name)?.value ?? 0) > 0;
      return owned.has(e.id) && active(e);
    },
  };

  function run(src: string, where: string): number {
    if (!src.trim()) return 0;
    try {
      const missing = new Set<string>();
      const v = evalFormula(tree(src), scope, missing);
      for (const m of missing) problems.add(`${where}: unknown name "${m}"`);
      return v;
    } catch (e) {
      problems.add(`${where}: ${(e as Error).message}`);
      return 0;
    }
  }

  function active(e: RuleEntry): boolean {
    if (!e.requires?.trim()) return true;
    const memo = condMemo.get(e.id);
    if (memo !== undefined) return memo;
    if (condBusy.has(e.id)) return false;
    condBusy.add(e.id);
    const ok = run(e.requires, `${e.name} (condition)`) !== 0;
    condBusy.delete(e.id);
    condMemo.set(e.id, ok);
    return ok;
  }

  function milestonesReached(e: RuleEntry): RuleMilestone[] {
    const memo = reachedMemo.get(e.id);
    if (memo) return memo;
    const ms = e.milestones ?? [];
    if (!ms.length) return [];
    const v = values.get(refKey(e.ref || e.name))?.value ?? value(e.ref || e.name)?.value ?? 0;
    const out = ms.filter((m) => v >= m.at);
    reachedMemo.set(e.id, out);
    return out;
  }

  function value(name: string): Computed | undefined {
    const k = refKey(name);
    const done = values.get(k);
    if (done) return done;
    if (busy.has(k)) {
      problems.add(`"${name}" depends on itself`);
      return { name, value: 0, base: 0, parts: [] };
    }
    const modEntry = byName.has(k) ? undefined : modOf.get(k);
    const entry = byName.get(k);
    // An attribute from the rules stands in for the sheet's own value of that name (and its Mod).
    const own = (entry?.kind === "attribute" || modEntry) ? undefined : baseMap.get(k);
    if (!entry && !own && !modEntry) return undefined;
    busy.add(k);

    let baseV = 0;
    let label = name;
    if (modEntry) {
      label = `${modEntry.ref || modEntry.name} Mod`;
      baseV = run(modFormula(modEntry.modifier, modEntry.ref || modEntry.name), `${modEntry.name} (modifier)`);
    }
    if (own) {
      label = own.name;
      baseV = typeof own.v === "number" ? own.v : run(own.v, own.name);
    }
    if (entry) {
      label = entry.ref || entry.name;
      if (entry.formula) baseV += run(entry.formula, entry.name);
      else if (!own && !ALWAYS_PRESENT.has(entry.kind)) baseV = owned.has(entry.id) ? 1 : 0;
      baseV += points.get(entry.id) ?? 0;
    }

    const parts: ValuePart[] = [];
    if (entry && points.get(entry.id)) parts.push({ label: "Points", op: "+", amount: points.get(entry.id)! });
    let v = baseV;
    const srcs = effectsFor.get(k) ?? [];
    const applies = (s: Src) => {
      if (!active(s.entry)) return false;
      if (s.milestone) {
        // The skill's own milestone can't depend on the value it changes.
        if (refKey(s.entry.ref || s.entry.name) === k || isSelfEffect(s.entry, s.effect)) return false;
        return countingSteps(milestonesReached(s.entry)).includes(s.milestone);
      }
      return true;
    };
    const live = srcs.filter(applies);
    for (const op of ["=", "+", "-", "*"] as const) {
      for (const s of live.filter((x) => x.effect.op === op)) {
        const amount = run(s.effect.formula, `${s.entry.name} → ${s.effect.target}`);
        if (op === "=") v = amount;
        else if (op === "+") v += amount;
        else if (op === "-") v -= amount;
        else v *= amount;
        parts.push({ label: s.effect.label || s.milestone?.title || s.entry.name, op, amount, from: s.entry.id });
      }
    }
    busy.delete(k);
    const out: Computed = { name: label, value: v, base: baseV, parts, entryId: entry?.id, max: entry?.max_value ?? null };
    values.set(k, out);
    // The current step's effect on the skill itself is its check bonus.
    if (entry?.milestones?.length && active(entry)) {
      const step = currentStep(entry.milestones, v);
      if (step?.effect && isSelfEffect(entry, step.effect)) {
        const amount = run(step.effect.formula, `${entry.name} → ${step.title || step.at} (check)`);
        const op = step.effect.op;
        const bonus = op === "-" ? -amount : op === "+" || op === "=" ? amount : 0;
        out.check = { amount: bonus, step: step.title || String(step.at) };
      }
    }
    return out;
  }

  for (const [, b] of baseMap) value(b.name);
  for (const e of entries) if (present(e)) value(e.ref || e.name);
  const blocked = new Set<string>();
  for (const e of entries) if (owned.has(e.id) && !active(e)) blocked.add(e.id);
  const reached = new Map<string, RuleMilestone[]>();
  for (const e of modOf.values()) value(`${e.ref || e.name} Mod`);
  for (const e of entries) if (ALWAYS_PRESENT.has(e.kind) || owned.has(e.id)) {
    const r = milestonesReached(e);
    if (r.length) reached.set(e.id, r);
  }

  return {
    get: (name) => values.get(refKey(name)),
    values,
    owned: new Set(owned),
    blocked,
    reached,
    problems: [...problems],
    meets: (e) => {
      const missing: { ref: string; min: number; have: number }[] = [];
      for (const r of e.reqs ?? []) {
        const have = value(r.ref)?.value ?? 0;
        if (have < r.min) missing.push({ ref: r.ref, min: r.min, have });
      }
      return { ok: missing.length === 0, missing };
    },
    gearBonuses: (item) => {
      const out: GearBonus[] = [];
      for (const s of gearSrcs) {
        if (!hasTag(item, s.effect.tag) || !active(s.entry)) continue;
        if (s.milestone && !countingSteps(milestonesReached(s.entry)).includes(s.milestone)) continue;
        const amount = run(s.effect.formula, `${s.entry.name} → ${s.effect.target} (${s.effect.tag})`);
        out.push({ target: s.effect.target, op: s.effect.op, amount, label: s.effect.label || s.milestone?.title || s.entry.name, tag: s.effect.tag!, from: s.entry.id });
      }
      return out;
    },
    equipped: (id) => places.get(id) ?? false,
    skillBonuses: (skill) => {
      const out: GearBonus[] = [];
      const k = refKey(skill);
      if (!k) return out;
      for (const s of skillSrcs) {
        if (refKey(s.entry.ref || s.entry.name) !== k && refKey(s.entry.name) !== k) continue;
        if (!active(s.entry) || !countingSteps(milestonesReached(s.entry)).includes(s.milestone!)) continue;
        const amount = run(s.effect.formula, `${s.entry.name} → ${s.effect.target}`);
        out.push({ target: s.effect.target, op: s.effect.op, amount, label: s.effect.label || s.milestone?.title || s.entry.name, tag: s.entry.ref || s.entry.name, from: s.entry.id });
      }
      return out;
    },
  };
}

/** Every name a formula can use, for the # picker and the checker. */
export function knownNames(base: string[], entries: Pick<RuleEntry, "name" | "ref" | "kind">[]): { name: string; group: string }[] {
  const seen = new Set<string>();
  const out: { name: string; group: string }[] = [];
  const add = (name: string, group: string) => {
    const k = refKey(name);
    if (!name.trim() || seen.has(k)) return;
    seen.add(k);
    out.push({ name, group });
  };
  for (const b of base) add(b, "sheet");
  for (const e of entries) add(e.ref || e.name, e.kind);
  return out;
}
