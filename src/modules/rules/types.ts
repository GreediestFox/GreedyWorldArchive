import { cleanDcs } from "@/modules/damage/dcs";
import { THROWN_CLASS_KEYS, WEAPON_CLASSES, WEAPON_CLASS_KEYS } from "./weapon-classes";
import { APPLY_KINDS, cleanApplies, type StatusApply } from "./status";
// The GM's rules database ("Rules"): attributes, skills, perks, abilities,
// weapon types, damage types, armor types, items… kept in
// public.rule_entries (migrations 0012, 0014). Every entry has a reference
// name that formulas use, e.g. [Revolver].
//
// The four linked groups: attributes raise skills (through the skills'
// formulas); skills go up by picking perks; a perk can be picked once its
// requirements (attribute and skill levels) are met; abilities are unlocked
// by perks or by steps on a skill's progression.

export type RuleKind = "attribute" | "skill" | "perk" | "ability" | "weapon" | "ammo" | "damage" | "armor" | "item" | "material" | "faction" | "status";

export const RULE_KINDS: { kind: RuleKind; title: string; plural: string; hint: string }[] = [
  { kind: "attribute", title: "Attribute", plural: "Attributes", hint: "A base value every character has (e.g. Strength). Players raise it with points; skills use it in their formulas." },
  { kind: "skill", title: "Skill", plural: "Skills", hint: "A value that grows, shown as a fillable bar with a progression track. It goes up through perks." },
  { kind: "perk", title: "Perk", plural: "Perks", hint: "Players pick it once its requirements are met (e.g. Revolver 15). Raises skills and can unlock abilities." },
  { kind: "ability", title: "Ability", plural: "Special abilities", hint: "Unlocked by a perk or a step on a skill's progression; its bonuses change other values." },
  { kind: "weapon", title: "Weapon type", plural: "Weapon types", hint: "Damage, damage type and which skill it uses. A gun with a calibre takes its damage from the loaded ammunition." },
  { kind: "ammo", title: "Ammunition", plural: "Ammunition", hint: "What a gun fires: damage dice, damage type, penetration and effects (EP01 ballistics). Guns with the same calibre can load it (migration 0017)." },
  { kind: "damage", title: "Damage type", plural: "Damage types", hint: "Fire, cut, blunt… for weapons and resistances." },
  { kind: "armor", title: "Armor type", plural: "Armor types", hint: "Layers of materials with their armour rating, coverage per hit zone and what it costs to wear." },
  { kind: "material", title: "Material", plural: "Materials", hint: "What armour layers are made of: resistance per damage type and durability (EP01 DCS)." },
  { kind: "item", title: "Item", plural: "Items", hint: "Things characters can carry; can give bonuses while held." },
  { kind: "status", title: "Status effect", plural: "Status effects", hint: "A state a character is in for some rounds, e.g. Blinded from a flashbang or Bleeding: damage per round, lost action or movement points and bonuses or penalties. Weapons, ammunition and items cause it (migration 0019)." },
  { kind: "faction", title: "Faction", plural: "Factions", hint: "A group of your world with its symbol or flag (the picture) and its lore. Weapons, armour and items can carry its flag: whoever wears them is taken for one of them (migration 0018)." },
];

export const KIND_SET = new Set<RuleKind>(RULE_KINDS.map((k) => k.kind));

/** "+5 Revolver": change another value while the entry is active. */
export type RuleEffect = {
  id: string;
  /** Reference name of the value it changes (HP, Strength, Revolver…). */
  target: string;
  op: "+" | "-" | "*" | "=";
  /** A formula; a plain number is fine. */
  formula: string;
  /** Shown on the sheet, e.g. "Cowboy". Optional. */
  label?: string;
  /**
   * Tag-targeted bonus (works like a class):
   *   "values": every attribute and skill with this tag changes (target unused)
   *   "gear":   the target changes only for the character's equipped weapons,
   *             armour and items with this tag ("+2 Treffsicherheit with
   *             Sowjetische Waffe")
   */
  on?: "values" | "gear";
  tag?: string;
};

/** "+2 Treffsicherheit 🏷 Sowjetische Waffe", "+1 🏷 Fernkampf": a bonus in one short line. */
export const effectText = (x: RuleEffect) =>
  `${x.op}${x.formula}${x.target ? ` ${x.target}` : ""}${x.on && x.tag ? ` 🏷 ${x.tag}` : ""}`;

