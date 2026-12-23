// EP01 Damage Calculation System (DCS): armour, hit zones, hit points,
// injury tracks and the step-by-step hit calculation. Pure; runs on the
// server, in the browser and in scripts/dcs.test.ts.
//
// Sources: "EP01 DCS Core Rules v1.0 Draft", "EP01 DCS Formula Sheet v1"
// (the defaults) and "EP01 Damage Calculation System (DCS)" (layers,
// materials, condition curve, durability wear, injury points). Where the
// documents disagree the campaign's DCS settings pick one; the defaults
// follow the formula sheet.

import { isConditionKey, type ConditionKey } from "@/modules/rules/condition";
import { refKey } from "@/lib/formula";
import { cleanBattle, cleanCombat, NO_BATTLE, type Battle, type Combat } from "./combat";

// ---------------------------------------------------------------------------
// Hit zones
// ---------------------------------------------------------------------------
export const ZONES = ["head", "chest", "abdomen", "left_arm", "right_arm", "left_leg", "right_leg"] as const;
export type Zone = (typeof ZONES)[number];

export const ZONE_INFO: Record<Zone, {
  label: string;
  /** d100 band (Formula Sheet 2.5). */
  from: number; to: number;
  /** Single-hit injury check threshold (Core 8.2 / Formula Sheet 6.1). */
  threshold: number;
  /** Injury Point threshold T_zone (DCS spec, Injury 3.1). */
  tzone: number;
  /** What an injury there typically affects. */
  hint: string;
}> = {
  head: { label: "Head", from: 1, to: 10, threshold: 5, tzone: 10, hint: "Concussion, disorientation or loss of consciousness check." },
  chest: { label: "Chest", from: 11, to: 35, threshold: 10, tzone: 20, hint: "Breathing impairment or internal injury check." },
  abdomen: { label: "Abdomen", from: 36, to: 55, threshold: 10, tzone: 18, hint: "Internal injury or bleeding check." },
  left_arm: { label: "Left arm", from: 56, to: 65, threshold: 7, tzone: 12, hint: "Reduced weapon handling, grip or manipulation." },
  right_arm: { label: "Right arm", from: 66, to: 75, threshold: 7, tzone: 12, hint: "Reduced weapon handling, grip or manipulation." },
  left_leg: { label: "Left leg", from: 76, to: 87, threshold: 8, tzone: 15, hint: "Reduced movement, stability or mobility." },
  right_leg: { label: "Right leg", from: 88, to: 100, threshold: 8, tzone: 15, hint: "Reduced movement, stability or mobility." },
};

export function zoneForRoll(d100: number): Zone {
  const r = Math.min(100, Math.max(1, Math.round(d100)));
  return ZONES.find((z) => r >= ZONE_INFO[z].from && r <= ZONE_INFO[z].to) ?? "chest";
}

export const isZone = (v: unknown): v is Zone => ZONES.includes(v as Zone);

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------
export const HP_BANDS: { min: number; state: string; effect: string }[] = [
  { min: 36, state: "Operational", effect: "No general HP-state penalty." },
  { min: 26, state: "Wounded", effect: "Visible trauma; no automatic numeric penalty. Specific injuries apply." },
  { min: 16, state: "Seriously wounded", effect: "−2 to strenuous physical actions." },
  { min: 6, state: "Critical", effect: "−4 to strenuous physical actions; movement and concentration may be impaired." },
  { min: 1, state: "Dying", effect: "Cannot perform normal combat actions; requires immediate stabilisation." },
  { min: 0, state: "Incapacitated", effect: "Unconscious or otherwise incapacitated; resolve fatality and medical state separately." },
];

/** HP bands are written for 50 HP; other maxima scale them. */
export function hpBand(hp: number, max: number) {
  if (hp <= 0) return HP_BANDS[HP_BANDS.length - 1]!;
  const scaled = (hp / Math.max(1, max)) * 50;
  return HP_BANDS.find((b) => b.min > 0 && Math.ceil(scaled) >= b.min) ?? HP_BANDS[HP_BANDS.length - 2]!;
}

export const INJURY_GRADES: { min: number; grade: string; text: string }[] = [
  { min: 25, grade: "V — Catastrophic", text: "Potentially immediately life-threatening structural injury." },
  { min: 18, grade: "IV — Critical", text: "Major tissue destruction, serious internal trauma." },
  { min: 10, grade: "III — Severe", text: "Major bleeding, fracture, deep tissue damage." },
  { min: 5, grade: "II — Moderate", text: "Deep cuts, painful contusions, minor functional impairment." },
  { min: 1, grade: "I — Minor", text: "Bruising, superficial cuts, minor pain." },
];
export const injuryGrade = (d: number) => INJURY_GRADES.find((g) => d >= g.min) ?? null;

export const IP_SEVERITY: { min: number; label: string }[] = [
  { min: 2.5, label: "Critical" },
  { min: 1.5, label: "Severe" },
  { min: 1, label: "Moderate" },
  { min: 0.5, label: "Minor" },
];
export const ipSeverity = (ip: number) => IP_SEVERITY.find((s) => ip >= s.min)?.label ?? null;

export const CRIT_TABLE: { from: number; to: number; text: string }[] = [
  { from: 1, to: 20, text: "Additional bleeding or continuing damage condition." },
  { from: 21, to: 40, text: "Functional impairment." },
  { from: 41, to: 60, text: "Severe tissue injury." },
  { from: 61, to: 80, text: "Serious internal injury." },
  { from: 81, to: 95, text: "Life-threatening injury." },
  { from: 96, to: 100, text: "Catastrophic injury." },
];
export const critEffect = (d100: number) => CRIT_TABLE.find((c) => d100 >= c.from && d100 <= c.to) ?? null;

export const BLEEDING: { key: string; label: string; rate: number }[] = [
  { key: "none", label: "None", rate: 0 },
  { key: "light", label: "Light", rate: 1 },
  { key: "moderate", label: "Moderate", rate: 2 },
  { key: "heavy", label: "Heavy", rate: 4 },
  { key: "critical", label: "Critical", rate: 6 },
];

/** Character-wide tracks, kept apart from HP (DCS spec, implementation note 5). */
export const TRACKS = {
  blood: {
    label: "Blood loss", unit: "BP",
    stages: [
      { min: 40, label: "Critical blood loss" }, { min: 30, label: "Severe blood loss" },
      { min: 20, label: "Significant blood loss" }, { min: 10, label: "Mild blood loss" }, { min: 0, label: "Stable" },
    ],
  },
  rad: {
    label: "Radiation", unit: "RP",
    stages: [
      { min: 100, label: "Critical exposure" }, { min: 75, label: "Severe exposure" }, { min: 50, label: "Radiation sickness" },
      { min: 25, label: "Contaminated" }, { min: 10, label: "Exposed" }, { min: 0, label: "Clean" },
    ],
  },
  chem: { label: "Chemical exposure", unit: "", stages: [{ min: 0, label: "" }] },
  fatigue: {
    label: "Fatigue", unit: "",
    stages: [
      { min: 5, label: "Collapse risk" }, { min: 4, label: "Severe exhaustion" }, { min: 3, label: "Significant exhaustion" },
      { min: 2, label: "Reduced physical performance" }, { min: 1, label: "Minor fatigue" }, { min: 0, label: "Rested" },
    ],
  },
} as const;
export type TrackKey = keyof typeof TRACKS;
export const trackStage = (k: TrackKey, v: number) => (TRACKS[k].stages as readonly { min: number; label: string }[]).find((s) => v >= s.min)?.label ?? "";

export const INFECTION = ["Clean", "Contaminated", "Infected", "Severe infection", "Critical infection"] as const;
export const SEVERITIES = ["Minor", "Moderate", "Severe", "Critical"] as const;

