// Status effects (Zustände): Geblendet from a flashbang, Blutung, Vergiftet…
// A status is a rules entry of kind "status" (migration 0019). It lasts a
// number of rounds (0 = until the GM removes it), can do damage every round
// (to HP or one of the EP01 tracks), take away action and movement points,
// and change values through its bonuses and penalties, like a perk.
//
// Weapons, ammunition and items say which statuses they cause
// (rule_entries.applies), optionally with a save. A character's active
// statuses are lines in characters.rule_owned (one per status, with the
// rounds left), so the sheet engine counts their bonuses everywhere.
// "Next round" in a battle counts them down. Pure; runs everywhere.

import { refKey } from "@/lib/formula";
import type { Owned } from "./gear";
import type { RuleEntry } from "./types";

/** Where a status's damage per round goes: HP or one of the EP01 tracks. */
export type StatusHits = "hp" | "blood" | "mind" | "rad" | "chem" | "fatigue";
export const STATUS_HITS: StatusHits[] = ["hp", "blood", "mind", "rad", "chem", "fatigue"];

/** Bleeding: the status the injuries' bleeding goes into. First name found wins. */
export const BLEED_NAMES = ["Blutung", "Bleeding"] as const;

/** "Geblendet, 2 rounds, Reflex save DC 15": one status a weapon, ammunition or item causes. */
export type StatusApply = {
  id: string;
  /** The status entry's id. */
  status: string;
  /** Rounds; null = the status's own. */
  rounds: number | null;
  /** Damage per round; null = the status's own. */
  amount: number | null;
  /** The value the save uses (Reflex, Konstitution…); "" = no save. */
  save: string;
  /** The save succeeds on d20 + ROUNDDOWN((value − 10) / 2) ≥ dc. */
  dc: number;
};

/** Kinds that can cause statuses. */
export const APPLY_KINDS = new Set(["weapon", "ammo", "item"]);

const num = (v: unknown) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

