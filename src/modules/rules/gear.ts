// Equipment and inventory: every weapon, armour piece and item a character
// owns is its own piece of gear (a uid in characters.rule_owned, no
// migration), sitting in a body slot or in an inventory box. Pieces keep
// their own durability, a name the GM gave them, the GM's extra effects
// and, for weapons, the mods in their Grip / Ammo / Muzzle / Scope slots.
// Pure; runs on the server and in the browser.

import { refKey } from "@/lib/formula";
import { bestCondition } from "./condition";
import type { RuleEffect, RuleEntry } from "./types";

/**
 * Body slots of the paperdoll. Two-handed weapons sit in hand_r and block hand_l.
 * "body" is the Chest (tactical rigs, body armour; saved as "body" so older
 * body armour keeps its place), "outfit" the Full body (suits, hazmat suits).
 */
export type EquipSlot = "head" | "body" | "outfit" | "back" | "hand_r" | "hand_l";
export const EQUIP_SLOTS: EquipSlot[] = ["head", "body", "outfit", "back", "hand_r", "hand_l"];
export const SLOT_LABELS: Record<EquipSlot, string> = {
  head: "Head",
  body: "Chest",
  outfit: "Full body",
  back: "Backpack",
  hand_r: "Right hand",
  hand_l: "Left hand",
};

/** Slots that were removed (boots, necklace, rings): such gear only goes into the inventory and gives nothing until the GM picks a new slot. */
export const RETIRED_SLOTS = ["feet", "neck", "ring"];

/** The four mod slots of a weapon. */
export type ModSlot = "grip" | "ammo" | "muzzle" | "scope";
export const MOD_SLOTS: ModSlot[] = ["scope", "muzzle", "grip", "ammo"];
export const MOD_LABELS: Record<ModSlot, string> = { grip: "Grip", ammo: "Ammo", muzzle: "Muzzle", scope: "Scope" };

/** A mod fitted into a weapon (it leaves the inventory while fitted). */
export type FittedMod = { entryId: string; uid: string; dur?: number };

export type GearPlace = "worn" | "hands" | "pack";

/** One line of characters.rule_owned. Skills and perks use entryId + points; gear uses the rest. */
export type Owned = {
  entryId: string;
  /** Points the character put into a skill. */
  points?: number;
  /** Weapons, armour, items: how many (default 1). */
  qty?: number;
  /** Older saves: where it is. Kept in step with slot (hands / worn / pack). */
  where?: GearPlace;
  /** This piece of gear (several of the same entry can be owned). */
  uid?: string;
  /** Body slot it is equipped in; none = in the inventory. */
  slot?: EquipSlot;
  /** Durability left; missing = full. */
  dur?: number;
  /** GM: maximum durability for this piece (else the entry's). */
  durMax?: number;
  /** GM: own name for this piece. */
  name?: string;
  /** GM: extra effects of this piece (count while it is equipped). */
  fx?: RuleEffect[];
  /** Weapons: fitted mods. */
  mods?: Partial<Record<ModSlot, FittedMod>>;
  /** Guns with a calibre: the ammunition loaded and the rounds left in the magazine (EP01 ballistics). */
  mag?: Magazine;
  /** Statuses (status.ts): rounds left; missing = until the GM removes it. */
  rounds?: number;
  /** Statuses: damage per round, when it differs from the status's own (bleeding adds up). */
  amount?: number;
  /** Statuses: what caused it ("Blendgranate"). */
  from?: string;
};

/** What a gun has loaded: an ammunition entry and the rounds left. */
export type Magazine = { entryId: string; n: number };

/** Kinds that weigh something and have a place. */
export const GEAR_KINDS = new Set(["weapon", "armor", "item", "ammo"]);
export const GEAR_PLACES: GearPlace[] = ["worn", "hands", "pack"];
export const defaultPlace = (kind: string): GearPlace => (kind === "armor" ? "worn" : kind === "weapon" ? "hands" : "pack");

type E = Pick<RuleEntry, "id" | "data"> & { kind: string; dcs?: unknown };

export function newUid(): string {
  return Math.random().toString(36).slice(2, 10);
}

const num = (v: unknown) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

/** What a rules entry says about where it goes: a body slot kind, a mod slot, or nothing. */
export function entrySlot(e: E | undefined): "head" | "body" | "outfit" | "back" | "retired" | "hands" | ModSlot | "" {
  if (!e) return "";
  if (e.kind === "weapon") return "hands";
  const s = String(e.data?.slot ?? "");
  if (["head", "body", "outfit", "back", "grip", "ammo", "muzzle", "scope"].includes(s)) return s as never;
  if (RETIRED_SLOTS.includes(s)) return "retired";
  return e.kind === "armor" ? "body" : "";
}
export const isModEntry = (e: E | undefined) => ["grip", "ammo", "muzzle", "scope"].includes(entrySlot(e));
export const twoHanded = (e: E | undefined) => e?.kind === "weapon" && String(e.data?.hands ?? "1") === "2";