export const COVER: { key: string; label: string; evade: number }[] = [
  { key: "none", label: "No cover", evade: 0 },
  { key: "partial", label: "Partial cover", evade: 2 },
  { key: "good", label: "Good cover", evade: 4 },
  { key: "full", label: "Full hard cover (line of fire blocked)", evade: 0 },
];

/** DCS spec 8: condition → AR factor, linear in between. */
export const CONDITION_CURVE: [number, number][] = [[0, 0], [15, 0.4], [40, 0.65], [70, 0.85], [90, 0.95], [100, 1]];

// ---------------------------------------------------------------------------
// Settings (per campaign; the open decisions of the documents)
// ---------------------------------------------------------------------------
export type DcsSettings = {
  /** Default maximum HP of a character (human reference 50). */
  hp: number;
  /** Several armour items on one zone: the single best one (Core 6.5) or all stacked like layers (DCS 6). */
  multi: "best" | "stack";
  /** AR_current = AR_base × CON/100 (Formula Sheet 4.1) or the interpolated curve (DCS 8). */
  curve: "linear" | "curve";
  /** CON loss: ceil(A/10) +1 on penetration, max 5 (Formula Sheet 5) or A × I × (1+P) / DUR (DCS 10.1). */
  wear: "simple" | "durability";
  /** Resistance limits in percent (DCS 5.1). */
  resMin: number;
  resMax: number;
  /** Attack (default "range"; the d20 is for skill checks): the weapon's range zone chance less the target's dodge %, or the old d20 + Accuracy against Evade (EP01). */
  attack: "d20" | "range";
  /** Ballistics: most hits one burst or full-auto attack can make (each one worked out on its own). */
  maxHits: number;
  /** Ballistics: guns can jam (by the piece's condition). */
  jam: boolean;
  /** Guns: durability lost per 10 rounds fired, in % of the maximum (0 = guns don't wear on their own). */
  gunWear: number;
  /** Range attack: hit % points lost behind low / full cover (flanking cancels it). */
  coverLow: number;
  coverFull: number;
  /** Hit % points lost when the attacker picks the body zone (aimed shot). */
  aim: number;
  /** Guns at this many tiles or closer (1 = next to the target) deal pointBlankMult × damage. */
  pointBlank: number;
  pointBlankMult: number;
  /** Damage × on a head hit; × on an arm hit (and a Reflex save or the weapon drops). */
  headMult: number;
  armMult: number;
  /** Arm hit: d20 + Reflex against this, or the target drops the weapon. */
  reflexDc: number;
  /** Combat rounds: action points and movement points per round. */
  ap: number;
  move: number;
  /** Fire modes (Michael, 2026-12-18): Burst uses burstRounds, −burstPenalty % to hit, damage × burstMult; Automatic empties a full magazine, −autoPenalty %, × autoMult. */
  burstRounds: number;
  burstPenalty: number;
  burstMult: number;
  autoPenalty: number;
  autoMult: number;
  /** The running battle (kept here; the settings form never changes it). */
  battle: Battle;
};
export const DEFAULT_SETTINGS: DcsSettings = {
  hp: 50, multi: "best", curve: "linear", wear: "simple", resMin: -50, resMax: 80, attack: "range", maxHits: 5, jam: true, gunWear: 1,
  coverLow: 15, coverFull: 30, aim: 25, pointBlank: 2, pointBlankMult: 2, headMult: 2, armMult: 0.5, reflexDc: 15,
  ap: 2, move: 1, burstRounds: 5, burstPenalty: 30, burstMult: 1.5, autoPenalty: 50, autoMult: 3.5, battle: NO_BATTLE,
};

export function cleanSettings(v: unknown): DcsSettings {
  const s = (v ?? {}) as Partial<DcsSettings>;
  const n = (x: unknown, d: number, lo: number, hi: number) => {
    const k = Number(x);
    return Number.isFinite(k) ? Math.min(hi, Math.max(lo, Math.round(k))) : d;
  };
  // Multipliers and gun wear: 0–10, two decimals.
  const f = (x: unknown, d: number) => {
    const k = Number(String(x ?? "").replace(",", "."));
    return x === undefined || x === "" || x === null || !Number.isFinite(k) ? d : Math.min(10, Math.max(0, Math.round(k * 100) / 100));
  };
  return {
    hp: n(s.hp, 50, 1, 999),
    multi: s.multi === "stack" ? "stack" : "best",
    curve: s.curve === "curve" ? "curve" : "linear",
    wear: s.wear === "durability" ? "durability" : "simple",
    resMin: n(s.resMin, -50, -100, 0),
    resMax: n(s.resMax, 80, 0, 100),
    attack: s.attack === "d20" ? "d20" : "range",
    maxHits: n(s.maxHits, 5, 1, 30),
    jam: s.jam === undefined ? true : s.jam === true || (s.jam as unknown) === "true",
    gunWear: f(s.gunWear, 1),
    coverLow: n(s.coverLow, 15, 0, 100),
    coverFull: n(s.coverFull, 30, 0, 100),
    aim: n(s.aim, 25, 0, 100),
    pointBlank: n(s.pointBlank, 2, 0, 40),
    pointBlankMult: f(s.pointBlankMult, 2),
    headMult: f(s.headMult, 2),
    armMult: f(s.armMult, 0.5),
    reflexDc: n(s.reflexDc, 15, 0, 100),
    ap: n(s.ap, 2, 0, 20),
    move: n(s.move, 1, 0, 20),
    burstRounds: n(s.burstRounds, 5, 1, 200),
    burstPenalty: n(s.burstPenalty, 30, 0, 100),
    burstMult: f(s.burstMult, 1.5),
    autoPenalty: n(s.autoPenalty, 50, 0, 100),
    autoMult: f(s.autoMult, 3.5),
    battle: cleanBattle(s.battle),
  };
}

// ---------------------------------------------------------------------------
// Rules-database data (rule_entries.dcs, migration 0015)
// ---------------------------------------------------------------------------
/** Damage type entry: impact factor I (DCS 10.2). */
export type DamageDcs = { impact?: number };
/** Material entry: resistance in percent per damage type (by reference name) and durability. */
export type MaterialDcs = { res?: Record<string, number>; durability?: number };
export type ArmorLayer = {
  id: string;
  name: string;
  /** Reference name of a material entry. */
  material: string;
  /** Base AR against every damage type… */
  ar: number;
  /** …unless set for a type here (Core 6.1: AR is damage-type specific). */
  arBy?: Record<string, number>;
  /** Resistance in percent overriding the material's, per type. */
  resBy?: Record<string, number>;
  /** Overrides the material's durability. */
  durability?: number;
};
export type ArmorDcs = {
  layers?: ArmorLayer[];
  /** Coverage in percent per zone (missing = 0). */
  coverage?: Partial<Record<Zone, number>>;
  /** Evade modifier while worn (mobility cost, usually negative). */
  evade?: number;
  /** Radiation / chemical protection in percent (special equipment only). */
  rad?: number;
  chem?: number;
};
export type WeaponPart = { type: string; share: number };
export type WeaponDcs = {
  /** Percentage penetration, 0–100. */
  pen?: number;
  penFlat?: number;
  /** Mixed damage: shares in percent (DCS 15). Empty = all of the weapon's damage type. */
  parts?: WeaponPart[];
  /** Overrides the damage type's impact factor. */
  impact?: number;
  /** Critical multiplier (open decision; only used when the GM ticks it). */
  crit?: number;
  accuracy?: number;
  /** Range in tiles: the hit chance in percent on each tile, tile 1 (next to the attacker) first. The count is the range. */
  tiles?: number[];
  /** Old (before tiles): Treffersicherheit zones by distance. Read as one tile per zone until the weapon is saved again. */
  zones?: RangeZone[];
  /** Guns (EP01 ballistics): fire modes. single defaults to on; the others give the rounds they use (0 / missing = not possible). */
  modes?: FireModes;
  /** Fire modes as Michael defined them (2026-12-18); when set, wins over modes (suppress stays there). */
  fire?: FireFlags;
  /** Recoil: hit chance lost per follow-up shot of a burst, in % points (default 10). */
  recoil?: number;
  /** The best condition this gun can be found in (rules/condition.ts): new pieces start there, repairs stop there. */
  maxCond?: ConditionKey;
  /** Older guns: 100 − reliability = jam chance in %. Only counts for guns without durability; no longer in the editor. */
  reliability?: number;
};
/** Older guns: rounds per mode. Newer: fire = the weapon's fire modes (Semi, Bolt, Burst, Automatic). */
export type FireModes = { single?: boolean; burst?: number; auto?: number; suppress?: number };
export type FireFlags = { semi?: boolean; bolt?: boolean; burst?: boolean; auto?: boolean };