/** Whether an entry carries a tag (any case). */
export const hasTag = (e: { tags?: string[] }, tag: string | undefined) => {
  const k = (tag ?? "").trim().toLocaleLowerCase("de");
  return !!k && (e.tags ?? []).some((x) => x.trim().toLocaleLowerCase("de") === k);
};

/** "Revolver 15": what a character needs before it can pick a perk. */
export type RuleReq = { id: string; ref: string; min: number };

/** A step on a skill's progression track. */
export type RuleMilestone = {
  id: string;
  /** Reached when the skill's value is at least this. */
  at: number;
  title: string;
  text: string;
  /** Another entry the character gets when this is reached. */
  unlock?: string | null;
  /** An extra calculation that applies from then on. */
  effect?: RuleEffect | null;
  /**
   * Replaces earlier steps: once reached, the earlier steps' calculations on
   * the same value stop counting (level 10 "+5 Rückstoß" instead of level 5's
   * "+10", not on top of it). Off = steps add up.
   */
  replaces?: boolean;
};

export type RuleEntry = {
  id: string;
  campaign_id: string;
  kind: RuleKind;
  name: string;
  /** Name used in formulas; defaults to the name. */
  ref: string;
  short_desc: string;
  /** Kind-specific data, see the editor (damage dice, armor value, weight…). */
  data: Record<string, string | number>;
  /** Base value. For a skill: where its bar starts before bonuses. */
  formula: string;
  /** Skills: the bar's maximum. */
  max_value: number | null;
  /** Only usable while this condition holds (empty = always). */
  requires: string;
  effects: RuleEffect[];
  milestones: RuleMilestone[];
  /** Perks: needed before a character can pick it (migration 0014). Weapons, armour, items: needed to equip or hold it. */
  reqs: RuleReq[];
  /** Weapons, ammunition, items: the statuses they cause (migration 0019). */
  applies: StatusApply[];
  /** Entry ids a character gets while it has this one (migration 0014). */
  unlocks: string[];
  /** Attributes: the modifier, "<ref> Mod"; [Value] stands for the attribute (migration 0014). */
  modifier: string;
  /** EP01 DCS values: armour layers and coverage, weapon penetration, material resistances (migration 0015). */
  dcs: Record<string, unknown>;
  tags: string[];
  icon_path: string | null;
  /** Players can read the full description too. */
  full_public: boolean;
  /** Left off the players' list (they still see it once their character has it). */
  hidden: boolean;
  sort: number;
  created_at: string;
  updated_at: string;
};

/** The GM's long text, in its own table so players only get it when allowed. */
export type RuleEntryDetails = { entry_id: string; full_desc: string };

/** Kind-specific fields shown in the editor and on the entry page. */
export const KIND_FIELDS: Record<RuleKind, { key: string; label: string; type: "text" | "number" | "ref" | "choice"; refKind?: RuleKind; options?: string[] }[]> = {
  attribute: [{ key: "short", label: "Short name", type: "text" }],
  perk: [{ key: "cost", label: "Cost", type: "text" }],
  skill: [{ key: "dice", label: "Roll on use", type: "text" }],
  ability: [{ key: "cost", label: "Cost", type: "text" }, { key: "uses", label: "Uses", type: "text" }],
  weapon: [
    { key: "wclass", label: "Weapon class", type: "choice", options: WEAPON_CLASS_KEYS },
    { key: "damage", label: "Damage", type: "text" },
    { key: "damage_type", label: "Damage type", type: "ref", refKind: "damage" },
    { key: "skill", label: "Skill used", type: "ref", refKind: "skill" },
    { key: "skill_min", label: "Minimum skill to wield", type: "number" },
    { key: "range", label: "Range", type: "text" },
    { key: "caliber", label: "Calibre", type: "text" },
    { key: "magazine", label: "Magazine size", type: "number" },
    { key: "weight", label: "Weight", type: "number" },
    { key: "hands", label: "Hands", type: "choice", options: ["1", "2"] },
    { key: "durability", label: "Durability", type: "number" },
    { key: "faction", label: "Faction", type: "ref", refKind: "faction" },
  ],
  ammo: [
    { key: "damage", label: "Damage", type: "text" },
    { key: "damage_type", label: "Damage type", type: "ref", refKind: "damage" },
    { key: "caliber", label: "Calibre", type: "text" },
    { key: "weight", label: "Weight per round", type: "number" },
    { key: "price", label: "Price", type: "text" },
  ],
  damage: [{ key: "color", label: "Colour", type: "text" }],
  armor: [
    { key: "armor", label: "Armor value", type: "number" },
    { key: "penalty", label: "Penalty", type: "text" },
    { key: "weight", label: "Weight", type: "number" },
    { key: "slot", label: "Slot", type: "choice", options: ["head", "body", "outfit", "back"] },
    { key: "durability", label: "Durability", type: "number" },
    { key: "faction", label: "Faction", type: "ref", refKind: "faction" },
  ],
  material: [],
  item: [
    { key: "weight", label: "Weight", type: "number" },
    { key: "price", label: "Price", type: "text" },
    { key: "rarity", label: "Rarity", type: "text" },
    { key: "slot", label: "Slot", type: "choice", options: ["", "head", "body", "outfit", "back", "grip", "ammo", "muzzle", "scope"] },
    { key: "boxes", label: "Extra boxes", type: "number" },
    { key: "wclass", label: "On the weapons page as", type: "choice", options: THROWN_CLASS_KEYS },
    { key: "durability", label: "Durability", type: "number" },
    { key: "faction", label: "Faction", type: "ref", refKind: "faction" },
  ],
  faction: [],
  status: [
    { key: "rounds", label: "Rounds (0 = until removed)", type: "number" },
    { key: "damage", label: "Damage per round", type: "text" },
    { key: "hits", label: "Damage goes to", type: "choice", options: ["hp", "blood", "mind", "rad", "chem", "fatigue"] },
    { key: "damage_type", label: "Damage type", type: "ref", refKind: "damage" },
    { key: "ap", label: "Action points lost per round", type: "number" },
    { key: "move", label: "Movement points lost per round", type: "number" },
    { key: "stack", label: "Caused again", type: "choice", options: ["refresh", "add"] },
    { key: "icon", label: "Symbol (emoji)", type: "text" },
  ],
};

