// Checks the EP01 DCS calculation against the documents' worked examples: npm run test:dcs
/* eslint-disable @typescript-eslint/no-explicit-any */
import { cleanState, conditionFactor, DEFAULT_SETTINGS, NO_MODS, parseDice, diceStats, resolveHit, zoneForRoll, type HitIn, type ItemIn } from "@/modules/damage/dcs";
import { weaponHandling } from "@/modules/rules/weapons";
const eq = (a: any, b: any, m: string) => { if (a !== b) { console.log("FAIL", m, a, b); process.exitCode = 1; } else console.log("ok  ", m); };
const vest = (con: number, covered = true): ItemIn => ({ id: "v", name: "Vest", coverage: 90, covered, layers: [{ id: "main", name: "", material: "", ar: { "*": 8 }, res: { ballistic: 0.2 }, durability: 100, con }] });
const hit = (o: Partial<HitIn>): HitIn => ({ settings: DEFAULT_SETTINGS, zone: "chest", raw: 18, parts: [{ type: "ballistic", name: "Ballistic", share: 1, impact: 0.8 }], pen: 0.25, penFlat: 1, items: [vest(100)], mods: NO_MODS, hpBefore: 50, hpMax: 50, ...o });

// Formula Sheet 7: pristine vest
let r = resolveHit(hit({}));
eq(r.effectiveAr, 5, "AR_effective 5");
eq(r.final, 10, "D_final 10");
eq(r.hpAfter, 40, "HP 40");
eq(r.wear[0]?.loss, 2, "CON loss 2 (penetration bonus)");
eq(r.wear[0]?.after, 98, "CON 98");
eq(r.grade?.grade, "III — Severe", "grade III");
eq(r.thresholdHit, true, "chest threshold 10");
// Core 12.3: damaged vest
r = resolveHit(hit({ items: [vest(50)] }));
eq(r.final, 13, "damaged vest 13");
// Core 12.1: no armour heavy pistol 11
r = resolveHit(hit({ raw: 11, items: [] }));
eq(r.final, 11, "no armour 11"); eq(r.hpAfter, 39, "HP 39"); eq(r.wear.length, 0, "no wear");
// Not covered
r = resolveHit(hit({ items: [vest(100, false)] })); eq(r.final, 18, "uncovered = raw");
// Validation tests (Core 15.1)
r = resolveHit(hit({ items: [vest(0)] })); eq(r.effectiveAr, 0, "CON 0 → AR 0");
r = resolveHit(hit({ pen: 1 })); eq(r.effectiveAr, 0, "P=1 → AR 0");
r = resolveHit(hit({ penFlat: 50 })); eq(r.effectiveAr, 0, "P_flat > AR → 0");
r = resolveHit(hit({ raw: 0 })); eq(r.final, 0, "zero raw"); eq(r.wear[0]?.loss ?? 0, 0, "zero raw no wear");
r = resolveHit(hit({ raw: 4 })); eq(r.final, 0, "below armour 0"); eq(r.absorbed, 4, "absorbed = raw"); eq(r.wear[0]?.loss, 1, "absorbed, no penetration: 1");
r = resolveHit(hit({ raw: 99, hpBefore: 10 })); eq(r.hpAfter, 0, "HP floor 0");
// DCS spec 9 example (linear condition 90): 60 dmg, AR 100, P .3, flat 10, RES .25 → 5.25 → 5
const comp: ItemIn = { id: "c", name: "Composite", coverage: 100, covered: true, layers: [{ id: "a", name: "", material: "", ar: { "*": 100 }, res: { ballistic: 0.25 }, durability: 140, con: 90 }] };
r = resolveHit(hit({ raw: 60, pen: 0.3, penFlat: 10, items: [comp] }));
eq(r.effectiveAr, 53, "spec AR_eff 53"); eq(Math.round(r.preRound * 100) / 100, 5.25, "spec 5.25"); eq(r.final, 5, "spec final 5");
// Layers (20/60/20) with weighted RES
const layered: ItemIn = { id: "l", name: "Military composite vest", coverage: 100, covered: true, layers: [
  { id: "o", name: "Fabric", material: "", ar: { "*": 20 }, res: { ballistic: -0.2 }, durability: 40, con: 100 },
  { id: "p", name: "Ceramic", material: "", ar: { "*": 60 }, res: { ballistic: 0.4 }, durability: 100, con: 100 },
  { id: "i", name: "Padding", material: "", ar: { "*": 20 }, res: { ballistic: 0 }, durability: 40, con: 100 }] };