/** EP01 ballistics: ammunition effect tags with a rule behind them. */
export const AMMO_EFFECTS = ["bleeding", "fragmentation", "incendiary", "armour_piercing", "subsonic", "payload"] as const;
export type AmmoEffect = (typeof AMMO_EFFECTS)[number];
/** Ammunition: damage by distance, e.g. buckshot 4d8 up to 10, 3d8 up to 25, 1d8 beyond. */
export type AmmoBand = { to: number; dice: string };
export type AmmoDcs = {
  /** Percentage penetration 0–100 and flat penetration in AR points. */
  pen?: number;
  penFlat?: number;
  /** Mixed damage shares, like a weapon's (incendiary: part thermal). */
  parts?: WeaponPart[];
  impact?: number;
  bands?: AmmoBand[];
  effects?: AmmoEffect[];
  /** Special payload: what it does, for the GM. */
  payload?: string;
};

// ---------------------------------------------------------------------------
// Range zones and dodge (attack mode "range")
// ---------------------------------------------------------------------------
/** Up to `to` (tiles) the weapon hits with `chance` %. Built from a weapon's tiles: tile n = { to: n }. */
export type RangeZone = { to: number; chance: number };

/** Most tiles a weapon's range can have. */
export const MAX_TILES = 40;

/** The first number in a weapon's Range text ("3 Felder", "12/24" → 3, 12). */
export function rangeOf(text: unknown): number | null {
  const m = String(text ?? "").replace(",", ".").match(/\d+(?:\.\d+)?/);
  const n = m ? Number(m[0]) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Hit % per tile for a range of `range` tiles, falling from `near` on tile 1
 * to `far` on the last, a little faster towards the end:
 * range 3 → 90, 75, 50.
 */
export function makeTiles(range: number, near = 90, far = 50): number[] {
  const n = Math.max(1, Math.min(MAX_TILES, Math.round(range)));
  return Array.from({ length: n }, (_, i) => Math.round(n === 1 ? near : near - (near - far) * Math.pow(i / (n - 1), 1.4)));
}

/** A weapon's hit % per tile: its tiles, or its old zones read as one tile each. */
export function weaponTiles(d: WeaponDcs | null | undefined): { tiles: number[]; legacy: boolean } {
  if (d?.tiles?.length) return { tiles: d.tiles, legacy: false };
  if (d?.zones?.length) return { tiles: d.zones.slice(0, MAX_TILES).map((z) => z.chance), legacy: true };
  return { tiles: [], legacy: false };
}

/** Tiles as zones: tile n reaches up to n. */
export const tilesToZones = (tiles: number[]): RangeZone[] => tiles.map((chance, i) => ({ to: i + 1, chance }));

/** The old metre zones (kept for the editor's "fill" helper and old data). */
export function makeZones(max: number, count = 5, near = 90, far = 10): RangeZone[] {
  const n = Math.max(1, Math.min(12, Math.round(count)));
  return Array.from({ length: n }, (_, i) => ({
    to: Math.round((max * (i + 1)) / n * 10) / 10,
    chance: Math.round(n === 1 ? near : near + ((far - near) * i) / (n - 1)),
  }));
}

/**
 * The tile a target `distance` tiles away stands on (index + chance), or null
 * when it is out of range. 0 (same tile) counts as tile 1; 2.5 as tile 3.
 */
export function zoneAt(zones: RangeZone[] | undefined, distance: number): { index: number; zone: RangeZone } | null {
  const list = zones ?? [];
  if (!Number.isFinite(distance) || distance < 0) return null;
  for (let i = 0; i < list.length; i++) if (distance <= list[i]!.to) return { index: i, zone: list[i]! };
  return null;
}

/**
 * Hit chance in percent: the zone chance (plus any bonus in points), reduced
 * by the target's dodge share. 90 % zone, 30 % dodge → 90 × (1 − 0.3) = 63 %.
 */
export function hitChance(zoneChance: number, dodgePct: number, bonus = 0): number {
  const z = Math.min(100, Math.max(0, zoneChance + bonus));
  const d = Math.min(100, Math.max(0, dodgePct)) / 100;
  return Math.round(z * (1 - d) * 10) / 10;
}

/** Dodge % from the d20 value Ausweichen: the chance an attack with no Accuracy bonus misses (d20 < Evade). */
export const dodgeChance = (evade: number) => Math.round(Math.min(1, Math.max(0, (Math.floor(evade) - 1) / 20)) * 100);
/** Sheet values that hold the dodge chance in percent directly; they win over the one from Ausweichen. */
export const DODGE_PCT_NAMES = ["Ausweichen %", "Ausweichchance", "Evade %", "Dodge %"] as const;

const num = (v: unknown, d = 0) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : d;
};
const clampN = (v: unknown, lo: number, hi: number, d = 0) => Math.min(hi, Math.max(lo, num(v, d)));
const s80 = (v: unknown) => String(v ?? "").replace(/[[\]#"]/g, "").trim().slice(0, 80);
const cleanId = (v: unknown) => String(v ?? "").replace(/[^a-z0-9_-]/gi, "").slice(0, 20) || Math.random().toString(36).slice(2, 10);
function numMap(v: unknown, lo: number, hi: number, keys?: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== "object") return out;
  for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 40)) {
    const key = keys ? k : s80(k);
    if (!key || (keys && !keys.includes(key)) || x === "" || x === null || x === undefined) continue;
    const n = Number(String(x).replace(",", "."));
    if (Number.isFinite(n)) out[key] = Math.min(hi, Math.max(lo, n));
  }
  return out;
}

