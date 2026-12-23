// Checks for the formula language and the rules engine: npm run test:rules
/* eslint-disable @typescript-eslint/no-explicit-any */
import { trimBox } from "../src/lib/trim-box";
import { weaponClass } from "../src/modules/rules/weapon-classes";
import { calc, checkFormula } from "@/lib/formula";
import { computeSheet } from "@/modules/rules/engine";
const S = { get: (n: string) => ({ "agilität": 14, "körperkraft mod": 2, revolver: 12, level: 3 } as any)[n.toLowerCase()] };
const eq = (a: any, b: any, m: string) => { if (a !== b) { console.log("FAIL", m, a, b); process.exitCode = 1; } else console.log("ok  ", m); };
eq(calc("=ROUNDDOWN(([Agilität] + [KÖRPERKRAFT MOD] -10)/2)", S), 3, "cso rounddown");
eq(calc("={ROUNDDOWN((#Agilität + [Körperkraft Mod] - 10)/2)}", S), 3, "braces");
eq(calc("if([Revolver] >= 10, 5, 0)", S), 5, "if");
eq(calc("wenn(Revolver < 10; 5; 0)", S), 0, "wenn ;");
eq(calc("switch(Level, 1, 10, 3, 30, 99)", S), 30, "switch");
eq(calc("max(1, 2*3, -4) + min(2,1)", S), 7, "max min");
eq(calc("2 + 3 * 4 ^ 2", S), 50, "prec");
eq(calc("-2 ^ 2", S), -4, "unary pow");
eq(calc("Level >= 3 and Revolver > 20 or 1", S), 1, "and/or");
eq(calc("5 / 0", S), 0, "div0");
eq(calc("round(7/3, 2)", S), 2.33, "round digits");
eq(checkFormula("max(1,", ()=>true).ok, false, "bad");
eq(JSON.stringify((checkFormula("[Foo] + 1", (n)=>n!=="Foo") as any).unknown), '["Foo"]', "unknown");
eq(checkFormula("eval(1)").ok, false, "no eval fn");
const E = (o: any) => ({ id: o.id, kind: "skill", name: o.name, ref: o.ref ?? o.name, formula: "", requires: "", effects: [], milestones: [], max_value: 20, ...o });
const entries = [
  E({ id: "rev", name: "Revolver", formula: "5", milestones: [{ id: "m1", at: 10, title: "Quickdraw", text: "", unlock: "qd", effect: null }, { id: "m2", at: 15, title: "x", text: "", unlock: null, effect: { id: "e", target: "Armor", op: "+", formula: "1" } }] }),
  E({ id: "cow", kind: "ability", name: "Cowboy", effects: [{ id: "a", target: "Revolver", op: "+", formula: "5" }] }),
  E({ id: "qd", kind: "ability", name: "Quickdraw", effects: [{ id: "b", target: "Initiative", op: "+", formula: "if([Revolver]>=10, 2, 0)" }] }),
  E({ id: "init", name: "Initiative", formula: "[Dexterity Mod]" }),
  E({ id: "loop", name: "Loop", formula: "[Loop2]" }), E({ id: "loop2", name: "Loop2", formula: "[Loop]+1" }),
  E({ id: "sniper", kind: "ability", name: "Sniper", requires: "[Revolver] >= 18", effects: [{ id: "c", target: "Armor", op: "+", formula: "100" }] }),
];
let r = computeSheet({ "Dexterity Mod": 3, Armor: 12 }, entries as any, []);
eq(r.get("Revolver")!.value, 5, "skill base 5");
eq(r.owned.has("qd"), false, "not unlocked");
r = computeSheet({ "Dexterity Mod": 3, Armor: 12 }, entries as any, [{ entryId: "cow" }, { entryId: "sniper" }]);
eq(r.get("Revolver")!.value, 10, "cowboy +5 -> 10");
eq(r.owned.has("qd"), true, "milestone unlocks quickdraw");
eq(r.get("initiative")!.value, 5, "quickdraw effect");
eq(r.get("Armor")!.value, 12, "sniper blocked, m2 not reached");
eq(r.blocked.has("sniper"), true, "blocked");
r = computeSheet({ "Dexterity Mod": 3, Armor: 12 }, entries as any, [{ entryId: "cow" }, { entryId: "rev", points: 5 }]);
eq(r.get("Revolver")!.value, 15, "points");
eq(r.get("Armor")!.value, 13, "m2 effect");
eq(JSON.stringify(computeSheet({ "Dexterity Mod": 1 }, entries as any, []).problems), JSON.stringify([`"Loop" depends on itself`]), "loop reported");

