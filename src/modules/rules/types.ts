// The GM's rules database ("Rules"): skills, abilities, weapon types, damage
// types, armor types, items… kept in public.rule_entries (migration 0012).
// Every entry has a reference name that formulas use, e.g. [Revolver].

export type RuleKind = "skill" | "ability" | "weapon" | "damage" | "armor" | "item";

export const RULE_KINDS: { kind: RuleKind; title: string; plural: string; hint: string }[] = [
  { kind: "skill", title: "Skill", plural: "Skills", hint: "A value that grows, shown as a fillable bar with a progression track." },
  { kind: "ability", title: "Ability", plural: "Special abilities", hint: "Something a character has or learns; its bonuses change other values." },
  { kind: "weapon", title: "Weapon type", plural: "Weapon types", hint: "Damage, damage type and which skill it uses." },
  { kind: "damage", title: "Damage type", plural: "Damage types", hint: "Fire, cut, blunt… for weapons and resistances." },
  { kind: "armor", title: "Armor type", plural: "Armor types", hint: "Armor value and what it costs to wear." },
  { kind: "item", title: "Item", plural: "Items", hint: "Things characters can carry; can give bonuses while held." },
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
};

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
export const KIND_FIELDS: Record<RuleKind, { key: string; label: string; type: "text" | "number" | "ref"; refKind?: RuleKind }[]> = {
  skill: [{ key: "dice", label: "Roll on use", type: "text" }],
  ability: [{ key: "cost", label: "Cost", type: "text" }, { key: "uses", label: "Uses", type: "text" }],
  weapon: [
    { key: "damage", label: "Damage", type: "text" },
    { key: "damage_type", label: "Damage type", type: "ref", refKind: "damage" },
    { key: "skill", label: "Skill used", type: "ref", refKind: "skill" },
    { key: "range", label: "Range", type: "text" },
    { key: "weight", label: "Weight", type: "number" },
  ],
  damage: [{ key: "color", label: "Colour", type: "text" }],
  armor: [
    { key: "armor", label: "Armor value", type: "number" },
    { key: "penalty", label: "Penalty", type: "text" },
    { key: "weight", label: "Weight", type: "number" },
  ],
  item: [
    { key: "weight", label: "Weight", type: "number" },
    { key: "price", label: "Price", type: "text" },
    { key: "rarity", label: "Rarity", type: "text" },
  ],
};

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

const str = (v: unknown, max: number) => String(v ?? "").slice(0, max);
const cleanId = (v: unknown) => str(v, 20).replace(/[^a-z0-9_-]/gi, "") || newId();

function cleanEffect(v: unknown): RuleEffect | null {
  const e = (v ?? {}) as Partial<RuleEffect>;
  const target = str(e.target, 80).trim();
  if (!target) return null;
  const op = (["+", "-", "*", "="] as const).includes(e.op as never) ? (e.op as RuleEffect["op"]) : "+";
  const out: RuleEffect = { id: cleanId(e.id), target, op, formula: str(e.formula, 500).trim() || "0" };
  const label = str(e.label, 80).trim();
  if (label) out.label = label;
  return out;
}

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
    }))
    .filter((m) => m.title || m.text || m.unlock || m.effect)
    .sort((a, b) => a.at - b.at);
  const tags = [...new Set((Array.isArray(v.tags) ? v.tags : String(v.tags ?? "").split(","))
    .map((t) => str(t, 40).trim())
    .filter(Boolean))].slice(0, 20);
  return {
    kind,
    name,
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