/** Shapes untrusted editor input for rule_entries.dcs, by kind. */
export function cleanDcs(kind: string, v: unknown): Record<string, unknown> {
  const d = (v ?? {}) as Record<string, unknown>;
  if (kind === "damage") return d.impact === undefined || d.impact === "" ? {} : { impact: clampN(d.impact, 0, 10) };
  if (kind === "material") {
    const out: MaterialDcs = { res: numMap(d.res, -100, 100) };
    if (d.durability !== undefined && d.durability !== "") out.durability = clampN(d.durability, 1, 10000, 100);
    return out;
  }
  if (kind === "armor") {
    const layers: ArmorLayer[] = (Array.isArray(d.layers) ? d.layers.slice(0, 8) : []).map((l: Record<string, unknown>) => {
      const out: ArmorLayer = { id: cleanId(l?.id), name: String(l?.name ?? "").slice(0, 80), material: s80(l?.material), ar: clampN(l?.ar, 0, 10000) };
      const arBy = numMap(l?.arBy, 0, 10000);
      const resBy = numMap(l?.resBy, -100, 100);
      if (Object.keys(arBy).length) out.arBy = arBy;
      if (Object.keys(resBy).length) out.resBy = resBy;
      if (l?.durability !== undefined && l?.durability !== "" && l?.durability !== null) out.durability = clampN(l.durability, 1, 10000, 100);
      return out;
    });
    const out: ArmorDcs = { layers, coverage: numMap(d.coverage, 0, 100, ZONES) };
    if (d.evade !== undefined && d.evade !== "") out.evade = clampN(d.evade, -100, 100);
    if (d.rad !== undefined && d.rad !== "") out.rad = clampN(d.rad, 0, 100);
    if (d.chem !== undefined && d.chem !== "") out.chem = clampN(d.chem, 0, 100);
    return out;
  }
  if (kind === "weapon") {
    const out: WeaponDcs = {};
    if (d.pen !== undefined && d.pen !== "") out.pen = clampN(d.pen, 0, 100);
    if (d.penFlat !== undefined && d.penFlat !== "") out.penFlat = clampN(d.penFlat, 0, 10000);
    if (d.impact !== undefined && d.impact !== "") out.impact = clampN(d.impact, 0, 10);
    if (d.crit !== undefined && d.crit !== "") out.crit = clampN(d.crit, 0, 10);
    if (d.accuracy !== undefined && d.accuracy !== "") out.accuracy = clampN(d.accuracy, -100, 100);
    const tiles = (Array.isArray(d.tiles) ? d.tiles.slice(0, MAX_TILES) : []).map((x: unknown) => Math.round(clampN(x, 0, 100)));
    if (tiles.length) out.tiles = tiles;
    else {
      // Old weapons not yet switched to tiles keep their zones.
      const zones = (Array.isArray(d.zones) ? d.zones.slice(0, 12) : [])
        .map((z: Record<string, unknown>) => ({ to: Math.round(clampN(z?.to, 0, 100000) * 10) / 10, chance: Math.round(clampN(z?.chance, 0, 100)) }))
        .filter((z) => z.to > 0)
        .sort((a, b) => a.to - b.to);
      if (zones.length) out.zones = zones;
    }
    const parts = (Array.isArray(d.parts) ? d.parts.slice(0, 6) : [])
      .map((p: Record<string, unknown>) => ({ type: s80(p?.type), share: clampN(p?.share, 0, 100) }))
      .filter((p) => p.type && p.share > 0);
    if (parts.length) out.parts = parts;
    const m = (d.modes ?? {}) as Record<string, unknown>;
    if (d.modes && typeof d.modes === "object") {
      const modes: FireModes = {};
      if (m.single === false || m.single === "false") modes.single = false;
      for (const k of ["burst", "auto", "suppress"] as const) {
        const v = Math.round(clampN(m[k], 0, 200));
        if (v > 0) modes[k] = v;
      }
      if (Object.keys(modes).length) out.modes = modes;
    }
    if (d.fire && typeof d.fire === "object") {
      const f = d.fire as Record<string, unknown>;
      const fire: FireFlags = {};
      for (const k of ["semi", "bolt", "burst", "auto"] as const) if (f[k] === true || f[k] === "true") fire[k] = true;
      out.fire = fire;
    }
    if (d.recoil !== undefined && d.recoil !== "") out.recoil = clampN(d.recoil, 0, 100);
    if (isConditionKey(d.maxCond)) out.maxCond = d.maxCond;
    if (d.reliability !== undefined && d.reliability !== "") out.reliability = clampN(d.reliability, 0, 100);
    return out;
  }
  if (kind === "ammo") {
    const out: AmmoDcs = {};
    if (d.pen !== undefined && d.pen !== "") out.pen = clampN(d.pen, 0, 100);
    if (d.penFlat !== undefined && d.penFlat !== "") out.penFlat = clampN(d.penFlat, 0, 10000);
    if (d.impact !== undefined && d.impact !== "") out.impact = clampN(d.impact, 0, 10);
    const parts = (Array.isArray(d.parts) ? d.parts.slice(0, 6) : [])
      .map((p: Record<string, unknown>) => ({ type: s80(p?.type), share: clampN(p?.share, 0, 100) }))
      .filter((p) => p.type && p.share > 0);
    if (parts.length) out.parts = parts;
    const bands = (Array.isArray(d.bands) ? d.bands.slice(0, 8) : [])
      .map((b: Record<string, unknown>) => ({ to: Math.round(clampN(b?.to, 0, 100000) * 10) / 10, dice: String(b?.dice ?? "").replace(/\s+/g, "").slice(0, 20) }))
      .filter((b) => b.to > 0 && parseDice(b.dice))
      .sort((a, b) => a.to - b.to);
    if (bands.length) out.bands = bands;
    const fx = [...new Set((Array.isArray(d.effects) ? d.effects : []).map(String))].filter((x): x is AmmoEffect => (AMMO_EFFECTS as readonly string[]).includes(x));
    if (fx.length) out.effects = fx;
    const payload = String(d.payload ?? "").trim().slice(0, 300);
    if (payload) out.payload = payload;
    return out;
  }
  return {};
}

// ---------------------------------------------------------------------------
// A character's DCS state (public.character_dcs, migration 0015)
// ---------------------------------------------------------------------------
export type Injury = {
  id: string;
  zone: Zone | "body";
  type: string;
  severity: string;
  /** Bleeding Points per round. */
  bleed: number;
  effect: string;
  /** "active" | "treated" | "healed" | "permanent" */
  status: string;
  note: string;
  at: string;
};
export type ArmorState = { equipped: boolean; con: Partial<Record<Zone, Record<string, number>>> };
export type CharacterDcs = {
  /** null = full HP. */
  hp: number | null;
  /** null = the campaign's default. */
  hp_max: number | null;
  /** mind = current Verstand; null = full. Kept in tracks (jsonb), so no migration. */
  tracks: { blood: number; rad: number; chem: number; fatigue: number; infection: number; mind?: number | null; combat?: Combat };
  armor: Record<string, ArmorState>;
  injuries: Injury[];
};
export const EMPTY_STATE: CharacterDcs = { hp: null, hp_max: null, tracks: { blood: 0, rad: 0, chem: 0, fatigue: 0, infection: 0 }, armor: {}, injuries: [] };

export function cleanState(v: unknown): CharacterDcs {
  const s = (v ?? {}) as Partial<CharacterDcs>;
  const t = (s.tracks ?? {}) as Partial<CharacterDcs["tracks"]>;
  const armor: Record<string, ArmorState> = {};
  for (const [id, a] of Object.entries((s.armor ?? {}) as Record<string, Partial<ArmorState>>).slice(0, 60)) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) continue;
    const con: ArmorState["con"] = {};
    for (const z of ZONES) {
      const per = (a?.con ?? {})[z];
      if (!per) continue;
      const m: Record<string, number> = {};
      for (const [lid, x] of Object.entries(per).slice(0, 12)) m[cleanId(lid)] = Math.round(clampN(x, 0, 100, 100));
      con[z] = m;
    }
    armor[id] = { equipped: a?.equipped !== false, con };
  }
  const hpMax = s.hp_max === null || s.hp_max === undefined ? null : Math.round(clampN(s.hp_max, 1, 9999, 50));
  return {
    hp: s.hp === null || s.hp === undefined ? null : Math.round(clampN(s.hp, 0, 9999)),
    hp_max: hpMax,
    tracks: {
      blood: Math.round(clampN(t.blood, 0, 9999)),
      rad: Math.round(clampN(t.rad, 0, 99999)),
      chem: Math.round(clampN(t.chem, 0, 99999)),
      fatigue: Math.round(clampN(t.fatigue, 0, 5)),
      infection: Math.round(clampN(t.infection, 0, INFECTION.length - 1)),
      mind: t.mind === null || t.mind === undefined ? null : Math.round(clampN(t.mind, 0, 9999)),
      ...(t.combat ? { combat: cleanCombat(t.combat) } : {}),
    },
    armor,
    injuries: (Array.isArray(s.injuries) ? s.injuries.slice(0, 100) : []).map((i: Partial<Injury>) => ({
      id: cleanId(i?.id),
      zone: isZone(i?.zone) ? i!.zone! : "body",
      type: String(i?.type ?? "").slice(0, 120),
      severity: String(i?.severity ?? "").slice(0, 40),
      bleed: Math.round(clampN(i?.bleed, 0, 99)),
      effect: String(i?.effect ?? "").slice(0, 300),
      status: ["active", "treated", "healed", "permanent"].includes(String(i?.status)) ? String(i!.status) : "active",
      note: String(i?.note ?? "").slice(0, 1000),
      at: String(i?.at ?? "").slice(0, 40),
    })),
  };
}