r = resolveHit(hit({ raw: 100, pen: 0, penFlat: 0, items: [layered] }));
// RES = (20*-0.2 + 60*0.4 + 0)/100 = 0.2 → remaining 0
eq(r.final, 0, "layers absorb all");
r = resolveHit(hit({ raw: 120, pen: 0, penFlat: 0, items: [layered] }));
eq(r.final, 16, "layers 20 × 0.8 = 16");
eq(r.wear.reduce((a, w) => a + w.loss, 0), 5, "simple wear capped 5, split over layers");
eq(r.wear.find((w) => w.layerId === "p")?.loss, 3, "ceramic takes the biggest share");
// Durability wear (DCS 10.1): A=53, I=.8, P=.3, DUR=140 → ceil(0.3937) = 1
r = resolveHit(hit({ raw: 60, pen: 0.3, penFlat: 10, items: [comp], settings: { ...DEFAULT_SETTINGS, wear: "durability" } }));
eq(r.wear[0]?.loss, 1, "durability wear 1");
// Condition curve
eq(conditionFactor(90, "curve"), 0.95, "curve 90"); eq(conditionFactor(55, "curve"), 0.75, "curve 55"); eq(conditionFactor(50, "linear"), 0.5, "linear 50");
// Best single item vs stack
const helmet = (ar: number, id: string): ItemIn => ({ id, name: id, coverage: 100, covered: true, layers: [{ id: "m", name: "", material: "", ar: { "*": ar }, res: {}, durability: 100, con: 100 }] });
r = resolveHit(hit({ raw: 20, pen: 0, penFlat: 0, items: [helmet(3, "a"), helmet(6, "b")] }));
eq(r.final, 14, "best single item"); eq(r.engaged.join(), "b", "engaged b");
r = resolveHit(hit({ raw: 20, pen: 0, penFlat: 0, items: [helmet(3, "a"), helmet(6, "b")], settings: { ...DEFAULT_SETTINGS, multi: "stack" } }));
eq(r.final, 11, "stacked");
// Perks: +10% AR, +10 ballistic RES, -20% CON loss
r = resolveHit(hit({ mods: { ar: 10, res: 0, resBy: { ballistic: 10 }, wear: -50, coverage: 0, coverageBy: {} } }));
// AR_eff 5.5 → 12.5 × 0.7 = 8.75 → 9; wear ceil(5.5/10)=1 +1 = 2 → ceil(2×0.5)=1
eq(r.final, 9, "perks final 9"); eq(r.wear[0]?.loss, 1, "perk wear 1");
// Mixed damage: 100 = 60 explosive + 40 ballistic, flat pen split
r = resolveHit(hit({ raw: 100, pen: 0, penFlat: 10, parts: [{ type: "explosive", name: "Explosive", share: 0.6, impact: 1.5 }, { type: "ballistic", name: "Ballistic", share: 0.4, impact: 0.8 }], items: [helmet(10, "x")] }));
// explosive: 60 - (10-6)=56; ballistic: 40 - (10-4) = 34 → 90
eq(r.final, 90, "mixed 90");
// Dice + zones
eq(diceStats(parseDice("4d8")!).avg, 18, "4d8 avg"); eq(parseDice("3W8+2")!.plus, 2, "3W8+2");
eq(zoneForRoll(10), "head", "d100 10 head"); eq(zoneForRoll(87), "left_leg", "87 left leg"); eq(zoneForRoll(88), "right_leg", "88 right leg");
// Gear weight: [Gewicht] and per place, usable in formulas
import { computeSheet, gearWeight } from "@/modules/rules/engine";
const G = (id: string, kind: string, weight: number) => ({ id, kind, name: id, ref: id, data: { weight }, formula: "", requires: "", effects: [], milestones: [], reqs: [], unlocks: [], modifier: "", tags: [], max_value: null } as any);
const gear = [G("vest", "armor", 4), G("rifle", "weapon", 3.5), G("ammo", "item", 0.25), G("perk", "perk", 9),
  { ...G("str", "attribute", 0), formula: "10" }, { ...G("load", "skill", 0), name: "Last", ref: "Last", formula: "[Gewicht] / ([str] * 2)" }];