// The GM's own attributes and skills (CSO-style): start values, modifiers, bonuses.
import { characterBase } from "@/modules/rules/base-values";
import { cleanLayout } from "@/modules/characters/templates";
const L = cleanLayout({ blocks: [
  { id: "st", kind: "stats", title: "Attribute", mod: "rounddown(([Wert] - 10) / 2)", fields: [{ id: "agi", label: "Agilität", type: "number", base: 10 }, { id: "kk", label: "Körperkraft", type: "number", base: 10 }] },
  { id: "sk", kind: "skilllist", title: "Fertigkeiten", bonuses: [{ id: "tr", name: "Trainiert", op: "+", value: 4 }, { id: "ex", name: "Experte", op: "+", value: 6 }],
    fields: [{ id: "akro", label: "Akrobatik", type: "number", formula: "ROUNDDOWN(([Agilität] + [Körperkraft Mod] - 10) / 2)" }, { id: "hand", label: "Handwerk", type: "number", base: 2 }] },
], formulas: [{ name: "Halbe Summe", formula: "rounddown(([Agilität] + [Körperkraft]) / 2)" }, { name: "", formula: "x" }] });
eq(L.formulas?.length, 1, "saved formulas cleaned");
const hero = (sd: any) => computeSheet(characterBase({ abilities: {}, level: 1, sheet_data: sd } as any, L), [], []);
eq(hero({}).get("Agilität")!.value, 10, "start value");
eq(hero({ agi: 16 }).get("Agilität Mod")!.value, 3, "typed value + mod");
eq(hero({ agi: 16, kk: 14 }).get("Akrobatik")!.value, 4, "skill formula with mod");
eq(hero({ agi: 16, kk: 14, "akro.bonus": "tr" }).get("Akrobatik")!.value, 8, "bonus on formula");
eq(hero({ "hand.bonus": "ex" }).get("Handwerk")!.value, 8, "bonus on number");
eq(hero({ "hand.bonus": "nope" }).get("Handwerk")!.value, 2, "unknown bonus ignored");

// Four groups: attributes → skills, perks with requirements, abilities unlocked by perks.
const G = [
  E({ id: "str", kind: "attribute", name: "Stärke", formula: "10", modifier: "rounddown(([Wert] - 10) / 2)" }),
  E({ id: "ath", name: "Athletik", formula: "[Stärke Mod]" }),
  E({ id: "p1", kind: "perk", name: "Athlet", reqs: [{ id: "r", ref: "Stärke", min: 13 }, { id: "r2", ref: "Athletik", min: 1 }], effects: [{ id: "x", target: "Athletik", op: "+", formula: "2" }], unlocks: ["ab"] }),
  E({ id: "ab", kind: "ability", name: "Kraftakt" }),
  E({ id: "p2", kind: "perk", name: "Nur stark", requires: "[Stärke] >= 20", unlocks: ["ab2"] }),
  E({ id: "ab2", kind: "ability", name: "Nie" }),
];
let g = computeSheet({ "Stärke": 8, "Stärke Mod": -1 }, G as any, []);
eq(g.get("Stärke")!.value, 10, "attribute replaces the 5e column");
eq(g.get("Stärke Mod")!.value, 0, "attribute modifier replaces the 5e mod");
eq(g.meets(G[2] as any).ok, false, "perk needs Stärke 13");
eq(g.meets(G[2] as any).missing.map((m: any) => m.ref).join(","), "Stärke,Athletik", "both requirements missing");
g = computeSheet({}, G as any, [{ entryId: "str", points: 4 }]);
eq(g.get("Stärke")!.value, 14, "attribute points");
eq(g.get("Athletik")!.value, 2, "attribute raises skill");
eq(g.meets(G[2] as any).ok, true, "perk can be picked");
g = computeSheet({}, G as any, [{ entryId: "str", points: 4 }, { entryId: "p1" }, { entryId: "p2" }]);
eq(g.get("Athletik")!.value, 4, "perk raises skill");
eq(g.owned.has("ab"), true, "perk unlocks ability");
eq(g.owned.has("ab2"), false, "blocked perk unlocks nothing");