/** Total bleeding per round from active injuries (DCS Injury 5.4). */
export const bleedRate = (s: CharacterDcs) => s.injuries.filter((i) => i.status === "active").reduce((a, i) => a + i.bleed, 0);

// ---------------------------------------------------------------------------
// Modifiers from perks, abilities and items (the rules engine's values)
// ---------------------------------------------------------------------------
/**
 * Names perks target with their bonuses ("+5 AR %"). English first, then
 * German. Type- and zone-specific ones put the type / zone in front:
 * "Ballistic RES %", "Head Coverage %".
 */
export const MOD_NAMES = {
  ar: ["AR %", "RS %"],
  res: ["RES %", "Widerstand %", "Resistenz %"],
  wear: ["CON loss %", "Zustandsverlust %"],
  coverage: ["Coverage %", "Abdeckung %"],
  evade: ["Evade", "Ausweichen"],
  accuracy: ["Accuracy", "Treffsicherheit", "Treffersicherheit"],
  agility: ["Agility", "Agilität"],
} as const;

/** Sheet values (e.g. Fertigkeiten) that set a character's maximum HP and mind. */
export const HP_MAX_NAMES = ["Lebenspunkte max", "HP max", "Hit points max"] as const;
export const MIND_MAX_NAMES = ["Verstand max", "Mind max"] as const;

export type DcsMods = {
  /** Extra effective AR in percent (Armor Training: +5). */
  ar: number;
  /** Extra resistance in percent, for every type and per type (by refKey). */
  res: number;
  resBy: Record<string, number>;
  /** Change of condition loss in percent (Field Engineer: −20). */
  wear: number;
  coverage: number;
  coverageBy: Partial<Record<Zone, number>>;
};
export const NO_MODS: DcsMods = { ar: 0, res: 0, resBy: {}, wear: 0, coverage: 0, coverageBy: {} };

/** Names of one damage type's resistance bonus: "Cut RES %", "Schnitt Widerstand %", "Schnittresistenz". */
export const resNames = (ty: string) => [`${ty} RES %`, `${ty} Widerstand %`, `${ty}resistenz`, `${ty}resistenz %`, `${ty} Resistenz %`];

/** Base values to add to a character so that perk bonuses on these names land somewhere. */
export function modBaseNames(typeNames: string[]): string[] {
  const out: string[] = [...MOD_NAMES.ar, ...MOD_NAMES.res, ...MOD_NAMES.wear, ...MOD_NAMES.coverage];
  for (const ty of typeNames) out.push(...resNames(ty));
  for (const z of ZONES) out.push(`${ZONE_INFO[z].label} Coverage %`);
  for (const z of ZONES) out.push(`${ZONE_DE[z]} Abdeckung %`);
  return out;
}
export const ZONE_DE: Record<Zone, string> = { head: "Kopf", chest: "Brust", abdomen: "Bauch", left_arm: "Linker Arm", right_arm: "Rechter Arm", left_leg: "Linkes Bein", right_leg: "Rechtes Bein" };

/** Reads the modifiers from a value getter (the rules engine's result). */
export function readMods(get: (name: string) => number | undefined, typeNames: string[]): DcsMods {
  const sum = (names: readonly string[]) => names.reduce((a, n) => a + (get(n) ?? 0), 0);
  const resBy: Record<string, number> = {};
  for (const ty of typeNames) {
    const v = resNames(ty).reduce((a, n) => a + (get(n) ?? 0), 0);
    if (v) resBy[refKey(ty)] = v;
  }
  const coverageBy: DcsMods["coverageBy"] = {};
  for (const z of ZONES) {
    const v = (get(`${ZONE_INFO[z].label} Coverage %`) ?? 0) + (get(`${ZONE_DE[z]} Abdeckung %`) ?? 0);
    if (v) coverageBy[z] = v;
  }
  return { ar: sum(MOD_NAMES.ar), res: sum(MOD_NAMES.res), resBy, wear: sum(MOD_NAMES.wear), coverage: sum(MOD_NAMES.coverage), coverageBy };
}

/**
 * One armour piece's own modifiers from tag bonuses ("+10 AR %" for equipped
 * armour tagged "Kevlar"): same names as readMods. Only + and − count here.
 */
export function gearMods(bonuses: { target: string; op: string; amount: number }[], typeNames: string[]): DcsMods | null {
  const by = new Map<string, number>();
  for (const b of bonuses) {
    if (b.op !== "+" && b.op !== "-") continue;
    const k = refKey(b.target);
    by.set(k, (by.get(k) ?? 0) + (b.op === "-" ? -b.amount : b.amount));
  }
  if (!by.size) return null;
  const m = readMods((n) => by.get(refKey(n)), typeNames);
  const any = m.ar || m.res || m.wear || m.coverage || Object.keys(m.resBy).length || Object.keys(m.coverageBy).length;
  return any ? m : null;
}

// ---------------------------------------------------------------------------
// Dice
// ---------------------------------------------------------------------------
export type Dice = { n: number; s: number; plus: number };
/** "3d8", "3W8+2", "2d6 - 1"; a plain number is a fixed amount. */
export function parseDice(src: string): Dice | null {
  const m = String(src ?? "").trim().toLowerCase().match(/^(\d{1,2})\s*[dw]\s*(\d{1,3})\s*(?:([+-])\s*(\d{1,3}))?$/);
  if (m) return { n: Number(m[1]), s: Number(m[2]), plus: m[3] ? (m[3] === "-" ? -1 : 1) * Number(m[4]) : 0 };
  const k = Number(String(src).replace(",", "."));
  return String(src).trim() && Number.isFinite(k) ? { n: 0, s: 0, plus: k } : null;
}
export const diceStats = (d: Dice) => ({ min: d.n + d.plus, avg: (d.n * (d.s + 1)) / 2 + d.plus, max: d.n * d.s + d.plus });
export const rollDie = (s: number) => 1 + Math.floor(Math.random() * s);
export function rollDice(d: Dice): { total: number; rolls: number[] } {
  const rolls = Array.from({ length: d.n }, () => rollDie(d.s));
  return { total: Math.max(0, rolls.reduce((a, b) => a + b, 0) + d.plus), rolls };
}

// ---------------------------------------------------------------------------
// The calculation
// ---------------------------------------------------------------------------
/** Conventional rounding, .5 up (Formula Sheet 4.5). */
export const roundHalfUp = (v: number) => Math.floor(v + 0.5 + 1e-9);
/** Trims float noise for display: 10.400000001 → 10.4. */
export const fmt = (v: number, digits = 3) => {
  const r = Math.round(v * 10 ** digits) / 10 ** digits;
  return Object.is(r, -0) ? "0" : String(r);
};

export function conditionFactor(con: number, curve: DcsSettings["curve"]): number {
  const c = Math.min(100, Math.max(0, con));
  if (curve === "linear") return c / 100;
  for (let i = 1; i < CONDITION_CURVE.length; i++) {
    const [x1, y1] = CONDITION_CURVE[i]!;
    const [x0, y0] = CONDITION_CURVE[i - 1]!;
    if (c <= x1) return y0 + ((c - x0) / (x1 - x0)) * (y1 - y0);
  }
  return 1;
}

