// EP01 "Ballistic Weapon & Ammunition System" on the DCS side: fire modes,
// one d100 (or d20) per bullet with recoil on every follow-up shot, jamming,
// and a balance simulator. The damage of every hit still goes through
// resolveHit, one hit at a time. Pure; runs in the browser and in tests.

import { refKey } from "@/lib/formula";
import { calibers, magazineSize } from "@/modules/rules/ammo";
import { conditionOf } from "@/modules/rules/condition";
import {
  ammoProfile, armorLayers, coverageOf, hitChance, NO_MODS, parseDice, resolveHit, rollDice, rollDie, weaponProfile, zoneAt, zoneForRoll,
  type DcsCatalog, type DcsSettings, type FireFlags, type ItemIn, type WeaponDcs,
} from "./dcs";

type EntryLike = Parameters<typeof weaponProfile>[0];

export type FireMode = "single" | "burst" | "auto" | "suppress";
export const FIRE_MODE_LABELS: Record<FireMode, string> = {
  single: "Semi",
  burst: "Burst",
  auto: "Automatic",
  suppress: "Suppressive fire",
};

/** Recoil when a gun sets none: −10 % points per follow-up shot (no longer used in the hit calculator). */
export const DEFAULT_RECOIL = 10;

/** Tags that give a weapon a fire mode, like the checkboxes. */
const FIRE_TAGS: Record<string, keyof FireFlags> = { semi: "semi", bolt: "bolt", burst: "burst", automatic: "auto", auto: "auto" };

/** The weapon's fire modes: its checkboxes, its tags, else (older guns) the rounds per mode. */
export function fireFlags(e: (EntryLike & { tags?: string[] }) | null | undefined): FireFlags {
  const d = (e?.dcs ?? {}) as WeaponDcs;
  const out: FireFlags = { ...(d.fire ?? {}) };
  for (const tg of e?.tags ?? []) { const k = FIRE_TAGS[refKey(tg)]; if (k) out[k] = true; }
  if (!d.fire && !Object.values(out).some(Boolean)) {
    const m = d.modes ?? {};
    if (m.single !== false) out.semi = true;
    if (m.burst) out.burst = true;
    if (m.auto) out.auto = true;
  }
  return out;
}

export type ModeInfo = { mode: FireMode; rounds: number; bolt?: boolean; full?: boolean; penalty: number };

/**
 * The fire modes a weapon allows and the rounds each uses (Michael,
 * 2026-12-18). Semi / Bolt: one round; Bolt then needs cycling. Burst:
 * burstRounds. Automatic: the whole magazine, which has to be full.
 * Melee, bows and old guns: single only.
 */
export function fireModes(e: (EntryLike & { tags?: string[] }) | null | undefined, s: Pick<DcsSettings, "burstRounds" | "burstPenalty" | "autoPenalty"> = { burstRounds: 5, burstPenalty: 30, autoPenalty: 50 }): ModeInfo[] {
  const f = fireFlags(e);
  const out: ModeInfo[] = [];
  if (f.semi || f.bolt) out.push({ mode: "single", rounds: 1, bolt: !!f.bolt && !f.semi, penalty: 0 });
  if (f.burst) out.push({ mode: "burst", rounds: s.burstRounds, penalty: s.burstPenalty });
  if (f.auto) {
    const cap = magazineSize(e as Parameters<typeof magazineSize>[0]);
    out.push({ mode: "auto", rounds: cap || 1, full: true, penalty: s.autoPenalty });
  }
  const sup = ((e?.dcs ?? {}) as WeaponDcs).modes?.suppress;
  if (sup) out.push({ mode: "suppress", rounds: sup, penalty: 0 });
  return out.length ? out : [{ mode: "single", rounds: 1, penalty: 0 }];
}

export const recoilOf = (e: EntryLike | null | undefined) => {
  const r = ((e?.dcs ?? {}) as WeaponDcs).recoil;
  return r === undefined ? DEFAULT_RECOIL : r;
};
export const reliabilityOf = (e: EntryLike | null | undefined) => {
  const r = ((e?.dcs ?? {}) as WeaponDcs).reliability;
  return r === undefined ? 100 : r;
};

/**
 * Jam chance in %: that of the gun's condition step (durability in percent).
 * A gun without durability (null) keeps the older rule, 100 − reliability.
 * Only guns (with a calibre).
 */
export function jamChance(e: EntryLike | null | undefined, conditionPct: number | null): number {
  if (!e || !calibers(e).length) return 0;
  if (conditionPct !== null) return conditionOf(conditionPct).jam;
  return Math.min(100, Math.max(0, 100 - reliabilityOf(e)));
}

export type Bullet = {
  /** 0 = the first shot. */
  i: number;
  /** Range mode: hit chance of this bullet in %. d20 mode: the total needed (Evade). */
  chance: number;
  /** Range: recoil taken off the zone chance; d20: off the total. */
  recoil: number;
  roll: number | null;
  /** d20 mode: roll + Accuracy − recoil. */
  total?: number;
  hit: boolean;
  /** Hit, but over the most hits one attack may make. */
  capped: boolean;
};

/**
 * One roll per bullet. Range: each bullet's chance is the zone chance plus
 * bonus, less recoil × follow-up shots, then less the target's dodge share.
 * d20: roll + Accuracy − recoil / 5 per follow-up shot against Evade.
 * At most maxHits bullets count as hits.
 */
