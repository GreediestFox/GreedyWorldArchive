// Shapes untrusted input (form data, play-time patches) into valid
// character columns. Row Level Security decides who may write; this only
// keeps the values sane so the database checks don't reject them.
import { CONDITIONS, SKILL_KEYS, SPELL_LEVELS } from "./dnd";
import { ABILITIES, type Ability, type Attack, type Character, type Currency, type InventoryItem, type SpellSlots } from "@/lib/types";

export function clampInt(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === "number" ? Math.trunc(v) : Number.parseInt(String(v ?? ""), 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clampNum(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === "number" ? v : Number.parseFloat(String(v ?? ""));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function text(v: unknown, max: number): string {
  return String(v ?? "").slice(0, max);
}

function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function cleanInventory(v: unknown): InventoryItem[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 200).map((raw) => {
    const i = (raw ?? {}) as Partial<InventoryItem>;
    return {
      id: text(i.id, 20) || newId(),
      name: text(i.name, 120).trim(),
      qty: clampInt(i.qty, 1, 0, 99999),
      weight: clampNum(i.weight, 0, 0, 9999),
      equipped: Boolean(i.equipped),
      notes: text(i.notes, 500),
    };
  }).filter((i) => i.name);
}

export function cleanAttacks(v: unknown): Attack[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 30).map((raw) => {
    const a = (raw ?? {}) as Partial<Attack>;
    return {
      id: text(a.id, 20) || newId(),
      name: text(a.name, 80).trim(),
      bonus: text(a.bonus, 10).trim(),
      damage: text(a.damage, 80).trim(),
    };
  }).filter((a) => a.name);
}

export function cleanCurrency(v: unknown): Currency {
  const c = (v ?? {}) as Partial<Currency>;
  return {
    cp: clampInt(c.cp, 0, 0, 9999999),
    sp: clampInt(c.sp, 0, 0, 9999999),
    ep: clampInt(c.ep, 0, 0, 9999999),
    gp: clampInt(c.gp, 0, 0, 9999999),
    pp: clampInt(c.pp, 0, 0, 9999999),
  };
}

export function cleanSpellSlots(v: unknown): SpellSlots {
  const out: SpellSlots = {};
  const src = (v ?? {}) as Record<string, { max?: unknown; used?: unknown }>;
  for (const lvl of SPELL_LEVELS) {
    const max = clampInt(src[lvl]?.max, 0, 0, 9);
    if (max > 0) out[lvl] = { max, used: clampInt(src[lvl]?.used, 0, 0, max) };
  }
  return out;
}

export function cleanConditions(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.map(String).filter((c) => CONDITIONS.includes(c)))].slice(0, 20);
}

export function cleanDeathSaves(v: unknown) {
  const d = (v ?? {}) as { successes?: unknown; failures?: unknown };
  return { successes: clampInt(d.successes, 0, 0, 3), failures: clampInt(d.failures, 0, 0, 3) };
}

/** Fields a player changes during play, sent one change at a time. */
export const PLAY_FIELDS = [
  "hp_current", "hp_temp", "hit_dice_used", "death_saves", "conditions",
  "inspiration", "inventory", "currency", "spell_slots", "experience", "notes",
] as const;
export type PlayPatch = Partial<Pick<Character, (typeof PLAY_FIELDS)[number]>>;

export function cleanPlayPatch(patch: Record<string, unknown>, current: Pick<Character, "hp_max" | "level">): PlayPatch {
  const out: Record<string, unknown> = {};
  for (const key of PLAY_FIELDS) {
    if (!(key in patch)) continue;
    const v = patch[key];
    switch (key) {
      case "hp_current": out[key] = clampInt(v, 0, 0, current.hp_max); break;
      case "hp_temp": out[key] = clampInt(v, 0, 0, 9999); break;
      case "hit_dice_used": out[key] = clampInt(v, 0, 0, current.level); break;
      case "death_saves": out[key] = cleanDeathSaves(v); break;
      case "conditions": out[key] = cleanConditions(v); break;
      case "inspiration": out[key] = Boolean(v); break;
      case "inventory": out[key] = cleanInventory(v); break;
      case "currency": out[key] = cleanCurrency(v); break;
      case "spell_slots": out[key] = cleanSpellSlots(v); break;
      case "experience": out[key] = clampInt(v, 0, 0, 9999999); break;
      case "notes": out[key] = text(v, 50000); break;
    }
  }
  return out as PlayPatch;
}

function json(formData: FormData, key: string): unknown {
  try {
    return JSON.parse(String(formData.get(key) ?? "null"));
  } catch {
    return null;
  }
}

/** All fields of the full create/edit form. */
export function sheetFromForm(formData: FormData) {
  const s = (k: string, max = 100) => text(formData.get(k), max).trim();
  const i = (k: string, fb: number, min: number, max: number) => clampInt(formData.get(k), fb, min, max);

  const abilities = Object.fromEntries(
    ABILITIES.map((a) => [a, i(`ability_${a}`, 10, 1, 30)]),
  ) as Record<Ability, number>;

  const skills: Record<string, 1 | 2> = {};
  for (const key of SKILL_KEYS) {
    const rank = i(`skill_${key}`, 0, 0, 2);
    if (rank) skills[key] = rank as 1 | 2;
  }

  const level = i("level", 1, 1, 20);
  const hp_max = i("hp_max", 10, 1, 9999);
  const hitDie = i("hit_die", 8, 6, 12);
  const initRaw = String(formData.get("initiative_bonus") ?? "").trim();
  const casting = String(formData.get("spellcasting_ability") ?? "");
  const color = String(formData.get("token_color") ?? "");

  return {
    name: s("name"),
    ancestry: s("ancestry"),
    class_name: s("class_name"),
    subclass: s("subclass"),
    background: s("background"),
    alignment: s("alignment", 40),
    level,
    experience: i("experience", 0, 0, 9999999),
    hp_max,
    hp_current: i("hp_current", hp_max, 0, hp_max),
    hp_temp: i("hp_temp", 0, 0, 9999),
    hit_die: [6, 8, 10, 12].includes(hitDie) ? hitDie : 8,
    armor_class: i("armor_class", 10, 0, 99),
    speed: i("speed", 30, 0, 999),
    initiative_bonus: initRaw === "" ? null : clampInt(initRaw, 0, -20, 30),
    abilities,
    save_proficiencies: ABILITIES.filter((a) => formData.get(`save_${a}`) === "on"),
    skills,
    attacks: cleanAttacks(json(formData, "attacks")),
    proficiencies_text: text(formData.get("proficiencies_text"), 5000),
    features: text(formData.get("features"), 20000),
    spellcasting_ability: ["int", "wis", "cha"].includes(casting) ? (casting as "int" | "wis" | "cha") : null,
    spell_slots: cleanSpellSlots(
      Object.fromEntries(SPELL_LEVELS.map((l) => [l, { max: formData.get(`slots_${l}`), used: formData.get(`slots_used_${l}`) }])),
    ),
    spells: text(formData.get("spells"), 20000),
    notes: text(formData.get("notes"), 50000),
    token_color: /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#b3162a",
    token_label: s("token_label", 40),
    token_size: clampNum(formData.get("token_size"), 1, 0.25, 10),
  };
}