/** Body slots a piece can go into. */
export function slotsFor(e: E | undefined): EquipSlot[] {
  const s = entrySlot(e);
  if (s === "hands") return twoHanded(e) ? ["hand_r"] : ["hand_r", "hand_l"];
  if (s === "head" || s === "body" || s === "outfit" || s === "back") return [s];
  return [];
}

export const placeOf = (slot: EquipSlot | undefined): GearPlace => (!slot ? "pack" : slot === "hand_r" || slot === "hand_l" ? "hands" : "worn");

/**
 * Gives every piece of gear a uid and a slot. Older saves only had "where":
 * worn armour and weapons in hand get the first free fitting slot; the rest
 * goes into the inventory. Lines of the same entry stay separate pieces.
 */
export function normalizeGear(owned: Owned[], entries: E[]): Owned[] {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const taken = new Set<EquipSlot>();
  const out = owned.map((o) => ({ ...o }));
  const uids = new Set(out.map((o) => o.uid).filter(Boolean));
  out.forEach((o, i) => {
    // Older saves have no uid: a steady one from the entry and its place in the list, so links keep working.
    if (o.uid || !GEAR_KINDS.has(byId.get(o.entryId)?.kind ?? "")) return;
    let uid = `${o.entryId.replace(/[^a-z0-9]/gi, "").slice(0, 14)}x${i}`;
    while (uids.has(uid)) uid += "x";
    uids.add(uid);
    o.uid = uid;
  });
  for (const o of out) {
    const e = byId.get(o.entryId);
    if (!e || !GEAR_KINDS.has(e.kind)) continue;
    if (o.slot && EQUIP_SLOTS.includes(o.slot) && slotsFor(e).includes(o.slot) && !taken.has(o.slot)) {
      taken.add(o.slot);
      if (o.slot === "hand_r" && twoHanded(e)) taken.add("hand_l");
    } else delete o.slot;
  }
  for (const o of out) {
    const e = byId.get(o.entryId);
    if (!e || !GEAR_KINDS.has(e.kind) || o.slot || o.where === "pack") continue;
    const wanted = o.where ?? defaultPlace(e.kind);
    if (wanted === "pack") continue;
    const free = slotsFor(e).find((s) => !taken.has(s) && !(twoHanded(e) && taken.has("hand_l")));
    if (free) {
      o.slot = free;
      taken.add(free);
      if (twoHanded(e)) taken.add("hand_l");
    }
  }
  for (const o of out) {
    const e = byId.get(o.entryId);
    if (e && GEAR_KINDS.has(e.kind)) o.where = placeOf(o.slot);
  }
  return out;
}

/**
 * The piece's durability: now, maximum and percent (null when it has none).
 * A gun whose rules entry says in what condition it can be found at best
 * starts at the top of that step and can't be repaired beyond it (cap);
 * without a durability number it counts out of 100.
 */
export function durabilityOf(o: Pick<Owned, "dur" | "durMax">, e: E | undefined): { now: number; max: number; pct: number; cap: number } | null {
  const best = e?.kind === "weapon" && String(e.data?.caliber ?? "").trim() ? bestCondition(e.dcs) : null;
  const max = (o.durMax !== undefined ? num(o.durMax) : num(e?.data?.durability)) || (best ? 100 : 0);
  if (!(max > 0)) return null;
  const cap = best ? Math.round(max * best.top) / 100 : max;
  const now = Math.max(0, Math.min(cap, o.dur === undefined ? cap : num(o.dur)));
  return { now, max, pct: Math.round((now / max) * 100), cap };
}

/** Colour step of a durability bar: 100–80 green, 80–60 yellow, 60–40 orange, 40–0 red. */
export function durabilityTone(pct: number): "good" | "yellow" | "orange" | "bad" {
  return pct > 80 ? "good" : pct > 60 ? "yellow" : pct > 40 ? "orange" : "bad";
}

const weightOf = (e: E | undefined) => num(e?.data?.weight);

/** Weight of one piece incl. its fitted mods, times its amount. */
export function pieceWeight(o: Owned, byId: Map<string, E>): number {
  const e = byId.get(o.entryId);
  const qty = o.qty === undefined ? 1 : Math.max(0, num(o.qty));
  let w = weightOf(e);
  for (const m of Object.values(o.mods ?? {})) if (m) w += weightOf(byId.get(m.entryId));
  if (o.mag && o.mag.n > 0) w += weightOf(byId.get(o.mag.entryId)) * o.mag.n;
  return Math.round(w * qty * 1000) / 1000;
}