const own = [{ entryId: "vest" }, { entryId: "rifle" }, { entryId: "ammo", qty: 8 }, { entryId: "perk" }];
const w = gearWeight(gear, own);
eq(w.all, 9.5, "weight total"); eq(w.worn, 4, "worn"); eq(w.hands, 3.5, "hands"); eq(w.pack, 2, "pack");
eq(gearWeight(gear, [{ entryId: "vest", where: "pack" as const }]).pack, 4, "armour in pack");
const rs = computeSheet({}, gear, own);
eq(rs.get("Gewicht")?.value, 9.5, "[Gewicht] in formulas"); eq(rs.get("Weight in backpack")?.value, 2, "English alias");
eq(rs.get("Last")?.value, 0.475, "formula using [Gewicht]");

// Mind (Verstand) is kept in tracks and survives cleaning.
{
  const s = cleanState({ tracks: { mind: 7.4 } });
  eq(s.tracks.mind, 7, "mind kept in tracks");
  eq(cleanState({}).tracks.mind, null, "mind missing = full (null)");
}

// A weapon's Fertigkeit: attack bonus and minimum to wield.
{
  const vals: Record<string, number> = { treffsicherheit: 2, pistolen: 4 };
  const get = (n: string) => vals[n.toLowerCase()];
  const h = weaponHandling({ data: { skill: "Pistolen", skill_min: 5 } }, get);
  eq(h.bonus, 6, "attack bonus = Treffsicherheit + skill");
  eq(h.ok, false, "below the minimum can't be wielded");
  eq(weaponHandling({ data: { skill: "Pistolen", skill_min: "4" } }, get).ok, true, "at the minimum is fine");
  eq(weaponHandling({ data: {} }, get).bonus, 2, "no skill: Treffsicherheit only");
}

// Tag bonuses on one armour piece, and German resistance names ("Schnittresistenz").
import { gearMods, readMods, coverageOf } from "@/modules/damage/dcs";
const tagMods = (m: Partial<typeof NO_MODS>) => ({ ...NO_MODS, ...m });
r = resolveHit(hit({ items: [{ ...vest(100), mods: tagMods({ resBy: { ballistic: 25 } }) }] }));
eq(r.final, 7, "tagged vest: +25% ballistic res → 13 × 0.55 = 7");
r = resolveHit(hit({ items: [{ ...vest(100), mods: tagMods({ ar: 20 }) }] }));
eq(r.effectiveAr, 6, "tagged vest: +20 AR % → 5 × 1.2 = 6");
r = resolveHit(hit({ items: [{ ...vest(100), mods: tagMods({ wear: -50 }) }] }));
eq(r.wear[0]?.loss, 1, "tagged vest: −50% CON loss → ceil(2 × 0.5) = 1");
eq(readMods((n) => (n === "Schnittresistenz" ? 25 : undefined), ["Schnitt"]).resBy["schnitt"], 25, "Schnittresistenz counts as Schnitt RES %");
eq(gearMods([{ target: "Schnittresistenz", op: "+", amount: 25 }, { target: "Treffsicherheit", op: "+", amount: 3 }], ["Schnitt"])?.resBy["schnitt"], 25, "gearMods picks resistance");
eq(gearMods([{ target: "Treffsicherheit", op: "+", amount: 3 }], ["Schnitt"]), null, "gearMods: nothing for armour");
eq(coverageOf({ dcs: { coverage: { chest: 80 } } } as any, "chest", NO_MODS, tagMods({ coverage: 10 })), 90, "tagged coverage +10");