export function cleanApplies(v: unknown): StatusApply[] {
  return (Array.isArray(v) ? v.slice(0, 12) : [])
    .map((a: Partial<StatusApply>) => {
      const rounds = num(a?.rounds);
      const amount = num(a?.amount);
      const dc = num(a?.dc);
      return {
        id: String(a?.id ?? "").replace(/[^a-z0-9_-]/gi, "").slice(0, 20) || Math.random().toString(36).slice(2, 10),
        status: String(a?.status ?? "").slice(0, 40),
        rounds: a?.rounds === null || a?.rounds === undefined || String(a.rounds) === "" || rounds === null ? null : Math.max(0, Math.min(999, Math.round(rounds))),
        amount: a?.amount === null || a?.amount === undefined || String(a.amount) === "" || amount === null ? null : Math.max(0, Math.min(999, amount)),
        save: String(a?.save ?? "").replace(/[[\]#"]/g, "").trim().slice(0, 80),
        dc: dc === null ? 15 : Math.max(0, Math.min(99, Math.round(dc))),
      };
    })
    .filter((a) => /^[0-9a-f-]{36}$/i.test(a.status));
}

/** What an entry causes (none for kinds that can't). */
export const appliesOf = (e: { kind: string; applies?: unknown }): StatusApply[] =>
  APPLY_KINDS.has(e.kind) ? cleanApplies(e.applies) : [];

export type StatusInfo = {
  /** Default rounds; 0 = until removed. */
  rounds: number;
  /** Damage per round as typed: a number or dice ("1d4"); "" = none. */
  damage: string;
  hits: StatusHits;
  /** Action / movement points lost every round. */
  ap: number;
  move: number;
  /** Caused again: "add" = damage adds up (bleeding, poison), else the longer duration and higher damage win. */
  stack: "add" | "refresh";
  icon: string;
};

export function statusInfo(e: Pick<RuleEntry, "data">): StatusInfo {
  const d = e.data ?? {};
  const hits = String(d.hits ?? "");
  return {
    rounds: Math.max(0, Math.round(num(d.rounds) ?? 0)),
    damage: String(d.damage ?? "").trim(),
    hits: (STATUS_HITS as string[]).includes(hits) ? (hits as StatusHits) : "hp",
    ap: Math.max(0, Math.round(num(d.ap) ?? 0)),
    move: Math.max(0, Math.round(num(d.move) ?? 0)),
    stack: d.stack === "add" ? "add" : "refresh",
    icon: String(d.icon ?? "").trim().slice(0, 4),
  };
}

/** A plain number of damage (dice count as their average for stacking). */
function flatDamage(src: string): number {
  const n = num(src);
  if (n !== null) return Math.max(0, n);
  const m = src.toLowerCase().match(/^(\d{1,2})\s*[dw]\s*(\d{1,3})\s*(?:([+-])\s*(\d{1,3}))?$/);
  if (!m) return 0;
  return Math.max(0, (Number(m[1]) * (Number(m[2]) + 1)) / 2 + (m[3] ? (m[3] === "-" ? -1 : 1) * Number(m[4]) : 0));
}

type E = Pick<RuleEntry, "id" | "kind" | "name" | "data">;

/** Whether an owned line is a status. */
export const isStatusLine = (o: Owned, byId: Map<string, Pick<RuleEntry, "kind">>) => byId.get(o.entryId)?.kind === "status";

/** The status entry that bleeding goes into, if the campaign has one. */
export function bleedingStatus<T extends Pick<RuleEntry, "kind" | "name" | "ref">>(entries: T[]): T | null {
  for (const n of BLEED_NAMES) {
    const hit = entries.find((e) => e.kind === "status" && (refKey(e.name) === refKey(n) || refKey(e.ref || "") === refKey(n)));
    if (hit) return hit;
  }
  return null;
}

/**
 * Puts a status on a character (a new owned line, or the one they have made
 * longer / stronger). rounds / amount: null = the status's own.
 */
export function addStatus(owned: Owned[], e: E, o: { rounds?: number | null; amount?: number | null; from?: string } = {}): Owned[] {
  const info = statusInfo(e);
  const rounds = o.rounds ?? info.rounds;
  const amount = o.amount ?? null;
  const i = owned.findIndex((x) => x.entryId === e.id);
  const from = (o.from ?? "").trim().slice(0, 80);
  if (i < 0) {
    const line: Owned = { entryId: e.id };
    if (rounds > 0) line.rounds = rounds;
    if (amount !== null) line.amount = amount;
    if (from) line.from = from;
    return [...owned, line];
  }
  const old = owned[i]!;
  const next: Owned = { ...old };
  // 0 / missing = until removed: that always wins.
  if (!old.rounds || rounds <= 0) delete next.rounds;
  else next.rounds = Math.max(old.rounds, rounds);
  const before = old.amount ?? flatDamage(info.damage);
  const now = amount ?? flatDamage(info.damage);
  const merged = info.stack === "add" ? before + now : Math.max(before, now);
  if (old.amount !== undefined || amount !== null || info.stack === "add") next.amount = Math.round(merged * 100) / 100;
  if (from) next.from = from;
  return owned.map((x, j) => (j === i ? next : x));
}

/** Takes a status away (or lowers it, e.g. a treated wound bleeds less). */
export const removeStatus = (owned: Owned[], entryId: string) => owned.filter((o) => o.entryId !== entryId);

export type ActiveStatus = { entry: RuleEntry; line: Owned; info: StatusInfo; /** Damage per round as shown ("2", "1d4"). */ damage: string };

/** The statuses a character has right now. */
export function activeStatuses(owned: Owned[], byId: Map<string, RuleEntry>): ActiveStatus[] {
  const out: ActiveStatus[] = [];
  for (const o of owned) {
    const e = byId.get(o.entryId);
    if (!e || e.kind !== "status") continue;
    const info = statusInfo(e);
    out.push({ entry: e, line: o, info, damage: o.amount !== undefined ? String(o.amount) : info.damage });
  }
  return out;
}

/** Action and movement points the active statuses take away (each status once; different ones add up). */
export function statusLoss(owned: Owned[], byId: Map<string, RuleEntry>): { ap: number; move: number } {
  let ap = 0;
  let move = 0;
  for (const s of activeStatuses(owned, byId)) { ap += s.info.ap; move += s.info.move; }
  return { ap, move };
}

export type Tick = { name: string; hits: StatusHits; damage: number; ended: boolean };

/**
 * One round passes: every status does its damage (dice rolled with roll),
 * then counts down; one that reaches 0 ends. Statuses without rounds stay.
 */
export function tickStatuses(owned: Owned[], byId: Map<string, RuleEntry>, roll: (src: string) => number): { owned: Owned[]; ticks: Tick[]; damage: Record<StatusHits, number> } {
  const damage: Record<StatusHits, number> = { hp: 0, blood: 0, mind: 0, rad: 0, chem: 0, fatigue: 0 };
  const ticks: Tick[] = [];
  const next: Owned[] = [];
  for (const o of owned) {
    const e = byId.get(o.entryId);
    if (!e || e.kind !== "status") { next.push(o); continue; }
    const info = statusInfo(e);
    const dmg = Math.max(0, Math.round(o.amount !== undefined ? o.amount : info.damage ? roll(info.damage) : 0));
    damage[info.hits] += dmg;
    const ended = o.rounds !== undefined && o.rounds <= 1;
    ticks.push({ name: e.name, hits: info.hits, damage: dmg, ended });
    if (ended) continue;
    next.push(o.rounds !== undefined ? { ...o, rounds: o.rounds - 1 } : o);
  }
  return { owned: next, ticks, damage };
}

/** The save's modifier: ROUNDDOWN((value − 10) / 2), as for the Reflex save. */
export const saveMod = (value: number) => Math.floor((value - 10) / 2);
export const saveMade = (roll: number, value: number, dc: number) => roll + saveMod(value) >= dc;

/** Shapes the status fields of an owned line (rounds left, damage per round, where it came from). */
export function cleanStatusLine(o: Partial<Owned>): Partial<Owned> {
  const out: Partial<Owned> = {};
  const r = num(o?.rounds);
  if (r !== null && r > 0) out.rounds = Math.min(999, Math.round(r));
  const a = num(o?.amount);
  if (o?.amount !== undefined && a !== null) out.amount = Math.max(0, Math.min(999, Math.round(a * 100) / 100));
  const from = String(o?.from ?? "").trim().slice(0, 80);
  if (from) out.from = from;
  return out;
}