/** Shown for the values of "choice" fields (English; t() gives German). */
export const CHOICE_LABELS: Record<string, string> = {
  "": "None (inventory only)",
  head: "Head",
  body: "Chest",
  outfit: "Full body",
  back: "Backpack",
  feet: "Boots (old slot, not used)",
  neck: "Necklace (old slot, not used)",
  ring: "Ring (old slot, not used)",
  grip: "Weapon mod: grip",
  ammo: "Weapon mod: ammo",
  muzzle: "Weapon mod: muzzle",
  scope: "Weapon mod: scope",
  hp: "HP",
  blood: "Blood loss (BP)",
  mind: "Mind",
  rad: "Radiation (RP)",
  chem: "Chemical exposure",
  fatigue: "Fatigue",
  refresh: "Longer duration and higher damage win",
  add: "Damage adds up (bleeding, poison)",
  "1": "One-handed",
  "2": "Two-handed (both hands)",
  ...WEAPON_CLASSES,
};

export type KindField = (typeof KIND_FIELDS)[RuleKind][number];

/** Kinds with EP01 DCS values (rule_entries.dcs). */
export const DCS_KINDS = new Set<RuleKind>(["damage", "material", "armor", "weapon", "ammo"]);

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

const str = (v: unknown, max: number) => String(v ?? "").slice(0, max);
const cleanId = (v: unknown) => str(v, 20).replace(/[^a-z0-9_-]/gi, "") || newId();

export function cleanEffect(v: unknown): RuleEffect | null {
  const e = (v ?? {}) as Partial<RuleEffect>;
  const tag = str(e.tag, 40).trim();
  const on = tag && (e.on === "values" || e.on === "gear") ? e.on : undefined;
  const target = on === "values" ? "" : str(e.target, 80).trim();
  if (!target && on !== "values") return null;
  const op = (["+", "-", "*", "="] as const).includes(e.op as never) ? (e.op as RuleEffect["op"]) : "+";
  const out: RuleEffect = { id: cleanId(e.id), target, op, formula: str(e.formula, 500).trim() || "0" };
  const label = str(e.label, 80).trim();
  if (label) out.label = label;
  if (on) { out.on = on; out.tag = tag; }
  return out;
}

/** "[Value]" / "#Wert" in a modifier formula stand for the value itself. */
const VALUE_REF = /\[\s*(?:value|wert)\s*\]|#(?:value|wert)\b/giu;

/** The modifier formula of one value, e.g. rounddown(([Agilität] - 10) / 2). */
export function modFormula(mod: string, label: string): string {
  return mod.replace(VALUE_REF, `[${label}]`);
}

/** Kinds always present on every character (the others only when owned). */
export const ALWAYS_PRESENT = new Set<RuleKind>(["attribute", "skill"]);
/** Kinds whose requirements (reqs) count: perks to pick, gear to equip or hold. */
export const REQ_KINDS = new Set<RuleKind>(["perk", "weapon", "armor", "item"]);