// Attack by range: Treffersicherheit zones and dodge %.
import { catalog as catalogT, hitChance, makeTiles, makeZones, rangeOf, weaponProfile, weaponTiles, zoneAt, cleanDcs as cleanW, cleanSettings as cleanS } from "@/modules/damage/dcs";
{
  eq(hitChance(90, 30), 63, "90 % zone, 30 % dodge → 90 × (1 − 0.3) = 63");
  eq(hitChance(10, 30), 7, "10 % zone, 30 % dodge → 7");
  eq(hitChance(90, 0, 20), 100, "bonus capped at 100");
  eq(hitChance(50, 150), 0, "dodge capped at 100");
  const z = makeZones(30, 5, 90, 10);
  eq(z.map((x) => x.chance).join(","), "90,70,50,30,10", "5 zones from 90 to 10");
  eq(z.map((x) => x.to).join(","), "6,12,18,24,30", "evenly up to the range");
  eq(zoneAt(z, 0)?.zone.chance, 90, "right in front: 90");
  eq(zoneAt(z, 13)?.zone.chance, 50, "13 m: third zone");
  eq(zoneAt(z, 30)?.zone.chance, 10, "at the edge: 10");
  eq(zoneAt(z, 31), null, "beyond the range: out");
  eq(rangeOf("30 m"), 30, "range text"); eq(rangeOf(""), null, "no range");
  const w = cleanW("weapon", { zones: [{ to: 12, chance: 50 }, { to: 6, chance: 90 }, { to: 0, chance: 5 }] }) as { zones: { to: number }[] };
  eq(w.zones.map((x) => x.to).join(","), "6,12", "zones sorted, empty dropped");
  // Range in tiles: pistol range 3 → 90 / 75 / 50.
  eq(makeTiles(3).join(","), "90,75,50", "range 3 tiles: 90, 75, 50");
  eq(makeTiles(1).join(","), "90", "range 1 tile: 90");
  const pistol = { dcs: { tiles: [90, 75, 50] } } as any;
  const pz = weaponProfile(pistol, catalogT([])).zones;
  eq(zoneAt(pz, 1)?.zone.chance, 90, "tile 1: 90"); eq(zoneAt(pz, 2)?.zone.chance, 75, "tile 2: 75");
  eq(zoneAt(pz, 3)?.zone.chance, 50, "tile 3: 50"); eq(zoneAt(pz, 4), null, "tile 4: out of range");
  eq(zoneAt(pz, 0)?.zone.chance, 90, "same tile counts as tile 1");
  eq(hitChance(zoneAt(pz, 2)!.zone.chance, 20), 60, "tile 2 (75 %), dodge 20 % → 60");
  const old = weaponTiles({ zones: [{ to: 10, chance: 85 }, { to: 25, chance: 65 }, { to: 50, chance: 35 }] });
  eq(old.tiles.join(",") + (old.legacy ? " legacy" : ""), "85,65,35 legacy", "old metre zones: one tile each");
  const wt = cleanW("weapon", { tiles: [90, "75", 150, -5], zones: [{ to: 12, chance: 50 }] }) as { tiles: number[]; zones?: unknown };
  eq(wt.tiles.join(",") + (wt.zones ? " +zones" : ""), "90,75,100,0", "tiles clamped, old zones dropped");
  eq(cleanS({}).attack, "range", "default attack is the d100 by range"); eq(cleanS({ attack: "d20" }).attack, "d20", "old d20 mode kept");
}

