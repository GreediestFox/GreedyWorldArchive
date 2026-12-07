// The values a character sheet already has, under the names formulas use.
// English names first; German ones work as well (case doesn't matter).
import type { Ability, Character } from "@/lib/types";
import type { SheetLayout } from "@/modules/characters/templates";
import { proficiencyBonus } from "@/modules/characters/dnd";

const ABILITIES: { key: Ability; en: string; de: string }[] = [
  { key: "str", en: "Strength", de: "Stärke" },
  { key: "dex", en: "Dexterity", de: "Geschicklichkeit" },
  { key: "con", en: "Constitution", de: "Konstitution" },
  { key: "int", en: "Intelligence", de: "Intelligenz" },
  { key: "wis", en: "Wisdom", de: "Weisheit" },
  { key: "cha", en: "Charisma", de: "Charisma" },
];

type Getter = (c: Character) => number;

/** [names…, getter]. The first name is the one the picker shows. */
const SHEET_VALUES: [string[], Getter][] = [
  [["HP", "Hit points", "TP", "Trefferpunkte"], (c) => c.hp_current],
  [["Max HP", "Max TP"], (c) => c.hp_max],
  [["Temp HP", "Temp TP"], (c) => c.hp_temp],
  [["Armor", "AC", "RK", "Rüstung", "Rüstungsklasse"], (c) => c.armor_class],
  [["Level", "Stufe"], (c) => c.level],
  [["XP", "EP", "Experience"], (c) => c.experience],
  [["Speed", "Bewegungsrate"], (c) => c.speed],
  [["Proficiency", "Übungsbonus"], (c) => proficiencyBonus(c.level)],
  ...ABILITIES.flatMap((a): [string[], Getter][] => [
    [[a.en, a.de, a.key.toUpperCase()], (c) => c.abilities?.[a.key] ?? 10],
    [[`${a.en} Mod`, `${a.de} Mod`, `${a.key.toUpperCase()} Mod`], (c) => Math.floor(((c.abilities?.[a.key] ?? 10) - 10) / 2)],
  ]),
];

/** "[Value]" / "#Wert" in a modifier formula stand for the value itself. */
const VALUE_REF = /\[\s*(?:value|wert)\s*\]|#(?:value|wert)\b/giu;

/** The modifier formula of one value, e.g. rounddown(([Agilität] - 10) / 2). */
export function modFormula(mod: string, label: string): string {
  return mod.replace(VALUE_REF, `[${label}]`);
}

/** The GM's own number values of a layout, with their modifier names. */
function ownNames(layout?: SheetLayout | null): string[] {
  const names: string[] = [];
  for (const b of layout?.blocks ?? [])
    for (const f of b.fields ?? []) {
      if (f.type !== "number" || !f.label) continue;
      names.push(f.label);
      if (b.mod) names.push(`${f.label} Mod`);
    }
  return names;
}

/** Names shown in the # picker for the sheet's own values. */
export function sheetValueNames(layout?: SheetLayout | null): string[] {
  return [...SHEET_VALUES.map(([n]) => n[0]!), ...ownNames(layout)];
}

/** Every alias, for the checker. */
export function sheetValueAliases(layout?: SheetLayout | null): string[] {
  return [...SHEET_VALUES.flatMap(([n]) => n), ...ownNames(layout)];
}

const num = (v: unknown) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

/** A character's own values by every name, for computeSheet(). */
export function characterBase(c: Character, layout?: SheetLayout | null): Record<string, number | string> {
  const out: Record<string, number | string> = {};
  for (const [names, get] of SHEET_VALUES) {
    const v = get(c);
    for (const n of names) out[n] = Number.isFinite(v) ? v : 0;
  }
  for (const b of layout?.blocks ?? [])
    for (const f of b.fields ?? []) {
      if (f.type !== "number" || !f.label) continue;
      const typed = c.sheet_data?.[f.id];
      let v: number | string = f.formula ? f.formula : typed === undefined || typed === "" ? f.base ?? 0 : num(typed);
      // The bonus / malus the player picked for this row.
      const pick = c.sheet_data?.[`${f.id}.bonus`];
      const bonus = pick ? b.bonuses?.find((x) => x.id === pick) : undefined;
      if (bonus) {
        if (typeof v === "number") v = bonus.op === "+" ? v + bonus.value : bonus.op === "-" ? v - bonus.value : v * bonus.value;
        else v = `(${v}) ${bonus.op} ${bonus.value}`;
      }
      out[f.label] = v;
      if (b.mod) out[`${f.label} Mod`] = modFormula(b.mod, f.label);
    }
  return out;
}