// A step's effect on its own skill is a check bonus: only the highest step reached counts, the value stays.
const step = (id: string, at: number, op: string, formula: string) => ({ id, at, title: id, text: "", effect: { id: id + "e", target: "Geschick", op, formula } });
const Ck = [E({ id: "ge", name: "Geschick", formula: "[Basis]", max_value: 50, milestones: [step("Ungeübt", 0, "-", "3"), step("Anfänger", 5, "-", "1"), { id: "Erfahren", at: 20, title: "Erfahren", text: "" }, step("Legende", 50, "+", "6")] })];
const ck = (b: number) => computeSheet({ Basis: b }, Ck as any, []).get("Geschick")!;
eq(ck(2).check?.amount, -3, "check: Ungeübt −3");
eq(ck(7).check?.amount, -1, "check: Anfänger −1, not −4");
eq(ck(32).check, undefined, "check: step without effect gives none");
eq(ck(50).check?.amount, 6, "check: Legende +6");
eq(ck(50).value, 50, "check bonus leaves the value alone");

// Tags like classes: a perk boosts every skill with a tag, or equipped gear with a tag.
import { handlingFor } from "@/modules/rules/weapons";
import { cleanEntryInput } from "@/modules/rules/types";
const T = [
  E({ id: "gw", name: "Gewehre", formula: "10", tags: ["Fernkampf"] }),
  E({ id: "pi", name: "Pistolen", formula: "8", tags: ["fernkampf"] }),
  E({ id: "ni", name: "Nahkampf", formula: "6", tags: ["Nahkampf"] }),
  E({ id: "ts", name: "Treffsicherheit", formula: "2", tags: [] }),
  E({ id: "ak", kind: "weapon", name: "AK-47", data: { skill: "Gewehre", skill_min: 14 }, tags: ["Sowjetische Waffe"] }),
  E({ id: "m1", kind: "weapon", name: "M1 Garand", data: { skill: "Gewehre" }, tags: ["Amerikanische Waffe"] }),
  E({ id: "sch", kind: "perk", name: "Schütze", effects: [{ id: "v", target: "", op: "+", formula: "2", on: "values", tag: "Fernkampf" }] }),
  E({ id: "sov", kind: "perk", name: "Rote Armee", effects: [
    { id: "a", target: "Treffersicherheit", op: "+", formula: "3", on: "gear", tag: "Sowjetische Waffe" },
    { id: "b", target: "Gewehre", op: "+", formula: "2", on: "gear", tag: "sowjetische waffe" },
    { id: "c", target: "Schaden", op: "+", formula: "1", on: "gear", tag: "Sowjetische Waffe" },
  ] }),
];
let tg = computeSheet({}, T as any, [{ entryId: "sch" }]);
eq(tg.get("Gewehre")!.value, 12, "tag values: Gewehre +2");
eq(tg.get("Pistolen")!.value, 10, "tag values: any case");
eq(tg.get("Nahkampf")!.value, 6, "tag values: other tag untouched");
tg = computeSheet({}, T as any, [{ entryId: "sov" }, { entryId: "ak" }, { entryId: "m1" }]);
const ak = handlingFor(T[4] as any, tg);
eq(ak.accuracy, 5, "gear tag: Treffsicherheit 2 + 3 on the AK");
eq(ak.skillValue, 12, "gear tag: Gewehre +2 only for the AK");
eq(ak.bonus, 17, "gear tag: attack bonus");
eq(ak.damage, 1, "gear tag: flat damage");
eq(ak.ok, false, "gear tag: still below skill_min 14");
eq(tg.get("Gewehre")!.value, 10, "gear tag doesn't change the skill itself");
eq(handlingFor(T[5] as any, tg).bonus, 12, "untagged weapon: no boost");
tg = computeSheet({}, T as any, [{ entryId: "sov" }, { entryId: "ak", where: "pack" }]);
eq(handlingFor(T[4] as any, tg).bonus, 12, "gear tag: not in the backpack");
tg = computeSheet({}, T as any, [{ entryId: "ak" }]);
eq(handlingFor(T[4] as any, tg).bonus, 12, "gear tag: needs the perk");
const ce = cleanEntryInput({ kind: "perk", name: "x", effects: [{ target: "Foo", op: "+", formula: "1", on: "values", tag: "Fernkampf" }, { target: "Foo", on: "gear", tag: "" }] }) as any;
eq(JSON.stringify(ce.effects.map((x: any) => [x.target, x.on, x.tag])), '[["","values","Fernkampf"],["Foo",null,null]]', "clean: values drops target, empty tag drops scope");