/** One armour layer as the calculation sees it, for one hit zone. */
export type LayerIn = {
  id: string;
  name: string;
  material: string;
  /** Base AR per damage type key (refKey); "*" = every other type. */
  ar: Record<string, number>;
  /** Resistance as a decimal per damage type key. */
  res: Record<string, number>;
  durability: number;
  con: number;
};
export type ItemIn = {
  /** The armour entry's id. */
  id: string;
  name: string;
  /** Coverage in percent for this zone, modifiers included. */
  coverage: number;
  /** Whether the coverage check hit the protected part. */
  covered: boolean;
  layers: LayerIn[];
  /** This piece's own modifiers from tag bonuses (perks for "equipped gear with tag"). */
  mods?: DcsMods | null;
};
export type HitIn = {
  settings: DcsSettings;
  zone: Zone;
  /** Raw damage D_raw (the roll). */
  raw: number;
  /** Damage components: type key, type name, share 0–1, impact factor. */
  parts: { type: string; name: string; share: number; impact: number }[];
  /** P as a decimal, P_flat in AR points. */
  pen: number;
  penFlat: number;
  /** Critical multiplier, applied to D_raw when set (open decision). */
  critMult?: number;
  /** More multipliers on D_raw after the critical one (point blank, head, arm; see tactics.ts). */
  factors?: { title: string; factor: number }[];
  items: ItemIn[];
  mods: DcsMods;
  hpBefore: number;
  hpMax: number;
};

export type Step = {
  /** English; shown through t(). */
  title: string;
  /** The symbolic formula. */
  formula?: string;
  /** The formula with numbers in. */
  calc?: string;
  result?: string;
  note?: string;
  /** Indented under a component / layer. */
  sub?: boolean;
};

export type LayerWear = { itemId: string; itemName: string; layerId: string; layerName: string; before: number; loss: number; after: number };

export type HitOut = {
  steps: Step[];
  raw: number;
  final: number;
  preRound: number;
  absorbed: number;
  effectiveAr: number;
  penetrates: boolean;
  covered: boolean;
  hpAfter: number;
  wear: LayerWear[];
  /** Items that engaged, by id. */
  engaged: string[];
  grade: ReturnType<typeof injuryGrade>;
  thresholdHit: boolean;
  ip: number;
  ipSeverity: string | null;
  critCandidate: boolean;
};

/** Drops float noise (52.99999999999999 → 53) so rounding and ceil behave. */
const tidy = (v: number) => Math.round(v * 1e9) / 1e9;
const pct = (d: number) => `${fmt(d * 100, 1)}%`;
const arOf = (l: LayerIn, type: string) => l.ar[type] ?? l.ar["*"] ?? 0;
const resOf = (l: LayerIn, type: string) => l.res[type] ?? 0;

type StackRes = {
  layers: { item: ItemIn; layer: LayerIn; arCur: number }[];
  arCur: number; arEff0: number; arEff: number; absorbed: number; remaining: number; res: number; resArmor: number; pre: number;
  /** AR % from tag bonuses of the pieces, weighted by their AR. */
  itemAr: number;
  /** Whether any piece has its own resistance bonus for this type. */
  itemRes: boolean;
};
const itemResOf = (it: ItemIn, type: string) => ((it.mods?.res ?? 0) + (it.mods?.resBy[type] ?? 0)) / 100;
const layerRes = (l: { item: ItemIn; layer: LayerIn }, type: string) => resOf(l.layer, type) + itemResOf(l.item, type);

function runStack(items: ItemIn[], type: string, d: number, pen: number, penFlat: number, s: DcsSettings, mods: DcsMods): StackRes {
  const layers = items.flatMap((item) => item.layers.map((layer) => ({ item, layer, arCur: tidy(arOf(layer, type) * conditionFactor(layer.con, s.curve)) })));
  const arCur = tidy(layers.reduce((a, l) => a + l.arCur, 0));
  const arEff0 = tidy(Math.max(0, arCur * (1 - pen) - penFlat));
  const itemAr = tidy(arCur > 0 ? layers.reduce((a, l) => a + l.arCur * (l.item.mods?.ar ?? 0), 0) / arCur : 0);
  const arEff = tidy(arEff0 * (1 + (mods.ar + itemAr) / 100));
  const absorbed = Math.min(d, arEff);
  const remaining = tidy(Math.max(0, d - arEff));
  const resArmor = tidy(arCur > 0 ? layers.reduce((a, l) => a + l.arCur * layerRes(l, type), 0) / arCur : 0);
  const bonus = (mods.res + (mods.resBy[type] ?? 0)) / 100;
  const res = tidy(Math.min(s.resMax / 100, Math.max(s.resMin / 100, resArmor + bonus)));
  const itemRes = items.some((it) => itemResOf(it, type) !== 0);
  return { layers, arCur, arEff0, arEff, absorbed, remaining, res, resArmor, pre: tidy(remaining * (1 - res)), itemAr, itemRes };
}

/** Splits an integer total over weights; largest remainder, zero weight gets nothing. */
function split(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || sum <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).filter(([, i]) => weights[i]! > 0).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) { if (left <= 0) break; out[i]! += 1; left--; }
  return out;
}

/**
 * Works out one hit, step by step, following the Formula Sheet's order:
 * coverage → condition → penetration → flat absorption → resistance →
 * round once → HP → condition loss → injury checks.
 */