// ---------------------------------------------------------------------------
// EP01 Ballistic Weapon & Ammunition System
// ---------------------------------------------------------------------------
import { ammoProfile, catalog, cleanDcs as cleanB } from "@/modules/damage/dcs";
import { ammoFits, calibers, cleanMag, isBallistic, reload, spend, unload } from "@/modules/rules/ammo";
import { fireModes, jamChance, resolveBullets, simulate } from "@/modules/damage/ballistics";
import { pieceWeight } from "@/modules/rules/gear";
{
  // 10.1: same rifle, two ammunition types, vest AR 8 / CON 100 / RES 0.20
  let b = resolveHit(hit({ raw: 18, pen: 0.25, penFlat: 1 }));
  eq(b.effectiveAr, 5, "10.1 standard: AR_eff 8 × .75 − 1 = 5"); eq(b.final, 10, "10.1 standard: 10");
  b = resolveHit(hit({ raw: 13, pen: 0.45, penFlat: 3 }));
  eq(Math.round(b.effectiveAr * 100) / 100, 1.4, "10.1 AP: AR_eff 1.4"); eq(b.final, 9, "10.1 AP: 9.28 → 9");
  // 10.3: unarmoured, 18 → HP 32
  b = resolveHit(hit({ raw: 18, items: [] }));
  eq(b.hpAfter, 32, "10.3 unarmoured: HP 50 → 32");

  const E = (id: string, kind: string, data: Record<string, string | number>, dcs: Record<string, unknown> = {}) => ({ id, kind, name: id, ref: id, data, dcs });
  const rifle = E("rifle", "weapon", { caliber: "Gewehr", magazine: 30, damage: "9d9" }, cleanB("weapon", { modes: { burst: 3, auto: 10 }, reliability: 97 }));
  const pistol = E("pistol", "weapon", { caliber: "Pistole / 9 mm" });
  const knife = E("knife", "weapon", { damage: "1d6" });
  const std = E("std", "ammo", { caliber: "gewehr", damage: "3d8", damage_type: "Ballistisch" }, cleanB("ammo", { pen: 25, penFlat: 1, effects: ["bleeding", "nonsense"] }));
  const buck = E("buck", "ammo", { caliber: "Schrot", damage: "4W8" }, cleanB("ammo", { bands: [{ to: 25, dice: "3W8" }, { to: 10, dice: "4W8" }, { to: 5, dice: "bad" }] }));
  const p9 = E("p9", "ammo", { caliber: "9 mm", damage: "2d6", weight: 0.01 });
  eq(calibers(pistol).join("|"), "Pistole|9 mm", "two calibres split on /");
  eq(calibers({ data: { caliber: "5,56" } }).join("|"), "5,56", "decimal comma is not a split");
  eq(isBallistic(rifle), true, "a weapon with a calibre is a gun"); eq(isBallistic(knife), false, "a knife is not");
  eq(ammoFits(rifle, std), true, "calibre matches any case"); eq(ammoFits(rifle, p9), false, "wrong calibre refused"); eq(ammoFits(pistol, p9), true, "second calibre fits");
  eq((cleanB("ammo", { effects: ["bleeding", "nonsense"] }) as { effects: string[] }).effects.join(), "bleeding", "unknown effects dropped");
  const cat = catalog([rifle, std, buck, p9, E("Ballistisch", "damage", {})]);
  eq(cat.ammo.length, 3, "catalog has the ammunition");
  const sp = ammoProfile(std, cat);
  eq(sp.dice, "3d8", "damage from the ammunition, not the gun's 9d9"); eq(sp.pen, 0.25, "P 25 % from the ammunition"); eq(sp.penFlat, 1, "P_flat 1");
  eq(ammoProfile(buck, cat, 3).dice, "4W8", "buckshot close 4d8"); eq(ammoProfile(buck, cat, 20).dice, "3W8", "medium 3d8");
  eq(ammoProfile(buck, cat, 99).dice, "3W8", "beyond the last band: its dice"); eq(ammoProfile(buck, cat, null).dice, "4W8", "no distance: base dice");
  eq(fireModes(rifle).map((m) => `${m.mode}:${m.rounds}`).join(","), "single:1,burst:5,auto:30", "older rifle: Semi, Burst 5, Automatic = full magazine (30)");
  eq(fireModes(knife).map((m) => m.mode).join(), "single", "melee: single only");

  // Inventory: load, top up, switch, unload, fire
  const byId = new Map([rifle, std, p9, E("std2", "ammo", { caliber: "Gewehr", damage: "2d10" })].map((e) => [e.id, e]));
  let inv: any[] = [{ entryId: "rifle", uid: "g1", slot: "hand_r" }, { entryId: "std", uid: "a1", qty: 20 }, { entryId: "std", uid: "a2", qty: 25 }, { entryId: "std2", uid: "a3", qty: 5 }];
  inv = reload(inv, "g1", "std", byId).owned;
  eq(inv.find((o) => o.uid === "g1").mag.n, 30, "load fills to the magazine size");
  eq(inv.filter((o) => o.entryId === "std").reduce((a, o) => a + (o.qty ?? 1), 0), 15, "45 − 30 = 15 left in the inventory");
  eq(inv.some((o) => o.uid === "a1"), false, "an emptied stack goes");
  inv = spend(inv, "g1", 3); eq(inv.find((o) => o.uid === "g1").mag.n, 27, "a burst takes 3");
  inv = reload(inv, "g1", "std", byId).owned; eq(inv.find((o) => o.uid === "g1").mag.n, 30, "top up to 30");
  eq(inv.filter((o) => o.entryId === "std").reduce((a, o) => a + (o.qty ?? 1), 0), 12, "top up took 3");
  inv = reload(inv, "g1", "std2", byId).owned;
  eq(inv.find((o) => o.uid === "g1").mag.entryId, "std2", "switching ammunition"); eq(inv.find((o) => o.uid === "g1").mag.n, 5, "only 5 of the other kind");
  eq(inv.filter((o) => o.entryId === "std").reduce((a, o) => a + (o.qty ?? 1), 0), 42, "the old rounds went back (12 + 30)");
  eq(reload(inv, "g1", "p9", byId).error, "fit", "incompatible ammunition is refused");
  inv = unload(inv, "g1"); eq(inv.find((o) => o.uid === "g1").mag, undefined, "unloaded");
  eq(inv.filter((o) => o.entryId === "std2").reduce((a, o) => a + (o.qty ?? 1), 0), 5, "unloaded rounds back in the inventory");
  eq(spend([{ entryId: "rifle", uid: "g", mag: { entryId: "std", n: 2 } }], "g", 10)[0]!.mag!.n, 0, "never below 0");
  eq(cleanMag(rifle, { entryId: "std", n: 99 }, byId)?.n, 30, "magazine capped at its size");
  eq(cleanMag(rifle, { entryId: "p9", n: 5 }, byId), undefined, "wrong ammunition can't be saved");
  eq(pieceWeight({ entryId: "pistol", uid: "x", mag: { entryId: "p9", n: 10 } }, new Map([["pistol", pistol], ["p9", p9]]) as any), 0.1, "loaded rounds weigh");

  // Bullets: one d100 each, recoil 10 per follow-up shot, at most maxHits
  let s = resolveBullets({ attack: "range", rolls: [50, 50, 50], maxHits: 5, recoil: 10, zoneChance: 90, dodge: 30 });
  eq(s.bullets.map((x) => x.chance).join(","), "63,56,49", "chances 90/80/70 × 0.7");
  eq(s.hits, 2, "50 hits 63 and 56, not 49");
  s = resolveBullets({ attack: "range", rolls: [1, 1, 1, 1], maxHits: 2, recoil: 0, zoneChance: 90, dodge: 0 });
  eq(s.hits, 2, "hits capped at the maximum"); eq(s.bullets[3]!.capped, true, "the rest marked capped");
  s = resolveBullets({ attack: "d20", rolls: [12, 12], maxHits: 5, recoil: 10, accuracy: 2, evade: 13 });
  eq(s.bullets.map((x) => x.total).join(","), "14,12", "d20: −2 per follow-up shot (recoil 10 / 5)"); eq(s.hits, 1, "d20 second bullet misses");
  eq(jamChance(rifle, null), 3, "no durability: 100 − 97 = 3 %"); eq(jamChance(rifle, 60), 15, "60 % = Verschlissen: 15 %, reliability no longer counts"); eq(jamChance(knife, 10), 0, "no jams for melee");
  eq(cleanS({}).maxHits, 5, "default 5 hits per burst"); eq(cleanS({}).jam, true, "jamming on by default"); eq(cleanS({ jam: false }).jam, false, "jamming off");

  // Simulator: no armour, always hits → final = raw, 3d8 averages 13.5
  const out = simulate({ cat, settings: DEFAULT_SETTINGS, weapon: rifle, ammo: std, armor: [], distance: null, zoneChance: 100, dodge: 0, bonus: 0, hpMax: 50, trials: 20000 });
  eq(out.hitPct, 100, "sim: no zones, 100 % chance");
  eq(Math.abs(out.avgFinal - 13.5) < 0.3, true, `sim: 3d8 average ≈ 13.5 (${out.avgFinal})`);
  eq(out.zeroPct, 0, "sim: unarmoured never 0");
}

