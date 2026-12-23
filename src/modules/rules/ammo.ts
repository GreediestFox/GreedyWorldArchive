// EP01 ballistics on the gear side: which guns take which ammunition, and
// loading, unloading and spending rounds. A gun with a calibre has no damage
// of its own; the ammunition loaded into it decides the damage (EP01
// "Ballistic Weapon & Ammunition System"). Pure; used by the inventory, the
// save check and the hit calculator.

import { refKey } from "@/lib/formula";
import { conditionOf, type Condition } from "./condition";
import { durabilityOf, newUid, type Magazine, type Owned } from "./gear";
import type { RuleEntry } from "./types";

type E = Pick<RuleEntry, "id" | "data"> & { kind: string; dcs?: unknown };

const num = (v: unknown) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

/** The calibres a gun takes ("5,56 / 7,62" → two), or an ammunition's one calibre. */
export function calibers(e: Pick<RuleEntry, "data"> | undefined): string[] {
  return String(e?.data?.caliber ?? "")
    .split(/[;/|]|,(?!\d)/)
    .map((x) => x.trim())
    .filter(Boolean);
}

/** A ballistic weapon: a weapon with a calibre. Its damage comes from the loaded ammunition. */
export const isBallistic = (e: E | undefined) => e?.kind === "weapon" && calibers(e).length > 0;

/** The condition step a gun is on (null: not a gun, or it has no durability). */
export function gunCondition(o: Pick<Owned, "dur" | "durMax">, e: E | undefined): Condition | null {
  if (!isBallistic(e)) return null;
  const d = durabilityOf(o, e);
  return d ? conditionOf(d.pct) : null;
}

/** Whether this gun can load this ammunition (same calibre, any case). */
export function ammoFits(gun: E | undefined, ammo: E | undefined): boolean {
  if (!gun || !ammo || ammo.kind !== "ammo" || !isBallistic(gun)) return false;
  const want = new Set(calibers(gun).map(refKey));
  return calibers(ammo).some((c) => want.has(refKey(c)));
}

/** Magazine size; 0 = not set (then a load takes everything up to 999). */
export const magazineSize = (gun: E | undefined) => Math.max(0, Math.floor(num(gun?.data?.magazine)));
const capOf = (gun: E | undefined) => magazineSize(gun) || 999;

/** The rounds of one ammunition entry in the inventory (stacks not fitted anywhere). */
export function ammoInPack(owned: Owned[], ammoId: string): number {
  return owned.filter((o) => o.entryId === ammoId && !o.slot).reduce((a, o) => a + Math.max(0, num(o.qty ?? 1)), 0);
}

/** Puts rounds back into the inventory: onto the first stack of that ammunition, else as a new one. */
function addToPack(owned: Owned[], ammoId: string, n: number): Owned[] {
  if (n <= 0) return owned;
  const i = owned.findIndex((o) => o.entryId === ammoId && !o.slot && !o.name && !o.fx?.length);
  if (i >= 0) return owned.map((o, j) => (j === i ? { ...o, qty: num(o.qty ?? 1) + n } : o));
  return [...owned, { entryId: ammoId, uid: newUid(), where: "pack", qty: n }];
}

/** Takes up to n rounds out of the inventory's stacks; empty stacks go. Returns how many it got. */
function takeFromPack(owned: Owned[], ammoId: string, n: number): { owned: Owned[]; got: number } {
  let left = n;
  const out: Owned[] = [];
  for (const o of owned) {
    if (left > 0 && o.entryId === ammoId && !o.slot) {
      const have = Math.max(0, num(o.qty ?? 1));
      const take = Math.min(have, left);
      left -= take;
      if (have - take > 0) out.push({ ...o, qty: have - take });
      continue;
    }
    out.push(o);
  }
  return { owned: out, got: n - left };
}

/**
 * Nachladen: fills the gun's magazine from the inventory. Loading another
 * ammunition first puts the rounds still in the gun back into the inventory.
 * Incompatible ammunition is refused, never swapped for another.
 */
