// Checks for the formula language and the rules engine: npm run test:rules
/* eslint-disable @typescript-eslint/no-explicit-any */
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