// Cover, flanking, aimed shots, point blank, head/arm/leg (thread "Let skill steps replace earlier steps", 2026-12-18).
import { damageFactors, hitPenalty, isPointBlank, reflexSave, zoneEffect } from "@/modules/damage/tactics";
import { cleanSettings } from "@/modules/damage/dcs";
const S0 = DEFAULT_SETTINGS;
const pen = (cover: any, flanked = false, aimed = false) => hitPenalty(S0, { cover, flanked, aimed }).total;
eq(hitChance(65, 0, -pen("low")), 50, "low cover: 65 → 50");
eq(hitChance(65, 0, -pen("full")), 35, "full cover: 65 → 35");
eq(hitChance(65, 0, -pen("full", true)), 65, "flanked: cover gives nothing");
eq(hitChance(65, 0, -pen("none", false, true)), 40, "aimed: −25");
eq(hitChance(65, 0, -pen("low", false, true)), 25, "low cover + aimed: −40");
eq(isPointBlank(S0, true, 0), true, "point blank: tile 1");
eq(isPointBlank(S0, true, 1), true, "point blank: tile 2");
eq(isPointBlank(S0, true, 2), false, "tile 3: not point blank");
eq(isPointBlank(S0, false, 0), false, "point blank: guns only");
eq(JSON.stringify(damageFactors(S0, "head", true).map((f) => f.factor)), "[2]", "head + point blank: ×2, not ×4");
eq(JSON.stringify(damageFactors(S0, "left_arm", true).map((f) => f.factor)), "[2,0.5]", "arm at point blank: ×2 then ×½");
eq(damageFactors(S0, "left_leg", false).length, 0, "leg: no damage change");
eq(zoneEffect("right_leg"), "leg", "leg effect");
eq(reflexSave(12, 16, 15), true, "d20 12 + mod(16)=3 ≥ 15 keeps the weapon");
eq(reflexSave(11, 16, 15), false, "d20 11 + 3 < 15 drops it");
eq(reflexSave(16, 9, 15), true, "Reflex 9: mod −1 (rounded down), 16 − 1 ≥ 15");
eq(reflexSave(15, 9, 15), false, "Reflex 9: 15 − 1 < 15");
r = resolveHit(hit({ raw: 10, items: [], factors: [{ title: "Head hit", factor: 2 }] }));
eq(r.raw, 20, "head hit doubles D_raw");
eq(cleanSettings({ armMult: "0,5", coverLow: 20 }).armMult, 0.5, "settings: decimal comma");
eq(cleanSettings({}).coverFull, 30, "settings: defaults for old campaigns");

