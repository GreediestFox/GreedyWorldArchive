// Combat rounds (Michael, 2026-12-18): every round a character has 2 action
// points and 1 movement point. A shot, a reload (Nachladen) and cycling a
// bolt-action gun (Repetieren) cost an action. The GM runs it from the hit
// calculator for now; the battlemap with its pop-ups comes later. Pure.

import type { DcsSettings } from "./dcs";

/** The campaign's battle, kept in dcs_settings.settings.battle. */
export type Battle = { active: boolean; round: number; /** Which battle (a new one starts everyone fresh). */ id: string };
export const NO_BATTLE: Battle = { active: false, round: 0, id: "" };

/** A character's turn, kept in character_dcs.tracks.combat. */
export type Combat = {
  /** The battle and round these points belong to; another one = full points again. */
  battle: string;
  round: number;
  ap: number;
  move: number;
  /** Bolt-action guns (piece uids) that fired and need cycling before the next shot. */
  cycle: string[];
};
export const NO_COMBAT: Combat = { battle: "", round: 0, ap: 0, move: 0, cycle: [] };

export function cleanBattle(v: unknown): Battle {
  const b = (v ?? {}) as Partial<Battle>;
  const round = Math.max(0, Math.min(9999, Math.floor(Number(b.round) || 0)));
  return { active: b.active === true, round, id: String(b.id ?? "").replace(/[^a-z0-9_-]/gi, "").slice(0, 40) };
}

export function cleanCombat(v: unknown): Combat {
  const c = (v ?? {}) as Partial<Combat>;
  const n = (x: unknown, hi: number) => Math.max(0, Math.min(hi, Math.floor(Number(x) || 0)));
  return {
    battle: String(c.battle ?? "").replace(/[^a-z0-9_-]/gi, "").slice(0, 40),
    round: n(c.round, 9999),
    ap: n(c.ap, 20),
    move: n(c.move, 20),
    cycle: (Array.isArray(c.cycle) ? c.cycle : []).map((x) => String(x).replace(/[^a-z0-9_-]/gi, "").slice(0, 20)).filter(Boolean).slice(0, 20),
  };
}

/** The points a character has right now in this battle (a new round fills them up). */
export function turnOf(c: Combat | null | undefined, battle: Battle, s: Pick<DcsSettings, "ap" | "move">): Combat {
  const x = c ?? NO_COMBAT;
  if (!battle.active) return { ...NO_COMBAT, cycle: [] };
  if (x.battle !== battle.id) return { battle: battle.id, round: battle.round, ap: s.ap, move: s.move, cycle: [] };
  if (x.round !== battle.round) return { ...x, round: battle.round, ap: s.ap, move: s.move };
  return x;
}

export type GunState = {
  /** Rounds in the magazine and its size (0 = not set). */
  n: number;
  cap: number;
  bolt: boolean;
  /** Needs cycling (bolt action fired). */
  cycle: boolean;
};

export type FireBlock = "no-ap" | "cycle" | "reload" | "full" | null;

/**
 * What stops this attack in a battle, if anything: no action left, a bolt gun
 * to cycle, a magazine too empty for the rounds (Burst 5), or Automatic
 * without a full magazine. Outside a battle only the magazine counts.
 */
export function fireBlock(o: { battle: boolean; ap: number; gun: GunState; rounds: number; needsFull: boolean }): FireBlock {
  if (o.battle && o.ap <= 0) return "no-ap";
  if (o.battle && o.gun.bolt && o.gun.cycle) return "cycle";
  if (o.needsFull && o.gun.cap > 0 && o.gun.n < o.gun.cap) return o.gun.n > 0 ? "full" : "reload";
  if (o.gun.n < Math.max(1, o.rounds)) return "reload";
  return null;
}