/** What a character still lacks to equip or hold a piece of gear (empty = all met, or no requirements). */
export function gearNeeds(e: Pick<RuleEntry, "kind" | "reqs">, r: { meets(e: Pick<RuleEntry, "reqs">): { missing: { ref: string; min: number; have: number }[] } }) {
  return e.kind !== "perk" && REQ_KINDS.has(e.kind) && e.reqs?.length ? r.meets(e).missing : [];
}

/** Kinds players may add to their own character themselves. */
export const PLAYER_PICKS = new Set<RuleKind>(["perk", "weapon", "armor", "item", "ammo"]);
/** Kinds whose value players may raise with their own points. */
export const PLAYER_POINTS = new Set<RuleKind>(["attribute"]);

/** Shapes untrusted editor input into what the database keeps. */
export function cleanEntryInput(v: Record<string, unknown>) {
  const kind = KIND_SET.has(v.kind as RuleKind) ? (v.kind as RuleKind) : "skill";
  const name = str(v.name, 80).trim();
  const ref = str(v.ref, 80).replace(/[[\]#"]/g, "").trim() || name;
  const data: Record<string, string | number> = {};
  const rawData = (v.data ?? {}) as Record<string, unknown>;
  for (const f of KIND_FIELDS[kind]) {
    const x = rawData[f.key];
    if (x === undefined || x === null || x === "") continue;
    if (f.type === "number") {
      const n = Number(String(x).replace(",", "."));
      if (Number.isFinite(n)) data[f.key] = n;
    } else if (f.type === "choice") {
      if (f.options?.includes(String(x))) data[f.key] = String(x);
    } else data[f.key] = str(x, 200);
  }
  const max = v.max_value === "" || v.max_value === null || v.max_value === undefined ? null : Number(v.max_value);
  const effects = (Array.isArray(v.effects) ? v.effects.slice(0, 30) : []).map(cleanEffect).filter(Boolean) as RuleEffect[];
  const milestones: RuleMilestone[] = (Array.isArray(v.milestones) ? v.milestones.slice(0, 40) : [])
    .map((m: Partial<RuleMilestone>) => ({
      id: cleanId(m?.id),
      at: Number.isFinite(Number(m?.at)) ? Number(m?.at) : 0,
      title: str(m?.title, 80).trim(),
      text: str(m?.text, 1000),
      unlock: m?.unlock ? str(m.unlock, 40) : null,
      effect: m?.effect ? cleanEffect(m.effect) : null,
      ...(m?.replaces ? { replaces: true } : {}),
    }))
    .filter((m) => m.title || m.text || m.unlock || m.effect)
    .sort((a, b) => a.at - b.at);
  const tags = [...new Set((Array.isArray(v.tags) ? v.tags : String(v.tags ?? "").split(","))
    .map((t) => str(t, 40).trim())
    .filter(Boolean))].slice(0, 20);
  const reqs: RuleReq[] = (Array.isArray(v.reqs) ? v.reqs.slice(0, 20) : [])
    .map((r: Partial<RuleReq>) => ({ id: cleanId(r?.id), ref: str(r?.ref, 80).replace(/[[\]#"]/g, "").trim(), min: Number.isFinite(Number(r?.min)) ? Number(r?.min) : 0 }))
    .filter((r) => r.ref);
  const unlocks = [...new Set((Array.isArray(v.unlocks) ? v.unlocks : []).map((x) => str(x, 40)).filter((x) => /^[0-9a-f-]{36}$/i.test(x)))].slice(0, 30);
  return {
    ...(DCS_KINDS.has(kind) && v.dcs !== undefined ? { dcs: cleanDcs(kind, v.dcs) } : {}),
    // Only sent when the entry uses it, so saving works before migration 0019.
    ...(APPLY_KINDS.has(kind) && Array.isArray(v.applies) ? { applies: cleanApplies(v.applies) } : {}),
    kind,
    name,
    reqs,
    unlocks,
    modifier: kind === "attribute" ? str(v.modifier, 500).trim() : "",
    ref,
    short_desc: str(v.short_desc, 500),
    data,
    formula: str(v.formula, 2000).trim(),
    max_value: max !== null && Number.isFinite(max) ? max : null,
    requires: str(v.requires, 2000).trim(),
    effects,
    milestones,
    tags,
    full_public: Boolean(v.full_public),
    hidden: Boolean(v.hidden),
  };
}