// Equipment and inventory (gear.ts)
import { durabilityOf, durabilityTone, inventoryBoxes, normalizeGear } from "@/modules/rules/gear";
const box = (s: number, k: number, owned: any[] = [], ents: any[] = []) => inventoryBoxes((n) => ({ Stärke: s, Kondition: k } as any)[n], owned, ents).total;
eq(box(10, 10), 10, "boxes: 10/10 gives 10");
eq(box(14, 12), 13, "boxes: (14+12)/2 = 13");
eq(box(6, 8), 8, "boxes: weak (avg 7) loses half a box per point: 8");
eq(box(2, 2), 6, "boxes: avg 2 -> 6");
eq(box(10, 10, [{ entryId: "bp", uid: "a", slot: "back" }], [{ id: "bp", kind: "item", data: { slot: "back", boxes: 6 } }]), 16, "boxes: worn backpack adds 6");
eq(box(10, 10, [{ entryId: "bp", uid: "a" }], [{ id: "bp", kind: "item", data: { slot: "back", boxes: 6 } }]), 10, "boxes: backpack in the inventory adds none");
eq([100, 81, 80, 61, 60, 41, 40, 0].map(durabilityTone).join(","), "good,good,yellow,yellow,orange,orange,bad,bad", "durability colours 80/60/40");
eq(durabilityOf({ dur: 30 }, { id: "x", kind: "weapon", data: { durability: 60 } } as any)!.pct, 50, "durability percent");
const GE = [
  { id: "gun", kind: "weapon", name: "Gewehr", data: { hands: "2", skill: "Gewehre" }, effects: [], tags: [] },
  { id: "pis", kind: "weapon", name: "Pistole", data: { hands: "1" }, effects: [], tags: [] },
  { id: "ring", kind: "item", name: "Anzug", data: { slot: "outfit" }, effects: [{ id: "r", target: "Geschick", op: "+", formula: "1" }], tags: [] },
  { id: "oldring", kind: "item", name: "Ring", data: { slot: "ring" }, effects: [{ id: "o", target: "Geschick", op: "+", formula: "1" }], tags: [] },
  { id: "vest", kind: "armor", name: "Weste", data: { slot: "body" }, effects: [], tags: [] },
  { id: "scope", kind: "item", name: "Visier", data: { slot: "scope" }, effects: [{ id: "s", target: "Treffsicherheit", op: "+", formula: "10" }], tags: [] },
  { id: "acc", kind: "skill", name: "Treffsicherheit", formula: "5", effects: [], milestones: [], tags: [], requires: "", data: {} },
  { id: "ges", kind: "skill", name: "Geschick", formula: "10", effects: [], milestones: [], tags: [], requires: "", data: {} },
  { id: "gew", kind: "skill", name: "Gewehre", formula: "[Geschick]", effects: [], milestones: [], tags: [], requires: "", data: {} },
].map((x: any) => E(x));
const ng = normalizeGear([{ entryId: "gun", where: "hands" }, { entryId: "pis", where: "hands" }], GE as any);
eq(ng[0]!.slot, "hand_r", "legacy two-hander goes to the right hand");
eq(ng[1]!.slot, undefined, "no free hand left: the pistol goes to the inventory");
eq(ng[1]!.where, "pack", "where follows the slot");
eq(normalizeGear([{ entryId: "gun" }], GE as any)[0]!.uid, normalizeGear([{ entryId: "gun" }], GE as any)[0]!.uid, "legacy uid is steady");
let gr = computeSheet({}, GE as any, [{ entryId: "ring", uid: "r1" }]);
eq(gr.get("Geschick")!.value, 10, "outfit in the inventory: no bonus");
gr = computeSheet({}, GE as any, [{ entryId: "ring", uid: "r1", slot: "outfit" }]);
eq(gr.get("Geschick")!.value, 11, "outfit worn in Full body: +1");
const old = normalizeGear([{ entryId: "oldring", uid: "o1", slot: "ring1" as any, where: "worn" }, { entryId: "vest", uid: "v1", slot: "body", where: "worn" }], GE as any);
eq(old[0]!.slot, undefined, "old ring slot: back into the inventory");
eq(old[1]!.slot, "body", "old body armour stays equipped (Chest)");
gr = computeSheet({}, GE as any, old);
eq(gr.get("Geschick")!.value, 10, "old ring gives nothing until the GM picks a new slot");
const piece = { entryId: "gun", uid: "g1", slot: "hand_r" as const, mods: { scope: { entryId: "scope", uid: "s1" } } };
gr = computeSheet({}, GE as any, [piece, { entryId: "scope", uid: "s2" }]);
eq(gr.get("Treffsicherheit")!.value, 5, "a mod (fitted or loose) doesn't raise Treffsicherheit for everything");
const byIdG = new Map(GE.map((x: any) => [x.id, x]));
eq(handlingFor(GE[0] as any, gr, true, { o: piece, byId: byIdG as any }).bonus, 25, "fitted scope: +10 for this weapon (5 + 10 + Gewehre 10)");
eq(handlingFor(GE[0] as any, gr, true, { o: { ...piece, mods: {} }, byId: byIdG as any }).bonus, 15, "without the scope");
gr = computeSheet({}, GE as any, [{ ...piece, fx: [{ id: "f", target: "Geschick", op: "+", formula: "2" }] }]);
eq(gr.get("Geschick")!.value, 12, "GM effect on an equipped weapon piece reaching another value counts for the character");