export function resolveBullets(o: {
  attack: DcsSettings["attack"];
  rolls: (number | null)[];
  maxHits: number;
  recoil: number;
  zoneChance?: number;
  dodge?: number;
  bonus?: number;
  accuracy?: number;
  evade?: number;
}): { bullets: Bullet[]; hits: number; rolled: boolean } {
  let hits = 0;
  const bullets = o.rolls.map((roll, i): Bullet => {
    if (o.attack === "range") {
      const rec = o.recoil * i;
      const chance = hitChance(o.zoneChance ?? 0, o.dodge ?? 0, (o.bonus ?? 0) - rec);
      const ok = roll !== null && roll <= chance;
      const capped = ok && hits >= o.maxHits;
      if (ok && !capped) hits++;
      return { i, chance, recoil: rec, roll, hit: ok && !capped, capped };
    }
    const rec = Math.floor(o.recoil / 5) * i;
    const total = roll === null ? undefined : roll + (o.accuracy ?? 0) - rec;
    const ok = total !== undefined && total >= (o.evade ?? 10);
    const capped = ok && hits >= o.maxHits;
    if (ok && !capped) hits++;
    return { i, chance: o.evade ?? 10, recoil: rec, roll, total, hit: ok && !capped, capped };
  });
  return { bullets, hits, rolled: o.rolls.length > 0 && o.rolls.every((r) => r !== null) };
}

// ---------------------------------------------------------------------------
// Balance simulator (EP01 ballistics, section 14)
// ---------------------------------------------------------------------------
export type SimArmor = { entry: EntryLike; con: number };
export type SimInput = {
  cat: DcsCatalog;
  settings: DcsSettings;
  weapon: EntryLike;
  /** A gun's ammunition; null = the weapon's own damage. */
  ammo: EntryLike | null;
  armor: SimArmor[];
  distance: number | null;
  /** Used when the weapon has no range zones. */
  zoneChance: number;
  dodge: number;
  bonus: number;
  hpMax: number;
  trials: number;
};
export type SimOut = {
  trials: number;
  hits: number;
  hitPct: number;
  avgRaw: number;
  avgFinal: number;
  /** Expected damage per shot fired (misses count as 0). */
  perShot: number;
  zeroPct: number;
  /** Share of hits taking at least 25 / 50 / 75 % of max HP in one go. */
  p25: number;
  p50: number;
  p75: number;
  maxFinal: number;
  /** Armour condition lost per hit, all layers together. */
  avgWear: number;
  /** Final damage per hit: how many hits did 0, 1–4, 5–9 … */
  histogram: { from: number; to: number; n: number }[];
  dice: string;
};

export function simulate(x: SimInput): SimOut {
  const trials = Math.max(1, Math.min(100000, Math.round(x.trials)));
  const prof = x.ammo ? ammoProfile(x.ammo, x.cat, x.distance) : weaponProfile(x.weapon, x.cat);
  const dice = parseDice(prof.dice);
  const zones = weaponProfile(x.weapon, x.cat).zones;
  const zc = zones.length ? (x.distance === null ? zones[0]!.chance : zoneAt(zones, x.distance)?.zone.chance ?? 0) : x.zoneChance;
  // The weapon's own Accuracy counts as % points, as in the hit calculator.
  const chance = hitChance(zc, x.dodge, x.bonus + (Number(((x.weapon.dcs ?? {}) as WeaponDcs).accuracy) || 0));
  let hits = 0, sumRaw = 0, sumFinal = 0, zero = 0, n25 = 0, n50 = 0, n75 = 0, maxFinal = 0, sumWear = 0;
  const finals: number[] = [];
  for (let t = 0; t < trials; t++) {
    if (rollDie(100) > chance) continue;
    hits++;
    const zone = zoneForRoll(rollDie(100));
    const items: ItemIn[] = x.armor
      .map((a) => {
        const pct = coverageOf(a.entry, zone, NO_MODS);
        return { id: a.entry.id, name: a.entry.name, coverage: pct, covered: pct >= 100 || (pct > 0 && rollDie(100) <= pct), layers: armorLayers(a.entry, x.cat, () => a.con) };
      })
      .filter((i) => i.coverage > 0);
    const raw = dice ? rollDice(dice).total : 0;
    const r = resolveHit({
      settings: x.settings, zone, raw, parts: prof.parts, pen: prof.pen, penFlat: prof.penFlat, critMult: 1,
      items, mods: NO_MODS, hpBefore: x.hpMax, hpMax: x.hpMax,
    });
    sumRaw += r.raw;
    sumFinal += r.final;
    finals.push(r.final);
    if (r.final === 0) zero++;
    if (r.final >= x.hpMax * 0.25) n25++;
    if (r.final >= x.hpMax * 0.5) n50++;
    if (r.final >= x.hpMax * 0.75) n75++;
    maxFinal = Math.max(maxFinal, r.final);
    sumWear += r.wear.reduce((a, w) => a + w.loss, 0);
  }
  const step = Math.max(1, Math.ceil(maxFinal / 10));
  const histogram: SimOut["histogram"] = [];
  if (hits) {
    histogram.push({ from: 0, to: 0, n: zero });
    for (let from = 1; from <= maxFinal; from += step) {
      const to = from + step - 1;
      histogram.push({ from, to, n: finals.filter((f) => f >= from && f <= to).length });
    }
  }
  const per = (v: number) => (hits ? Math.round((v / hits) * 1000) / 10 : 0);
  const avg = (v: number) => (hits ? Math.round((v / hits) * 100) / 100 : 0);
  return {
    trials, hits, hitPct: Math.round((hits / trials) * 1000) / 10,
    avgRaw: avg(sumRaw), avgFinal: avg(sumFinal), perShot: Math.round((sumFinal / trials) * 100) / 100,
    zeroPct: per(zero), p25: per(n25), p50: per(n50), p75: per(n75), maxFinal, avgWear: avg(sumWear), histogram, dice: prof.dice,
  };
}
