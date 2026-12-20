// Cover, flanking, aimed shots, point blank and the hit zones' extra effects
// (Michael, 2026-12-18). Pure; used by the hit calculator and the tests.

import type { DcsSettings, Zone } from "./dcs";

export type CoverKey = "none" | "low" | "full";
export const RANGE_COVER: { key: CoverKey; label: string }[] = [
  { key: "none", label: "No cover" },
  { key: "low", label: "Low cover" },
  { key: "full", label: "Full cover" },
];

export type TacticsIn = {
  cover: CoverKey;
  /** Flanked: the cover is not between attacker and target, so it gives nothing. */
  flanked: boolean;
  /** The attacker picked the body zone instead of rolling for it. */
  aimed: boolean;
};

/** Hit chance lost, in % points (taken off the tile % before dodge, like the weapon skill steps). */
export function hitPenalty(s: DcsSettings, x: TacticsIn): { cover: number; aim: number; total: number } {
  const cover = x.flanked ? 0 : x.cover === "low" ? s.coverLow : x.cover === "full" ? s.coverFull : 0;
  const aim = x.aimed ? s.aim : 0;
  return { cover, aim, total: cover + aim };
}

export type ZoneEffect = "head" | "arm" | "leg" | null;
export function zoneEffect(z: Zone | null): ZoneEffect {
  if (z === "head") return "head";
  if (z === "left_arm" || z === "right_arm") return "arm";
  if (z === "left_leg" || z === "right_leg") return "leg";
  return null;
}

/** Distance in tiles (0 = the tile next to the attacker = tile 1) still counts as point blank. */
export const isPointBlank = (s: DcsSettings, gun: boolean, distance: number | null) =>
  gun && s.pointBlank > 0 && distance !== null && Number.isFinite(distance) && Math.floor(distance) + 1 <= s.pointBlank;

/**
 * Damage multipliers for this hit. The raising ones (point blank, head,
 * Automatic) don't stack: only the highest counts. Burst multiplies on top
 * (Michael: "only for automatic"), and so does an arm hit's lowering one.
 */
export function damageFactors(s: DcsSettings, zone: Zone | null, pointBlank: boolean, mode: "single" | "burst" | "auto" | "suppress" = "single"): { title: string; factor: number }[] {
  const ups: { title: string; factor: number }[] = [];
  if (pointBlank && s.pointBlankMult !== 1) ups.push({ title: "Point blank", factor: s.pointBlankMult });
  const z = zoneEffect(zone);
  if (z === "head" && s.headMult !== 1) ups.push({ title: "Head hit", factor: s.headMult });
  if (mode === "auto" && s.autoMult !== 1) ups.push({ title: "Automatic", factor: s.autoMult });
  const out: { title: string; factor: number }[] = [];
  const best = ups.sort((a, b) => b.factor - a.factor)[0];
  if (best) out.push(best);
  if (mode === "burst" && s.burstMult !== 1) out.push({ title: "Burst", factor: s.burstMult });
  if (z === "arm" && s.armMult !== 1) out.push({ title: "Arm hit", factor: s.armMult });
  return out;
}

/** The save uses only the modifier: ROUNDDOWN((Reflex − 10) / 2) (Michael). */
export const reflexMod = (reflex: number) => Math.floor((reflex - 10) / 2);
/** Arm hit: the target keeps the weapon on d20 + Reflex modifier ≥ DC. */
export const reflexSave = (roll: number, reflex: number, dc: number) => roll + reflexMod(reflex) >= dc;

/** Sheet values the target's Reflex save uses, first found wins ("Fingerfertigkeit" until Michael renames it). */
export const REFLEX_NAMES = ["Reflex", "Reflexe", "Fingerfertigkeit", "Sleight of Hand"] as const;
