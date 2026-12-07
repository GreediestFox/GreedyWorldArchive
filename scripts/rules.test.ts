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
