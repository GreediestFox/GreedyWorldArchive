// A weapon's Fertigkeit ("Skill used"): the attack bonus it gives and the
// minimum value needed to wield it. Pure, used on Skills & items, in the
// player save check and in the hit calculator.

import type { RuleEntry } from "./types";

/** Sheet values that hold the general attack bonus (DCS "Accuracy"). */
export const ACCURACY_NAMES = ["Treffsicherheit", "Accuracy"] as const;

type WeaponLike = Pick<RuleEntry, "data">;
type Get = (name: string) => number | undefined;

export const weaponSkill = (e: WeaponLike) => String(e.data?.skill ?? "").trim();
export function weaponSkillMin(e: WeaponLike): number {
  const n = Number(String(e.data?.skill_min ?? "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export type Handling = {
  /** The weapon's Fertigkeit ("" = none set). */
  skill: string;
  skillValue: number;
  /** [Treffsicherheit] on the sheet (0 when it has none). */
  accuracy: number;
  /** accuracy + skillValue: the Accuracy for the attack roll. */
  bonus: number;
  /** Minimum skill to wield it (0 = none). */
  min: number;
  ok: boolean;
};

export function weaponHandling(e: WeaponLike, get: Get): Handling {
  const skill = weaponSkill(e);
  const skillValue = skill ? get(skill) ?? 0 : 0;
  let accuracy = 0;
  for (const n of ACCURACY_NAMES) {
    const v = get(n);
    if (v !== undefined) { accuracy = v; break; }
  }
  const min = weaponSkillMin(e);
  return { skill, skillValue, accuracy, bonus: accuracy + skillValue, min, ok: !min || skillValue >= min };
}