// Fire modes, battle turns, forced reload (2026-12-20).
import { fireBlock, turnOf, cleanCombat } from "@/modules/damage/combat";
import { autoReload, fillAllGuns } from "@/modules/rules/ammo";
{
  const W = (id: string, data: any, dcs: any = {}, tags: string[] = []) => ({ id, kind: "weapon", name: id, ref: id, data, dcs, tags });
  const bolt = W("bolt", { caliber: "Gewehr", magazine: 5 }, { fire: { bolt: true } });
  const tagged = W("ak", { caliber: "Gewehr", magazine: 30 }, {}, ["Semi", "automatic"]);
  eq(fireModes(bolt).map((m) => `${m.mode}:${m.rounds}:${!!m.bolt}`).join(), "single:1:true", "Bolt: one round, needs cycling");
  eq(fireModes(tagged).map((m) => `${m.mode}:${m.rounds}:${m.penalty}`).join(), "single:1:0,auto:30:50", "tags Semi + Automatic work like the boxes");
  eq(fireModes(W("x", { caliber: "G" }, { fire: { semi: true, burst: true } })).map((m) => `${m.mode}:${m.rounds}:${m.penalty}`).join(), "single:1:0,burst:5:30", "Burst: 5 rounds, −30 %");
  // Multipliers: Automatic takes the highest with head / point blank; Burst stacks.
  const f = (z: any, pb: boolean, m: any) => damageFactors(S0, z, pb, m).map((x) => x.factor).join("*");
  eq(f("head", false, "auto"), "3.5", "Auto head shot: ×3.5 (highest)");
  eq(f("chest", true, "auto"), "3.5", "Auto point blank: ×3.5");
  eq(f("head", false, "burst"), "2*1.5", "Burst head shot: ×2 × 1.5");
  eq(f("chest", false, "burst"), "1.5", "Burst: ×1.5");
  eq(f("left_arm", false, "auto"), "3.5*0.5", "Auto arm: ×3.5 then ×½");
  eq(hitChance(65, 0, -(pen("low") + S0.autoPenalty)), 0, "Auto + low cover: 65 − 65 = 0");
  // Turns
  const B = { active: true, round: 3, id: "b1" };
  eq(turnOf(undefined, B, S0).ap, 2, "new battle: 2 actions");
  eq(turnOf(cleanCombat({ battle: "b1", round: 3, ap: 0, move: 0, cycle: ["g"] }), B, S0).ap, 0, "same round: spent stays spent");
  const nx = turnOf(cleanCombat({ battle: "b1", round: 2, ap: 0, move: 0, cycle: ["g"] }), B, S0);
  eq(`${nx.ap}/${nx.move}/${nx.cycle.join()}`, "2/1/g", "next round: points back, the bolt still needs cycling");
  eq(turnOf(cleanCombat({ battle: "old", round: 3, ap: 0, cycle: ["g"] }), B, S0).cycle.length, 0, "new battle: fresh");
  const G = (n: number, cap = 30, b = false, cycle = false) => ({ n, cap, bolt: b, cycle });
  eq(fireBlock({ battle: true, ap: 0, gun: G(10), rounds: 1, needsFull: false }), "no-ap", "no action left");
  eq(fireBlock({ battle: true, ap: 1, gun: G(4, 5, true, true), rounds: 1, needsFull: false }), "cycle", "bolt fired: Repetieren first");
  eq(fireBlock({ battle: true, ap: 2, gun: G(0), rounds: 1, needsFull: false }), "reload", "empty: Nachladen first (also when it emptied last round)");
  eq(fireBlock({ battle: true, ap: 2, gun: G(4), rounds: 5, needsFull: false }), "reload", "Burst with 4 rounds: Nachladen");
  eq(fireBlock({ battle: true, ap: 2, gun: G(29), rounds: 30, needsFull: true }), "full", "Automatic needs a full magazine");
  eq(fireBlock({ battle: true, ap: 2, gun: G(30), rounds: 30, needsFull: true }), null, "full magazine: Automatic fires");
  eq(fireBlock({ battle: false, ap: 0, gun: G(1), rounds: 1, needsFull: false }), null, "outside a battle: no actions counted");
  // Nachladen without picking: same ammunition first, then another that fits.
  const R = W("r", { caliber: "Gewehr", magazine: 10 }, { fire: { semi: true } });
  const A = (id: string) => ({ id, kind: "ammo", name: id, ref: id, data: { caliber: "Gewehr" } });
  const by = new Map<string, any>([["r", R], ["fmj", A("fmj")], ["ap", A("ap")]]);
  let o: any[] = [{ entryId: "r", uid: "g", slot: "hand_r", mag: { entryId: "fmj", n: 2 } }, { entryId: "ap", uid: "x", qty: 20 }, { entryId: "fmj", uid: "y", qty: 3 }];
  let rr = autoReload(o, "g", by as any);
  eq(`${rr.ammoId}:${rr.owned.find((x) => x.uid === "g")!.mag!.n}:${rr.loaded}`, "fmj:5:3", "same ammunition first (2 + 3 left)");
  o = spend(rr.owned, "g", 5);
  rr = autoReload(o, "g", by as any);
  eq(`${rr.ammoId}:${rr.owned.find((x) => x.uid === "g")!.mag!.n}`, "ap:10", "used up: swaps to the other fitting ammunition");
  eq(rr.owned.filter((x) => x.entryId === "ap").reduce((a, x) => a + (x.qty ?? 1), 0), 10, "the rounds come out of the inventory");
  const filled = fillAllGuns([{ entryId: "r", uid: "g" }, { entryId: "fmj", uid: "y", qty: 50 }] as any, by as any);
  eq(filled.find((x) => x.uid === "g")!.mag!.n, 10, "battle start/end: magazines fill from the inventory");
}