// Factions (migration 0018): flags on gear, "taken for".
import { factionOf, seenAs } from "@/modules/rules/factions";
const FE = [
  { id: "sov", kind: "faction", name: "Sowjetische Garde", ref: "Sowjetische Garde", icon_path: null, data: {} },
  { id: "uni", kind: "armor", name: "Gardeuniform", ref: "Gardeuniform", icon_path: null, data: { slot: "outfit", faction: "Sowjetische Garde" } },
  { id: "cap", kind: "armor", name: "Gardemütze", ref: "Gardemütze", icon_path: null, data: { slot: "head", faction: "sowjetische garde" } },
  { id: "suit", kind: "item", name: "Konzernanzug", ref: "Konzernanzug", icon_path: null, data: { slot: "outfit", faction: "Unbekannt" } },
] as any[];
eq(factionOf(FE[1], FE)?.id, "sov", "faction flag found by name");
eq(factionOf(FE[2], FE)?.id, "sov", "faction flag ignores case");
eq(factionOf(FE[3], FE), undefined, "unknown faction: no flag");
eq(JSON.stringify(seenAs([{ entryId: "uni", uid: "u", slot: "outfit" }, { entryId: "cap", uid: "c", slot: "head" }] as any, FE).map((x) => [x.faction.id, x.pieces.length])), '[["sov",2]]', "taken for: equipped pieces count");
eq(seenAs([{ entryId: "uni", uid: "u" }] as any, FE).length, 0, "flagged gear in the inventory: not taken for anyone");

// Steps that replace earlier steps (thread "Explain how skill level bonuses combine").
const rs = (id: string, at: number, formula: string, replaces = false) => ({ id, at, title: id, text: "", effect: { id: id + "e", target: "Rückstoß", op: "+", formula }, ...(replaces ? { replaces: true } : {}) });
const RS = (rep: boolean) => [E({ id: "rk", name: "Rückstoß", formula: "0" }), E({ id: "sg", name: "Sturmgewehre", formula: "[Lv]", milestones: [rs("s5", 5, "10"), rs("s10", 10, "5", rep)] })];
const rk = (lv: number, rep: boolean) => computeSheet({ Lv: lv }, RS(rep) as any, []).get("Rückstoß")!.value;
eq(rk(7, false), 10, "steps: level 5 +10");
eq(rk(10, false), 15, "steps add up without the switch (+10 +5)");
eq(rk(10, true), 5, "steps: level 10 replaces level 5 (+5 only)");
eq(rk(7, true), 10, "steps: before level 10 the level 5 step still counts");
eq(cleanEntryInput({ kind: "skill", name: "X", milestones: [{ at: 5, title: "a", replaces: true }, { at: 1, title: "b", replaces: "" }] } as any).milestones.map((m: any) => !!m.replaces).join(), "false,true", "replaces survives saving");