export function resolveHit(h: HitIn): HitOut {
  const s = h.settings;
  const steps: Step[] = [];
  const crit = h.critMult && h.critMult !== 1 ? h.critMult : 1;
  let raw = Math.max(0, h.raw * crit);
  if (crit !== 1) steps.push({ title: "Critical multiplier", formula: "D_raw × critical multiplier", calc: `${fmt(h.raw)} × ${fmt(crit)}`, result: fmt(raw) });
  for (const f of h.factors ?? []) {
    const before = raw;
    raw = Math.max(0, raw * f.factor);
    steps.push({ title: f.title, formula: "D_raw × multiplier", calc: `${fmt(before)} × ${fmt(f.factor)}`, result: fmt(raw) });
  }

  const parts = h.parts.length ? h.parts : [{ type: "*", name: "—", share: 1, impact: 1 }];
  const shareSum = parts.reduce((a, p) => a + p.share, 0) || 1;
  const comps = parts.map((p) => ({ ...p, share: p.share / shareSum }));

  // 1. Coverage
  for (const it of h.items) {
    steps.push({
      title: "Coverage check",
      formula: "covered if d100 ≤ coverage %",
      calc: `${it.name}: ${fmt(it.coverage, 1)}%`,
      result: it.covered ? "covered" : "not covered",
    });
  }
  const coveredItems = h.items.filter((i) => i.covered);
  const covered = coveredItems.length > 0;

  let pre = 0, absorbedAll = 0, arEffAll = 0;
  const engaged = new Set<string>();
  const absorbedByLayer = new Map<string, { item: ItemIn; layer: LayerIn; a: number; impact: number }>();

  if (!covered) {
    pre = raw;
    steps.push({ title: "No applicable armour", formula: "D_final = D_raw", calc: fmt(raw), result: fmt(raw), note: "No armour covers the hit: AR = 0 and RES = 0." });
  }

  for (const c of comps) {
    if (!covered) break;
    const d = raw * c.share;
    const pf = h.penFlat * c.share;
    const multi = comps.length > 1;
    if (multi) steps.push({ title: "Damage component", formula: "D = D_raw × share; P_flat × share", calc: `${c.name}: ${fmt(raw)} × ${pct(c.share)} · ${fmt(h.penFlat)} × ${pct(c.share)}`, result: `D ${fmt(d)}, P_flat ${fmt(pf)}` });

    // Which items protect: the best single one, or all of them stacked.
    let use = coveredItems;
    if (s.multi === "best" && coveredItems.length > 1) {
      const tries = coveredItems.map((it) => ({ it, r: runStack([it], c.type, d, h.pen, pf, s, h.mods) }));
      tries.sort((a, b) => a.r.pre - b.r.pre);
      use = [tries[0]!.it];
      steps.push({ title: "Best single item", sub: multi, note: "Several items cover this zone; the one that lets the least damage through applies.", result: tries[0]!.it.name });
    }
    const r = runStack(use, c.type, d, h.pen, pf, s, h.mods);
    for (const it of use) engaged.add(it.id);

    for (const l of r.layers) {
      steps.push({
        title: "Current armour rating",
        sub: true,
        formula: s.curve === "linear" ? "AR_current = AR_base × (CON / 100)" : "AR_current = AR_base × C_factor(CON)",
        calc: `${l.layer.name || l.item.name}: ${fmt(arOf(l.layer, c.type))} × ${fmt(conditionFactor(l.layer.con, s.curve), 4)} (CON ${l.layer.con})`,
        result: fmt(l.arCur),
      });
    }
    if (r.layers.length > 1) steps.push({ title: "Layers added", formula: "AR_current = Σ AR_layer", calc: r.layers.map((l) => fmt(l.arCur)).join(" + "), result: fmt(r.arCur) });
    steps.push({
      title: "Effective armour rating after penetration",
      formula: "AR_effective = max(0, AR_current × (1 − P) − P_flat)",
      calc: `max(0, ${fmt(r.arCur)} × (1 − ${fmt(h.pen)}) − ${fmt(pf)})`,
      result: fmt(r.arEff0),
    });
    if (h.mods.ar || r.itemAr) steps.push({ title: "Perk bonus to effective AR", formula: "AR_effective × (1 + AR %)", calc: `${fmt(r.arEff0)} × (1 + ${fmt((h.mods.ar + r.itemAr) / 100)})`, result: fmt(r.arEff), note: r.itemAr ? `AR % ${fmt(h.mods.ar)} + ${fmt(r.itemAr)} 🏷` : undefined });
    steps.push({ title: "Damage after flat absorption", formula: "D_remaining = max(0, D_raw − AR_effective)", calc: `max(0, ${fmt(d)} − ${fmt(r.arEff)})`, result: fmt(r.remaining) });
    if (r.layers.length > 1 || r.itemRes) {
      steps.push({
        title: "Weighted resistance of the layers",
        formula: "RES = Σ(AR_layer × RES_layer) / Σ AR_layer",
        calc: r.arCur > 0 ? `(${r.layers.map((l) => `${fmt(l.arCur)} × ${fmt(layerRes(l, c.type))}`).join(" + ")}) / ${fmt(r.arCur)}` : "Σ AR_layer = 0 → 0",
        result: fmt(r.resArmor, 4),
        note: r.itemRes ? "🏷 RES_layer includes the armour's tag bonus." : undefined,
      });
    }
    const bonus = (h.mods.res + (h.mods.resBy[c.type] ?? 0)) / 100;
    if (bonus) steps.push({ title: "Perk bonus to resistance", formula: "RES + RES % (limits " + `${s.resMin}% … ${s.resMax}%)`, calc: `${fmt(r.resArmor, 4)} + ${fmt(bonus, 4)}`, result: fmt(r.res, 4) });
    else if (r.res !== r.resArmor) steps.push({ title: "Resistance limit", formula: `${s.resMin}% ≤ RES ≤ ${s.resMax}%`, calc: fmt(r.resArmor, 4), result: fmt(r.res, 4) });
    steps.push({ title: "Damage after resistance", formula: "D_pre_round = D_remaining × (1 − RES)", calc: `${fmt(r.remaining)} × (1 − ${fmt(r.res, 4)})`, result: fmt(r.pre, 4) });

    pre += r.pre;
    absorbedAll += r.absorbed;
    arEffAll += r.arEff;
    for (const l of r.layers) {
      const k = `${l.item.id}:${l.layer.id}`;
      const a = r.arCur > 0 ? (r.absorbed * l.arCur) / r.arCur : 0;
      const prev = absorbedByLayer.get(k);
      absorbedByLayer.set(k, { item: l.item, layer: l.layer, a: (prev?.a ?? 0) + a, impact: Math.max(prev?.impact ?? 0, c.impact) });
    }
  }
  if (covered && comps.length > 1) steps.push({ title: "Components added", formula: "Σ D_pre_round", result: fmt(pre, 4) });

  const final = Math.max(0, roundHalfUp(pre));
  steps.push({ title: "Final damage", formula: "D_final = max(0, round_half_up(D_pre_round))", calc: `round_half_up(${fmt(pre, 4)})`, result: String(final) });
  const hpAfter = Math.max(0, h.hpBefore - final);
  steps.push({ title: "HP after the hit", formula: "HP_after = max(0, HP_before − D_final)", calc: `max(0, ${h.hpBefore} − ${final})`, result: String(hpAfter), note: `${fmt((final / Math.max(1, h.hpMax)) * 100, 1)}% · ${h.hpMax} HP` });

  // Condition loss
  const penetrates = covered && raw > arEffAll && final > 0;
  const wear: LayerWear[] = [];
  if (covered) {
    steps.push({ title: "Absorbed damage", formula: "A = min(D_raw, AR_effective)", calc: `min(${fmt(raw)}, ${fmt(arEffAll)})`, result: fmt(absorbedAll) });
    const wearOf = (it: ItemIn) => h.mods.wear + (it.mods?.wear ?? 0);
    if (s.wear === "simple") {
      // Per item: its share of A.
      for (const id of engaged) {
        const mine = [...absorbedByLayer.values()].filter((x) => x.item.id === id);
        const a = mine.reduce((acc, x) => acc + x.a, 0);
        const name = mine[0]?.item.name ?? id;
        const wearPct = mine[0] ? wearOf(mine[0].item) : h.mods.wear;
        const wearMod = 1 + wearPct / 100;
        let w = 0;
        if (a > 0) {
          const base = Math.ceil(a / 10 - 1e-9);
          const cand = base + (penetrates ? 1 : 0);
          const modded = wearPct ? Math.ceil(cand * wearMod - 1e-9) : cand;
          w = Math.max(0, Math.min(5, modded));
          steps.push({ title: "Base condition loss", sub: engaged.size > 1, formula: "W_base = ceil(A / 10)", calc: `${name}: ceil(${fmt(a)} / 10)`, result: String(base) });
          steps.push({ title: "Penetration bonus", sub: engaged.size > 1, formula: "+1 if the hit penetrates and D_final > 0", calc: penetrates ? `${fmt(raw)} > ${fmt(arEffAll)} and ${final} > 0` : "no", result: String(cand) });
          if (wearPct) steps.push({ title: "Perk change to condition loss", sub: true, formula: "ceil(W × (1 + CON loss %))", calc: `ceil(${cand} × ${fmt(wearMod)})`, result: String(modded) });
          steps.push({ title: "Condition loss (max 5)", sub: engaged.size > 1, formula: "W = min(5, W_candidate)", calc: `min(5, ${modded})`, result: String(w) });
        } else steps.push({ title: "Condition loss", calc: name, result: "0", note: "Nothing absorbed: no condition loss." });
        const parts = split(w, mine.map((x) => x.a));
        mine.forEach((x, i) => wear.push({ itemId: id, itemName: x.item.name, layerId: x.layer.id, layerName: x.layer.name, before: x.layer.con, loss: parts[i]!, after: Math.max(0, x.layer.con - parts[i]!) }));
      }
    } else {
      for (const x of absorbedByLayer.values()) {
        const raw0 = tidy((x.a * x.impact * (1 + h.pen)) / Math.max(1, x.layer.durability));
        const w0 = x.a > 0 ? Math.ceil(raw0 - 1e-9) : 0;
        const wearPct = wearOf(x.item);
        const wearMod = 1 + wearPct / 100;
        const w = wearPct && w0 ? Math.max(0, Math.ceil(w0 * wearMod - 1e-9)) : w0;
        steps.push({
          title: "Condition loss",
          sub: true,
          formula: "W = ceil(A × I × (1 + P) / DUR)",
          calc: `${x.layer.name || x.item.name}: ceil(${fmt(x.a)} × ${fmt(x.impact)} × (1 + ${fmt(h.pen)}) / ${fmt(x.layer.durability)})${wearPct ? ` × ${fmt(wearMod)}` : ""}`,
          result: String(w),
        });
        wear.push({ itemId: x.item.id, itemName: x.item.name, layerId: x.layer.id, layerName: x.layer.name, before: x.layer.con, loss: w, after: Math.max(0, x.layer.con - w) });
      }
    }
    for (const w of wear.filter((x) => x.loss > 0)) {
      steps.push({ title: "New armour condition", sub: true, formula: "CON_after = max(0, CON_before − W)", calc: `${w.layerName || w.itemName}: max(0, ${w.before} − ${w.loss})`, result: String(w.after) });
    }
  }

  // Injury checks
  const zi = ZONE_INFO[h.zone];
  const grade = injuryGrade(final);
  const thresholdHit = final >= zi.threshold;
  const ip = final / zi.tzone;
  const sev = ipSeverity(ip);
  steps.push({ title: "Injury grade", formula: "by D_final: 1–4 I, 5–9 II, 10–17 III, 18–24 IV, 25+ V", calc: String(final), result: grade?.grade ?? "—" });
  steps.push({ title: "Local injury check", formula: "D_final ≥ zone threshold", calc: `${final} ≥ ${zi.threshold}`, result: thresholdHit ? "check" : "no check" });
  steps.push({ title: "Injury points", formula: "IP = D_final / T_zone", calc: `${final} / ${zi.tzone}`, result: `${fmt(ip, 2)}${sev ? ` (${sev})` : ""}` });
  const critCandidate = final >= 20;

  return {
    steps, raw, final, preRound: pre, absorbed: absorbedAll, effectiveAr: arEffAll, penetrates, covered, hpAfter, wear,
    engaged: [...engaged], grade, thresholdHit, ip, ipSeverity: sev, critCandidate,
  };
}

