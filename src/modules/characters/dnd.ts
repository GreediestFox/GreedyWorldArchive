// 5e-style rules data used by the character sheet. Only facts from the SRD
// (class names, hit dice, saving throws, skills, conditions).
import type { Ability, Character } from "@/lib/types";
import { abilityMod } from "@/lib/types";

export const ABILITY_NAMES: Record<Ability, string> = {
  str: "Strength",
  dex: "Dexterity",
  con: "Constitution",
  int: "Intelligence",
  wis: "Wisdom",
  cha: "Charisma",
};

export const SKILLS: { key: string; name: string; ability: Ability }[] = [
  { key: "acrobatics", name: "Acrobatics", ability: "dex" },
  { key: "animal_handling", name: "Animal Handling", ability: "wis" },
  { key: "arcana", name: "Arcana", ability: "int" },
  { key: "athletics", name: "Athletics", ability: "str" },
  { key: "deception", name: "Deception", ability: "cha" },
  { key: "history", name: "History", ability: "int" },
  { key: "insight", name: "Insight", ability: "wis" },
  { key: "intimidation", name: "Intimidation", ability: "cha" },
  { key: "investigation", name: "Investigation", ability: "int" },
  { key: "medicine", name: "Medicine", ability: "wis" },
  { key: "nature", name: "Nature", ability: "int" },
  { key: "perception", name: "Perception", ability: "wis" },
  { key: "performance", name: "Performance", ability: "cha" },
  { key: "persuasion", name: "Persuasion", ability: "cha" },
  { key: "religion", name: "Religion", ability: "int" },
  { key: "sleight_of_hand", name: "Sleight of Hand", ability: "dex" },
  { key: "stealth", name: "Stealth", ability: "dex" },
  { key: "survival", name: "Survival", ability: "wis" },
];

export const SKILL_KEYS = new Set(SKILLS.map((s) => s.key));

export type ClassPreset = {
  name: string;
  hitDie: 6 | 8 | 10 | 12;
  saves: [Ability, Ability];
  spellcasting: "int" | "wis" | "cha" | null;
};

export const CLASSES: ClassPreset[] = [
  { name: "Barbarian", hitDie: 12, saves: ["str", "con"], spellcasting: null },
  { name: "Bard", hitDie: 8, saves: ["dex", "cha"], spellcasting: "cha" },
  { name: "Cleric", hitDie: 8, saves: ["wis", "cha"], spellcasting: "wis" },
  { name: "Druid", hitDie: 8, saves: ["int", "wis"], spellcasting: "wis" },
  { name: "Fighter", hitDie: 10, saves: ["str", "con"], spellcasting: null },
  { name: "Monk", hitDie: 8, saves: ["str", "dex"], spellcasting: null },
  { name: "Paladin", hitDie: 10, saves: ["wis", "cha"], spellcasting: "cha" },
  { name: "Ranger", hitDie: 10, saves: ["str", "dex"], spellcasting: "wis" },
  { name: "Rogue", hitDie: 8, saves: ["dex", "int"], spellcasting: null },
  { name: "Sorcerer", hitDie: 6, saves: ["con", "cha"], spellcasting: "cha" },
  { name: "Warlock", hitDie: 8, saves: ["wis", "cha"], spellcasting: "cha" },
  { name: "Wizard", hitDie: 6, saves: ["int", "wis"], spellcasting: "int" },
];

export function classPreset(name: string): ClassPreset | undefined {
  const n = name.trim().toLowerCase();
  return CLASSES.find((c) => c.name.toLowerCase() === n);
}

export const CONDITIONS = [
  "Blinded", "Charmed", "Deafened", "Exhaustion", "Frightened", "Grappled",
  "Incapacitated", "Invisible", "Paralyzed", "Petrified", "Poisoned",
  "Prone", "Restrained", "Stunned", "Unconscious", "Concentrating",
];

export const ALIGNMENTS = [
  "Lawful Good", "Neutral Good", "Chaotic Good",
  "Lawful Neutral", "True Neutral", "Chaotic Neutral",
  "Lawful Evil", "Neutral Evil", "Chaotic Evil", "Unaligned",
];

export const SPELL_LEVELS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

export function proficiencyBonus(level: number): number {
  return 2 + Math.floor((Math.max(1, Math.min(20, level)) - 1) / 4);
}

export function saveBonus(c: Character, a: Ability): number {
  const prof = c.save_proficiencies?.includes(a) ? proficiencyBonus(c.level) : 0;
  return abilityMod(c.abilities?.[a] ?? 10) + prof;
}

export function skillBonus(c: Character, key: string, ability: Ability): number {
  const rank = c.skills?.[key] ?? 0;
  return abilityMod(c.abilities?.[ability] ?? 10) + rank * proficiencyBonus(c.level);
}

export function initiative(c: Character): number {
  return c.initiative_bonus ?? abilityMod(c.abilities?.dex ?? 10);
}

export function passivePerception(c: Character): number {
  return 10 + skillBonus(c, "perception", "wis");
}

export function spellSaveDc(c: Character): number | null {
  if (!c.spellcasting_ability) return null;
  return 8 + proficiencyBonus(c.level) + abilityMod(c.abilities?.[c.spellcasting_ability] ?? 10);
}

export function spellAttack(c: Character): number | null {
  if (!c.spellcasting_ability) return null;
  return proficiencyBonus(c.level) + abilityMod(c.abilities?.[c.spellcasting_ability] ?? 10);
}

export function carriedWeight(c: Character): number {
  return (c.inventory ?? []).reduce((sum, i) => sum + (Number(i.weight) || 0) * (Number(i.qty) || 0), 0);
}

/** Damage eats temporary HP first, then HP (never below 0). Healing caps at max. */
export function applyHp(c: Pick<Character, "hp_current" | "hp_max" | "hp_temp">, delta: number) {
  let { hp_current, hp_temp } = c;
  if (delta < 0) {
    let dmg = -delta;
    const fromTemp = Math.min(hp_temp, dmg);
    hp_temp -= fromTemp;
    dmg -= fromTemp;
    hp_current = Math.max(0, hp_current - dmg);
  } else {
    hp_current = Math.min(c.hp_max, hp_current + delta);
  }
  return { hp_current, hp_temp };
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