// Condition of guns (Michael, 2026-12-23)
{
  const { conditionOf } = await import("@/modules/rules/condition");
  const { gunCondition, wearGun } = await import("@/modules/rules/ammo");
  const { durabilityOf } = await import("@/modules/rules/gear");
  eq([100, 91, 90, 71, 70, 61, 60, 51, 50, 31, 30, 11, 10, 0].map((p) => conditionOf(p).key).join(), "new,new,proven,proven,used,used,worn,worn,heavy,heavy,rusty,rusty,unusable,unusable", "a shared edge is the worse step");
  eq([100, 90, 70, 60, 50, 30, 10].map((p) => `${conditionOf(p).accuracy}/${conditionOf(p).jam}`).join(), "5/1,2/5,1/10,-2/15,-4/25,-5/50,-5/90", "Treffsicherheit / jam per step");
  const g = (data: object, dcs: object = {}) => ({ id: "g", kind: "weapon", data: { caliber: "G", ...data }, dcs: cleanB("weapon", dcs) }) as any;
  eq(gunCondition({}, g({})), null, "no durability: no scale");
  eq(gunCondition({}, { ...g({ durability: 100 }), data: { durability: 100 } }), null, "melee: no scale");
  eq((cleanB("weapon", { maxCond: "nonsense" } as any) as any).maxCond, undefined, "unknown condition dropped");
  const used = g({ durability: 200 }, { maxCond: "used" });
  eq(durabilityOf({}, used)!.now, 140, "found as Benutzt: starts at 70 %");
  eq(durabilityOf({ dur: 200 }, used)!.pct, 70, "repairs stop at the best condition");
  eq(gunCondition({}, g({}, { maxCond: "rusty" }))!.key, "rusty", "picked condition without a durability number counts out of 100");
  const w = wearGun([{ entryId: "g", uid: "a" }, { entryId: "g", uid: "b" }], "a", used, 30, 1);
  eq(w[0]!.dur, 134, "30 rounds cost 3 % of the maximum"); eq(w[1]!.dur, undefined, "only the gun that fired");
  eq(wearGun([{ entryId: "g", uid: "a", dur: 1 }], "a", used, 200, 1)[0]!.dur, 0, "never below 0");
  eq(wearGun([{ entryId: "g", uid: "a" }], "a", used, 30, 0)[0]!.dur, undefined, "0 = no wear");
}
