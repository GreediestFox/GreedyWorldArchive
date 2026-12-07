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

/** Names shown in the # picker for the sheet's own values. */
export function sheetValueNames(layout?: SheetLayout | null): string[] {
  const names = SHEET_VALUES.map(([n]) => n[0]!);
  for (const b of layout?.blocks ?? []) for (const f of b.fields ?? []) if (f.type === "number" && f.label) names.push(f.label);
  return names;
}

/** Every alias, for the checker. */
export function sheetValueAliases(layout?: SheetLayout | null): string[] {
  const names = SHEET_VALUES.flatMap(([n]) => n);
  for (const b of layout?.blocks ?? []) for (const f of b.fields ?? []) if (f.type === "number" && f.label) names.push(f.label);
  return names;
}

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
      if (f.formula) {
        out[f.label] = f.formula;
        continue;
      }
      const v = Number(c.sheet_data?.[f.id] ?? 0);
      out[f.label] = Number.isFinite(v) ? v : 0;
    }
  return out;
}