// A weapon skill's steps on Treffersicherheit count only for its own weapons, flat on every tile.
const WS = (lv: number) => [
  E({ id: "pist", name: "Pistolen", formula: String(lv), milestones: [
    { id: "p0", at: 0, title: "Ungeübt", text: "", effect: { id: "p0e", target: "Treffersicherheit", op: "-", formula: "30" } },
    { id: "p1", at: 1, title: "Anfänger", text: "", effect: { id: "p1e", target: "Treffersicherheit", op: "-", formula: "0" }, replaces: true },
  ] }),
  E({ id: "gewe", name: "Gewehre", formula: "0" }),
  E({ id: "pis1", kind: "weapon", name: "Dienstpistole", data: { skill: "Pistolen", slot: "hand_r" }, tags: [] }),
  E({ id: "gew1", kind: "weapon", name: "Sturmgewehr", data: { skill: "Gewehre", slot: "hand_r" }, tags: [] }),
];
let ws = computeSheet({}, WS(0) as any, [{ entryId: "pis1", uid: "a", slot: "hand_r" }, { entryId: "gew1", uid: "b", slot: "hand_l" }]);
const wsBy = (lv: number) => new Map(WS(lv).map((x: any) => [x.id, x]));
const hp = (r: any, lv: number) => handlingFor(WS(lv)[2] as any, r, true, { o: { entryId: "pis1", uid: "a", slot: "hand_r" }, byId: wsBy(lv) as any });
const hg = (r: any, lv: number) => handlingFor(WS(lv)[3] as any, r, true, { o: { entryId: "gew1", uid: "b", slot: "hand_l" }, byId: wsBy(lv) as any });
eq(hp(ws, 0).bonus, -30, "Pistolen 0: −30 on the pistol");
eq(hg(ws, 0).bonus, 0, "Pistolen 0 doesn't touch the rifle");
eq(ws.get("Treffersicherheit"), undefined, "no general Treffersicherheit made up");
import { hitChance } from "@/modules/damage/dcs";
eq(hitChance(70, 0, hp(ws, 0).bonus), 40, "tile 70 % → 40 %");
eq(hitChance(40, 0, hp(ws, 0).bonus), 10, "tile 40 % → 10 %");
ws = computeSheet({}, WS(1) as any, [{ entryId: "pis1", uid: "a", slot: "hand_r" }]);
eq(hp(ws, 1).bonus, 1, "Pistolen 1: the −30 is replaced (0 + skill 1)");