// ---------------------------------------------------------------------------
// Helpers to build the calculation's input from the rules database
// ---------------------------------------------------------------------------
type EntryLike = { id: string; kind: string; name: string; ref: string; data: Record<string, string | number>; dcs?: Record<string, unknown> | null };

export type DcsCatalog = {
  types: { key: string; name: string; impact: number }[];
  materials: Map<string, { name: string; res: Record<string, number>; durability: number }>;
  armor: EntryLike[];
  weapons: EntryLike[];
  /** EP01 ballistics: ammunition entries. */
  ammo: EntryLike[];
};

/** Impact factors from the DCS spec 10.2, for types without their own. */
export const DEFAULT_IMPACT: Record<string, number> = {
  slashing: 0.5, piercing: 0.7, bludgeoning: 1.2, ballistic: 0.8, explosive: 1.5, thermal: 0.6, energy: 0.8, chemical: 0.5,
  hieb: 0.5, schnitt: 0.5, stich: 0.7, wucht: 1.2, ballistisch: 0.8, explosiv: 1.5, thermisch: 0.6, energie: 0.8, chemisch: 0.5,
};

export function catalog(entries: EntryLike[]): DcsCatalog {
  const types = entries.filter((e) => e.kind === "damage").map((e) => {
    const k = refKey(e.ref || e.name);
    const impact = Number((e.dcs as DamageDcs | null)?.impact);
    return { key: k, name: e.ref || e.name, impact: Number.isFinite(impact) && (e.dcs as DamageDcs)?.impact !== undefined ? impact : DEFAULT_IMPACT[k] ?? 1 };
  });
  const materials = new Map<string, { name: string; res: Record<string, number>; durability: number }>();
  for (const e of entries.filter((x) => x.kind === "material")) {
    const d = (e.dcs ?? {}) as MaterialDcs;
    const res: Record<string, number> = {};
    for (const [k, v] of Object.entries(d.res ?? {})) res[refKey(k)] = Number(v) / 100;
    const m = { name: e.ref || e.name, res, durability: Number(d.durability) || 100 };
    materials.set(refKey(e.ref || e.name), m);
    materials.set(refKey(e.name), m);
  }
  return { types, materials, armor: entries.filter((e) => e.kind === "armor"), weapons: entries.filter((e) => e.kind === "weapon"), ammo: entries.filter((e) => e.kind === "ammo") };
}

/** An armour entry's layers for the calculation (a plain old "Armor value" becomes one layer). */
export function armorLayers(e: EntryLike, cat: DcsCatalog, conOf: (layerId: string) => number): LayerIn[] {
  const d = (e.dcs ?? {}) as ArmorDcs;
  const layers = d.layers?.length ? d.layers : [{ id: "main", name: "", material: "", ar: Number(e.data?.armor) || 0 } as ArmorLayer];
  return layers.map((l) => {
    const mat = cat.materials.get(refKey(l.material || ""));
    const ar: Record<string, number> = { "*": Number(l.ar) || 0 };
    for (const [k, v] of Object.entries(l.arBy ?? {})) ar[refKey(k)] = Number(v) || 0;
    const res: Record<string, number> = { ...(mat?.res ?? {}) };
    for (const [k, v] of Object.entries(l.resBy ?? {})) res[refKey(k)] = Number(v) / 100;
    return { id: l.id, name: l.name || mat?.name || "", material: mat?.name ?? l.material ?? "", ar, res, durability: Number(l.durability) || mat?.durability || 100, con: conOf(l.id) };
  });
}

export function coverageOf(e: EntryLike, zone: Zone, mods: DcsMods, own?: DcsMods | null): number {
  const base = Number(((e.dcs ?? {}) as ArmorDcs).coverage?.[zone]) || 0;
  if (base <= 0) return 0;
  const extra = own ? own.coverage + (own.coverageBy[zone] ?? 0) : 0;
  return Math.min(100, Math.max(0, base + mods.coverage + (mods.coverageBy[zone] ?? 0) + extra));
}

/** A weapon's damage components, P (decimal) and P_flat. */
export function weaponProfile(e: EntryLike, cat: DcsCatalog) {
  const d = (e.dcs ?? {}) as WeaponDcs;
  const typeOf = typeIn(cat, d.impact);
  const parts = d.parts?.length
    ? d.parts.map((p) => ({ ...typeOf(p.type), share: p.share / 100 }))
    : [{ ...typeOf(String(e.data?.damage_type ?? "")), share: 1 }];
  return { dice: String(e.data?.damage ?? ""), parts, pen: (d.pen ?? 0) / 100, penFlat: d.penFlat ?? 0, crit: d.crit ?? 1, accuracy: d.accuracy ?? 0, zones: tilesToZones(weaponTiles(d).tiles) };
}

function typeIn(cat: DcsCatalog, impact?: number) {
  return (name: string) => {
    const k = refKey(name || "");
    const ty = cat.types.find((x) => x.key === k);
    return { type: k || "*", name: ty?.name ?? name ?? "—", impact: impact ?? ty?.impact ?? DEFAULT_IMPACT[k] ?? 1 };
  };
}

/**
 * EP01 ballistics: the damage profile of an ammunition (dice, damage parts,
 * P, P_flat, effects). With a distance and range bands the dice of the band
 * the target stands in count; beyond the last band its dice.
 */
export function ammoProfile(e: EntryLike, cat: DcsCatalog, distance: number | null = null) {
  const d = (e.dcs ?? {}) as AmmoDcs;
  const typeOf = typeIn(cat, d.impact);
  const parts = d.parts?.length
    ? d.parts.map((p) => ({ ...typeOf(p.type), share: p.share / 100 }))
    : [{ ...typeOf(String(e.data?.damage_type ?? "")), share: 1 }];
  const bands = d.bands ?? [];
  let dice = String(e.data?.damage ?? "");
  let band: AmmoBand | null = null;
  if (bands.length && distance !== null && Number.isFinite(distance)) {
    band = bands.find((b) => distance <= b.to) ?? bands.at(-1)!;
    dice = band.dice;
  }
  return { dice, baseDice: String(e.data?.damage ?? ""), band, bands, parts, pen: (d.pen ?? 0) / 100, penFlat: d.penFlat ?? 0, effects: d.effects ?? [], payload: d.payload ?? "" };
}