export function reload(owned: Owned[], gunUid: string, ammoId: string, byId: Map<string, E>): { owned: Owned[]; error?: "fit" | "none" } {
  const piece = owned.find((o) => o.uid === gunUid);
  const gun = piece ? byId.get(piece.entryId) : undefined;
  const ammo = byId.get(ammoId);
  if (!piece || !ammoFits(gun, ammo)) return { owned, error: "fit" };
  let next = owned;
  let loaded = 0;
  if (piece.mag && piece.mag.entryId === ammoId) loaded = piece.mag.n;
  else if (piece.mag) next = addToPack(next, piece.mag.entryId, piece.mag.n);
  const want = Math.max(0, capOf(gun) - loaded);
  const { owned: rest, got } = takeFromPack(next, ammoId, want);
  if (!got && !loaded) return { owned, error: "none" };
  const mag: Magazine = { entryId: ammoId, n: loaded + got };
  return { owned: rest.map((o) => (o.uid === gunUid ? { ...o, mag } : o)) };
}

/**
 * Nachladen without picking (Michael, 2026-12-18): the ammunition already in
 * the gun first; once that is used up in the inventory and the magazine is
 * empty, the first other ammunition that fits. Tops the magazine up to full.
 */
export function autoReload(owned: Owned[], gunUid: string, byId: Map<string, E>): { owned: Owned[]; loaded: number; ammoId: string | null } {
  const piece = owned.find((o) => o.uid === gunUid);
  const gun = piece ? byId.get(piece.entryId) : undefined;
  if (!piece || !isBallistic(gun)) return { owned, loaded: 0, ammoId: null };
  const before = piece.mag?.n ?? 0;
  const cur = piece.mag?.entryId;
  let pick: string | null = null;
  if (cur && ammoInPack(owned, cur) > 0) pick = cur;
  else if (!before) {
    const seen = new Set<string>();
    for (const o of owned) {
      if (o.slot || seen.has(o.entryId)) continue;
      seen.add(o.entryId);
      if (ammoFits(gun, byId.get(o.entryId)) && ammoInPack(owned, o.entryId) > 0) { pick = o.entryId; break; }
    }
  }
  if (!pick) return { owned, loaded: 0, ammoId: cur ?? null };
  const r = reload(owned, gunUid, pick, byId);
  if (r.error) return { owned, loaded: 0, ammoId: cur ?? null };
  const after = r.owned.find((o) => o.uid === gunUid)?.mag?.n ?? 0;
  return { owned: r.owned, loaded: Math.max(0, after - (pick === cur ? before : 0)), ammoId: pick };
}

/** Every gun the character owns topped up from the inventory (battle start and end). */
export function fillAllGuns(owned: Owned[], byId: Map<string, E>): Owned[] {
  let next = owned;
  for (const o of owned) if (o.uid && isBallistic(byId.get(o.entryId))) next = autoReload(next, o.uid, byId).owned;
  return next;
}

/** Entladen: the rounds in the gun go back into the inventory. */
export function unload(owned: Owned[], gunUid: string): Owned[] {
  const piece = owned.find((o) => o.uid === gunUid);
  if (!piece?.mag) return owned;
  const back = addToPack(owned, piece.mag.entryId, piece.mag.n);
  return back.map((o) => {
    if (o.uid !== gunUid) return o;
    const x = { ...o };
    delete x.mag;
    return x;
  });
}

/** Rounds fired: taken out of the magazine (never below 0). The magazine keeps its ammunition when empty. */
export function spend(owned: Owned[], gunUid: string, n: number): Owned[] {
  return owned.map((o) => (o.uid === gunUid && o.mag ? { ...o, mag: { ...o.mag, n: Math.max(0, o.mag.n - Math.max(0, Math.floor(n))) } } : o));
}

/** Wear from firing: every 10 rounds cost per10 % of the gun's maximum durability. Guns without durability don't wear. */
export function wearGun(owned: Owned[], gunUid: string, gun: E | undefined, rounds: number, per10: number): Owned[] {
  if (!isBallistic(gun) || !(rounds > 0) || !(per10 > 0)) return owned;
  return owned.map((o) => {
    if (o.uid !== gunUid) return o;
    const d = durabilityOf(o, gun);
    if (!d) return o;
    return { ...o, dur: Math.max(0, Math.round((d.now - (d.max * rounds * per10) / 1000) * 10000) / 10000) };
  });
}

/** Shapes an untrusted magazine for a gun: compatible ammunition, 0 … magazine size rounds. */
export function cleanMag(gun: E | undefined, v: unknown, byId: Map<string, E>): Magazine | undefined {
  const m = (v ?? null) as Partial<Magazine> | null;
  if (!m || typeof m !== "object") return undefined;
  const ammo = byId.get(String(m.entryId ?? ""));
  if (!ammo || !ammoFits(gun, ammo)) return undefined;
  const n = Math.max(0, Math.min(capOf(gun), Math.floor(num(m.n))));
  return { entryId: ammo.id, n };
}