/** Weight of a character's gear (data.weight × qty, mods included), in total and per place. */
export function gearWeight(entries: E[], owned: Owned[]): Record<"all" | GearPlace, number> {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const out = { all: 0, worn: 0, hands: 0, pack: 0 };
  for (const o of owned) {
    const e = byId.get(o.entryId);
    if (!e || !GEAR_KINDS.has(e.kind)) continue;
    const where = o.slot ? placeOf(o.slot) : o.where && GEAR_PLACES.includes(o.where) ? o.where : o.uid ? "pack" : defaultPlace(e.kind);
    const sum = pieceWeight(o, byId);
    out[where] = Math.round((out[where] + sum) * 1000) / 1000;
    out.all = Math.round((out.all + sum) * 1000) / 1000;
  }
  return out;
}

/** Gear counts as equipped unless it is in the backpack. */
export function isEquippedPiece(kind: string, o: Pick<Owned, "where" | "slot" | "uid">): boolean {
  if (o.slot) return true;
  if (o.uid) return o.where !== undefined && o.where !== "pack";
  return (o.where && GEAR_PLACES.includes(o.where) ? o.where : defaultPlace(kind)) !== "pack";
}
export const isEquipped = (kind: string, where: GearPlace | undefined) => isEquippedPiece(kind, { where });

/** Names of the values the inventory size is worked out from. */
export const STRENGTH_NAMES = ["Stärke", "Staerke", "Strength", "STR"];
export const CONDITION_NAMES = ["Kondition", "Konstitution", "Constitution", "CON"];
/** Carrying capacity (the weight bar's maximum). */
export const CARRY_NAMES = ["Traglast", "Tragkraft", "Carrying capacity", "Carry capacity"];
/** A sheet value above 0 here means overencumbered. */
export const OVERLOAD_NAMES = ["Überladung", "Ueberladung", "Zu schwer", "Zu Schwer", "Overloaded", "Overencumbered"];

type Get = (name: string) => number | undefined;
const first = (get: Get, names: string[]) => { for (const n of names) { const v = get(n); if (v !== undefined) return v; } return undefined; };

/**
 * Inventory boxes: (Stärke + Kondition) / 2, at least 10 at 10 / 10. Every
 * point of the average above 10 adds a box; below 10 a point only takes half
 * a box away (Michael's rule for weak characters). An equipped backpack adds
 * its "Extra boxes".
 */
export function inventoryBoxes(get: Get, owned: Owned[], entries: E[]): { base: number; extra: number; total: number; avg: number } {
  const s = first(get, STRENGTH_NAMES) ?? 10;
  const k = first(get, CONDITION_NAMES) ?? 10;
  const avg = (s + k) / 2;
  const base = Math.max(1, Math.floor(avg >= 10 ? avg : 10 - (10 - avg) / 2));
  const byId = new Map(entries.map((e) => [e.id, e]));
  let extra = 0;
  for (const o of owned) if (o.slot) extra += Math.max(0, Math.floor(num(byId.get(o.entryId)?.data?.boxes)));
  return { base, extra, total: base + extra, avg };
}

/** Carried weight against the carrying capacity, and whether the character is overencumbered. */
export function loadOf(get: Get, weight: number): { weight: number; max: number | null; over: boolean; pct: number } {
  const max = first(get, CARRY_NAMES) ?? null;
  const overloadValue = first(get, OVERLOAD_NAMES);
  const over = (overloadValue !== undefined && overloadValue > 0) || (max !== null && weight > max);
  return { weight, max, over, pct: max && max > 0 ? Math.min(100, Math.round((weight / max) * 100)) : 0 };
}

/** Whether a weapon effect only counts for that weapon (accuracy, damage, its skill). */
export function isWeaponLocal(target: string, weaponSkill: string): boolean {
  const k = refKey(target);
  return ["Treffsicherheit", "Treffersicherheit", "Accuracy", "Schaden", "Damage"].some((n) => refKey(n) === k) || (!!weaponSkill && refKey(weaponSkill) === k);
}

/** Effects a piece adds while equipped: the GM's own ones plus those of fitted mods. */
export function pieceEffects(o: Owned, byId: Map<string, Pick<RuleEntry, "id" | "effects" | "name">>): { effect: RuleEffect; from: string }[] {
  const out: { effect: RuleEffect; from: string }[] = [];
  for (const f of o.fx ?? []) out.push({ effect: f, from: o.name || byId.get(o.entryId)?.name || "" });
  for (const m of Object.values(o.mods ?? {})) {
    const me = m ? byId.get(m.entryId) : undefined;
    if (me) for (const f of me.effects ?? []) out.push({ effect: f, from: me.name });
  }
  return out;
}

/** The piece's shown name. */
export const pieceName = (o: Pick<Owned, "name">, e: Pick<RuleEntry, "name"> | undefined) => o.name?.trim() || e?.name || "?";
