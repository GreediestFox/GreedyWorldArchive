// A weapon's Fertigkeit ("Skill used"): the attack bonus it gives and the
// minimum value needed to wield it. Pure, used on Skills & items, in the
// player save check and in the hit calculator.

import { refKey } from "@/lib/formula";
import { evalFormula, parseFormula } from "@/lib/formula";
import { gunCondition } from "./ammo";
import type { GearBonus } from "./engine";
import { isWeaponLocal, pieceEffects, type Owned } from "./gear";
import type { RuleEntry } from "./types";

/** Sheet values that hold the general attack bonus (DCS "Accuracy"). */
export const ACCURACY_NAMES = ["Treffsicherheit", "Treffersicherheit", "Accuracy"] as const;
/** Names a tag bonus uses to add flat damage to one weapon's rolled damage. */
export const DAMAGE_NAMES = ["Schaden", "Damage"] as const;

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
  /** accuracy + skillValue (+ condition): the Accuracy for the attack roll. */
  bonus: number;
  /** Guns: what the condition of this piece adds or takes (already in bonus; 0 when the piece isn't given). */
  condition: number;
  /** Minimum skill to wield it (0 = none). */
  min: number;
  ok: boolean;
  /** Tag bonuses from perks that count for this weapon right now (it is equipped). */
  tagged: (GearBonus & { kind: "accuracy" | "skill" | "damage" })[];
  /** Flat damage added to the weapon's roll by tag bonuses. */
  damage: number;
};

const applyOp = (v: number, op: GearBonus["op"], amount: number) =>
  op === "=" ? amount : op === "+" ? v + amount : op === "-" ? v - amount : v * amount;
const ORDER: GearBonus["op"][] = ["=", "+", "-", "*"];
function applyAll(v: number, list: GearBonus[]) {
  for (const op of ORDER) for (const b of list) if (b.op === op) v = applyOp(v, op, b.amount);
  return v;
}

/**
 * bonuses  tag bonuses that reach this weapon (SheetResult.gearBonuses)
 * equipped whether they count right now; the minimum-skill check always
 *          counts them, since it asks about holding the weapon in the hands
 */
export function weaponHandling(e: WeaponLike, get: Get, bonuses: GearBonus[] = [], equipped = true): Handling {
  const skill = weaponSkill(e);
  const baseSkill = skill ? get(skill) ?? 0 : 0;
  let baseAcc = 0;
  for (const n of ACCURACY_NAMES) {
    const v = get(n);
    if (v !== undefined) { baseAcc = v; break; }
  }
  const is = (b: GearBonus, names: readonly string[]) => names.some((n) => refKey(n) === refKey(b.target));
  const acc = bonuses.filter((b) => is(b, ACCURACY_NAMES));
  const sk = skill ? bonuses.filter((b) => is(b, [skill])) : [];
  const dmg = bonuses.filter((b) => is(b, DAMAGE_NAMES));
  const skillWith = applyAll(baseSkill, sk);
  const skillValue = equipped ? skillWith : baseSkill;
  const accuracy = equipped ? applyAll(baseAcc, acc) : baseAcc;
  const min = weaponSkillMin(e);
  const tagged: Handling["tagged"] = equipped
    ? [...acc.map((b) => ({ ...b, kind: "accuracy" as const })), ...sk.map((b) => ({ ...b, kind: "skill" as const })), ...dmg.map((b) => ({ ...b, kind: "damage" as const }))]
    : [];
  return {
    skill, skillValue, accuracy, bonus: accuracy + skillValue, condition: 0, min, ok: !min || skillWith >= min,
    tagged, damage: equipped ? applyAll(0, dmg) : 0,
  };
}

type R = { get(n: string): { value: number } | undefined; gearBonuses(i: Pick<RuleEntry, "tags">): GearBonus[]; equipped(id: string): boolean; skillBonuses?(skill: string): GearBonus[] };

/**
 * Bonuses one piece of a weapon carries for itself: fitted mods (Scope +10
 * Treffsicherheit) and the GM's own effects on that piece, when they aim at
 * accuracy, damage or the weapon's skill.
 */
export function pieceBonuses(e: WeaponLike, piece: Owned | undefined, byId: Map<string, Pick<RuleEntry, "id" | "effects" | "name">>, get: Get): GearBonus[] {
  if (!piece) return [];
  const skill = weaponSkill(e);
  return pieceEffects(piece, byId)
    .filter((x) => isWeaponLocal(x.effect.target, skill))
    .map((x) => {
      let amount = 0;
      try { amount = evalFormula(parseFormula(x.effect.formula), { get }); } catch { amount = 0; }
      return { target: x.effect.target, op: x.effect.op, amount, label: x.effect.label || x.from, tag: "", from: x.from };
    });
}

/**
 * A weapon's handling for a character, with the tag bonuses of their perks
 * and (piece given) the bonuses of that piece's mods and its condition.
 */
export function handlingFor(e: Pick<RuleEntry, "id" | "kind" | "data" | "tags" | "dcs">, r: R, owned = true, piece?: { o: Owned; byId: Map<string, Pick<RuleEntry, "id" | "effects" | "name">> }): Handling {
  const get = (n: string) => r.get(n)?.value;
  const own = piece ? pieceBonuses(e, piece.o, piece.byId, get) : [];
  const steps = r.skillBonuses?.(weaponSkill(e)) ?? [];
  const h = weaponHandling(e, get, [...r.gearBonuses(e), ...steps, ...own], owned ? (piece ? !!piece.o.slot || r.equipped(e.id) : r.equipped(e.id)) : true);
  const condition = piece ? gunCondition(piece.o, e)?.accuracy ?? 0 : 0;
  return { ...h, condition, bonus: h.bonus + condition };
}