// --- status effects (status.ts) and gear requirements ---------------------
import { addStatus, statusLoss, tickStatuses, saveMade, cleanApplies } from "@/modules/rules/status";
import { gearNeeds } from "@/modules/rules/types";
const ST = [
  E({ id: "bleed", kind: "status", name: "Blutung", data: { rounds: 0, hits: "blood", stack: "add" } }),
  E({ id: "blind", kind: "status", name: "Geblendet", data: { rounds: 2, ap: 1, stack: "refresh" }, effects: [{ id: "x", target: "Treffsicherheit", op: "-", formula: "20" }] }),
  E({ id: "fire", kind: "status", name: "Brennend", data: { rounds: 3, damage: "1W6", hits: "hp" } }),
  E({ id: "ts", name: "Treffsicherheit", formula: "30" }),
  E({ id: "st", kind: "attribute", name: "Stärke", formula: "11" }),
  E({ id: "mg", kind: "weapon", name: "MG", reqs: [{ id: "r", ref: "Stärke", min: 13 }], data: {} }),
];
const stBy = new Map(ST.map((x: any) => [x.id, x]));
let so: any[] = addStatus([], stBy.get("bleed") as any, { amount: 2 });
so = addStatus(so, stBy.get("bleed") as any, { amount: 4 });
eq(so.length, 1, "bleeding twice: one status");
eq(so[0].amount, 6, "bleeding adds up: 2 + 4");
eq(so[0].rounds, undefined, "bleeding lasts until treated");
so = addStatus(so, stBy.get("blind") as any);
so = addStatus(so, stBy.get("blind") as any, { rounds: 1 });
eq(so.find((x: any) => x.entryId === "blind")!.rounds, 2, "blinded again for less: the longer stays");
eq(statusLoss(so, stBy as any).ap, 1, "blinded: one action less");
eq(computeSheet({}, ST as any, so).get("Treffsicherheit")?.value, 10, "blinded: Treffsicherheit 30 − 20");
let tk = tickStatuses(so, stBy as any, () => 0);
eq(tk.damage.blood, 6, "tick: 6 BP into blood loss");
eq(tk.owned.find((x: any) => x.entryId === "blind")!.rounds, 1, "tick: blinded 2 → 1");
tk = tickStatuses(tk.owned, stBy as any, () => 0);
eq(tk.owned.some((x: any) => x.entryId === "blind"), false, "tick: blinded ends");
eq(tk.owned.some((x: any) => x.entryId === "bleed"), true, "bleeding stays");
tk = tickStatuses(addStatus([], stBy.get("fire") as any), stBy as any, () => 4);
eq(tk.damage.hp, 4, "burning: dice rolled into HP");
eq(saveMade(13, 14, 15), true, "save: 13 + 2 ≥ 15");
eq(saveMade(12, 11, 15), false, "save: 12 + 0 < 15");
eq(cleanApplies([{ status: "nope" }, { status: "00000000-0000-0000-0000-000000000000", rounds: "", dc: "" }]).length, 1, "applies: only real status ids");
const rsGear = computeSheet({}, ST as any, []);
eq(gearNeeds(stBy.get("mg") as any, rsGear).map((m: any) => `${m.ref} ${m.min} ${m.have}`).join(), "Stärke 13 11", "MG needs Stärke 13 (has 11)");

// --- weapon classes (the weapons overview) ---
const wc = (name: string, data: any = {}, info: any = {}, kind = "weapon", tags: string[] = []) =>
  weaponClass({ kind, name, tags, data }, { gun: true, bolt: false, rapid: false, tiles: 5, ...info });
for (const [name, want] of [["Maschinenpistole MP5", "wc_smg"], ["Dienstpistole", "wc_pistol"], ["Repetierflinte", "wc_shotgun"], ["Sturmgewehr", "wc_assault"], ["Granatwerfer", "wc_glauncher"], ["Blendgranate", "wc_stun"], ["Splittergranate", "wc_frag"], ["Karabiner", "wc_carbine"], ["Signalpistole", "wc_special"], ["Maschinengewehr", "wc_lmg"]] as const)
  eq(wc(name), want, `class: ${name}`);
eq(wc("Dienstpistole", { wclass: "wc_smg" }), "wc_smg", "class: the GM's choice wins");
eq(wc("Mauser", { caliber: "Gewehr" }, { bolt: true }), "wc_bolt", "class: a bolt gun in a rifle calibre");
eq(wc("Dolch", {}, { gun: false, tiles: 1 }), "wc_melee", "class: no gun, short range");
eq(wc("Ding", {}, { gun: true }), null, "class: can't be told");
eq(wc("Granatengürtel", { slot: "body" }, {}, "item"), null, "class: worn items are no grenades");
eq(wc("Seil", {}, { gun: false, tiles: 0 }, "item"), null, "class: other items stay off");

// --- trimming empty picture margins (weapon pictures) ---
const pic = (bg: number[], fg: number[], x0: number, y0: number, x1: number, y1: number) => {
  const px: number[] = [];
  for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) px.push(...(x >= x0 && x <= x1 && y >= y0 && y <= y1 ? fg : bg));
  return trimBox(px, 20, 20);
};
const cut = JSON.stringify({ x: 0.2, y: 0.4, w: 0.6, h: 0.2 });
eq(JSON.stringify(pic([0, 0, 0, 0], [90, 90, 90, 255], 5, 9, 14, 10)), cut, "trim: see-through margin");
eq(JSON.stringify(pic([255, 255, 255, 255], [90, 90, 90, 255], 5, 9, 14, 10)), cut, "trim: white margin");
eq(pic([0, 0, 0, 0], [90, 90, 90, 255], 0, 0, 19, 19), null, "trim: picture without margin stays");
eq(pic([0, 0, 0, 0], [90, 90, 90, 255], 5, 5, 5, 5), null, "trim: empty picture stays");
