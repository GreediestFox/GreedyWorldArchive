// EP01 starting entries for the rules database: the eight damage types,
// the material matrix (DCS spec 5), sample armour and weapons on the Core
// Rules' 50 HP scale (Core 4.1, 6.1, 6.3) and the armour perks (DCS 12).
// All values are the documents' "initial balancing values"; the GM changes
// them in the rules database. German names, like the campaign.

import type { AmmoDcs, ArmorDcs, WeaponDcs } from "./dcs";

export type DcsDefault = {
  kind: "damage" | "material" | "armor" | "weapon" | "ammo" | "perk" | "status" | "item";
  name: string;
  short_desc: string;
  data?: Record<string, string | number>;
  dcs?: Record<string, unknown>;
  effects?: [string, "+" | "-", string][];
  /** Status effects it causes: [status name, rounds (null = its own), save value ("" = none), DC]. */
  applies?: [string, number | null, string, number][];
};

const T = { sl: "Schnitt", pi: "Stich", bl: "Wucht", ba: "Ballistisch", ex: "Explosiv", th: "Thermisch", en: "Energie", ch: "Chemisch" };

const mat = (name: string, durability: number, r: number[], desc: string): DcsDefault => ({
  kind: "material",
  name,
  short_desc: desc,
  dcs: { durability, res: Object.fromEntries([T.sl, T.pi, T.bl, T.ba, T.ex, T.th, T.en, T.ch].map((k, i) => [k, r[i] ?? 0])) },
});

const armor = (name: string, desc: string, d: ArmorDcs, weight?: number): DcsDefault => ({
  kind: "armor", name, short_desc: desc, dcs: d, data: { armor: (d.layers ?? []).reduce((a, l) => a + l.ar, 0), ...(weight ? { weight } : {}) },
});

const weapon = (name: string, dice: string, type: string, d: WeaponDcs, desc: string): DcsDefault => ({
  kind: "weapon", name, short_desc: desc, data: { damage: dice, damage_type: type }, dcs: d,
});

const torso = { chest: 90, abdomen: 90 };

// EP01 ballistics (Ballistic Weapon & Ammunition System 4.3): the ammunition
// carries the damage; the guns only deliver it. Illustrative values.
const ammo = (name: string, caliber: string, dice: string, d: AmmoDcs, desc: string, weight = 0.01): DcsDefault => ({
  kind: "ammo", name, short_desc: desc, data: { damage: dice, damage_type: T.ba, caliber, weight }, dcs: d,
});
const gun = (name: string, caliber: string, magazine: number, d: WeaponDcs, desc: string, extra: Record<string, string | number> = {}): DcsDefault => ({
  kind: "weapon", name, short_desc: desc, data: { caliber, magazine, ...extra }, dcs: d,
});

export const DCS_DEFAULTS: DcsDefault[] = [
  { kind: "damage", name: T.sl, short_desc: "Klingen, Schwerter, Äxte: Schnitte, Gewebeschaden, Blutung.", dcs: { impact: 0.5 } },
  { kind: "damage", name: T.pi, short_desc: "Speere, Dolche, Dornen: tiefe Durchdringung.", dcs: { impact: 0.7 } },
  { kind: "damage", name: T.bl, short_desc: "Hämmer, Keulen, Aufprall: Brüche, Gehirnerschütterung, innere Verletzungen.", dcs: { impact: 1.2 } },
  { kind: "damage", name: T.ba, short_desc: "Pistolen, Gewehre, Projektile.", dcs: { impact: 0.8 } },
  { kind: "damage", name: T.ex, short_desc: "Granaten, Minen, Sprengladungen: Druckwelle und Splitter.", dcs: { impact: 1.5 } },
  { kind: "damage", name: T.th, short_desc: "Feuer, Flammen, extreme Hitze.", dcs: { impact: 0.6 } },
  { kind: "damage", name: T.en, short_desc: "Laser, Plasma, gerichtete Energie: eine gemeinsame Schadensart.", dcs: { impact: 0.8 } },
  { kind: "damage", name: T.ch, short_desc: "Säuren, Gifte, chemische Waffen.", dcs: { impact: 0.5 } },

  //          Schnitt Stich Wucht Ball. Expl. Therm. Energie Chem.
  mat("Stoff", 40, [-20, -20, 0, -20, 0, 0, 0, 0], "Leicht und billig, schwach gegen Klingen und Kugeln."),
  mat("Leder", 60, [10, -5, 5, -10, 0, 0, 0, 0], "Gut gegen Schnitte, schwach gegen Kugeln."),
  mat("Kettenpanzer", 80, [15, -10, -5, 5, 0, 0, 0, 0], "Fängt Klingen, Stiche gehen durch die Ringe."),
  mat("Stahl", 120, [40, 15, -15, 20, 10, -10, -10, 0], "Stark gegen Klingen, leitet Hitze und Energie, verformt sich unter Wucht."),
  mat("Keramik", 100, [15, 25, -20, 40, 15, 10, 10, 0], "Hält Kugeln auf, kann nach starken Treffern plötzlich brechen."),
  mat("Verbundstoff", 140, [20, 25, 10, 35, 20, 15, 20, 10], "Moderner Schichtwerkstoff, gut gegen fast alles."),
  mat("Energieschild", 100, [0, 0, 0, 10, 10, 20, 50, 0], "Schirmt vor allem gegen Energie und Hitze ab."),
  mat("Hochleistungslegierung", 180, [0, 0, 0, 0, 0, 0, 0, 0], "Sehr haltbar; Widerstände legt die SL fest."),

  armor("Ballistische Weste", "Mittlere Schutzweste (AR 8, 20% gegen Ballistisch): das Beispiel des Formelblatts.", {
    layers: [{ id: "main", name: "Weste", material: "Verbundstoff", ar: 8, resBy: { [T.ba]: 20 } }], coverage: torso, evade: 0,
  }, 4),
  armor("Militärische Verbundweste", "Drei Schichten: ballistischer Stoff außen, Keramikplatte, Polsterung innen.", {
    layers: [
      { id: "outer", name: "Ballistischer Stoff", material: "Stoff", ar: 3 },
      { id: "plate", name: "Keramikplatte", material: "Keramik", ar: 8 },
      { id: "inner", name: "Polsterung", material: "Leder", ar: 3 },
    ],
    coverage: torso, evade: -2,
  }, 9),
  armor("Gefechtshelm", "Teilhelm aus Stahl, deckt 80% des Kopfes.", { layers: [{ id: "main", name: "Helm", material: "Stahl", ar: 6 }], coverage: { head: 80 } }, 1.5),
  armor("Lederjacke", "Schwere Kleidung, schützt kaum, aber überall ein bisschen.", {
    layers: [{ id: "main", name: "Jacke", material: "Leder", ar: 2 }], coverage: { chest: 90, abdomen: 80, left_arm: 90, right_arm: 90 },
  }, 2),
  armor("Armschienen", "Stahlschienen für beide Arme (70%).", { layers: [{ id: "main", name: "Schiene", material: "Stahl", ar: 4 }], coverage: { left_arm: 70, right_arm: 70 } }, 2),

  weapon("Leichte Pistole", "2W6", T.ba, {}, "Kleine Pistole, leichte Munition (P 0%)."),
  weapon("Schwere Pistole", "2W8", T.ba, { pen: 5 }, "Standardpistole (P 5%)."),
  weapon("Maschinenpistole", "2W8", T.ba, { pen: 5 }, "Pistolenmunition, Feuerstöße."),
  weapon("Sturmgewehr", "3W8", T.ba, { pen: 25, penFlat: 1 }, "Standard-Gewehrmunition (P 25%, P_flat 1)."),
  weapon("Kampfgewehr", "3W10", T.ba, { pen: 25, penFlat: 1 }, "Schweres Gewehrkaliber."),
  weapon("Schrotflinte (nah)", "4W8", T.ba, {}, "Auf kurze Distanz furchterregend; auf mittlere 3W8."),
  weapon("Scharfschützengewehr", "3W12", T.ba, { pen: 45, penFlat: 3 }, "Panzerbrechende Munition (P 45%, P_flat 3)."),
  weapon("Schweres Maschinengewehr", "4W10", T.ba, { pen: 25, penFlat: 1 }, "Unterdrückungsfeuer und schwere Treffer."),
  weapon("Messer", "1W6", T.pi, { pen: 5 }, "Kurze Klinge."),
  weapon("Langschwert", "2W6", T.sl, { pen: 10 }, "Klassische Klinge."),
  weapon("Kriegshammer", "2W8", T.bl, { pen: 15, penFlat: 1 }, "Zerschmettert, was Klingen abhält."),
  weapon("Lasergewehr", "3W8", T.en, { pen: 25 }, "Gerichtete Energie."),
  weapon("Handgranate", "4W10", T.ex, { parts: [{ type: T.ex, share: 60 }, { type: T.ba, share: 40 }] }, "60% Explosiv, 40% Ballistisch (Splitter)."),

  ammo("Leichte Pistolenpatrone", "Pistole", "2W6", {}, "Niedrige Durchschlagskraft, Grundprofil."),
  ammo("Schwere Pistolenpatrone", "Pistole", "2W8", { pen: 5 }, "Mehr Schaden (P 5%)."),
  ammo("Standard-Gewehrpatrone", "Gewehr", "3W8", { pen: 25, penFlat: 1 }, "Allzweckprofil (P 25%, P_flat 1)."),
  ammo("Panzerbrechende Gewehrpatrone", "Gewehr", "2W10", { pen: 45, penFlat: 3, effects: ["armour_piercing"] }, "Weniger Rohschaden, schlägt Rüstung (P 45%, P_flat 3)."),
  ammo("Schwere Gewehrpatrone", "Schweres Gewehr", "3W10", { pen: 30, penFlat: 2 }, "Höherer Aufprall (P 30%, P_flat 2).", 0.03),
  ammo("Schrot (Posten)", "Schrot", "4W8", { bands: [{ to: 1, dice: "4W8" }, { to: 2, dice: "3W8" }, { to: 4, dice: "1W8" }] }, "Feld 1: 4W8, Feld 2: 3W8, weiter 1W8.", 0.04),
  ammo("Flintenlaufgeschoss", "Schrot", "3W10", { pen: 15, penFlat: 1 }, "Alternative für die Flinte (P 15%, P_flat 1).", 0.04),
  gun("EP01 Dienstpistole", "Pistole", 15, { tiles: [90, 75, 50], recoil: 10, reliability: 98 }, "Halbautomatische Pistole, lädt Pistolenpatronen.", { range: "3 Felder", weight: 1, hands: "1" }),
  gun("EP01 Sturmgewehr", "Gewehr", 30, { accuracy: 2, tiles: [90, 88, 84, 78, 70, 60, 48, 35], modes: { burst: 3, auto: 10 }, recoil: 10, reliability: 97 }, "Einzelfeuer, Feuerstoß (3) und Dauerfeuer; lädt Gewehrpatronen.", { range: "8 Felder", weight: 3.5, hands: "2" }),
  gun("EP01 Karabiner", "Gewehr", 30, { accuracy: 1, tiles: [90, 85, 76, 64, 50, 35], modes: { auto: 10 }, recoil: 12, reliability: 95 }, "Kürzer als das Sturmgewehr: gleiche Munition, andere Handhabung.", { range: "6 Felder", weight: 3, hands: "2" }),
  gun("EP01 Repetierflinte", "Schrot", 6, { tiles: [90, 70, 45, 25], recoil: 20, reliability: 99 }, "Lädt Schrot oder Flintenlaufgeschosse.", { range: "4 Felder", weight: 3.5, hands: "2" }),
  gun("EP01 Schweres Gewehr", "Schweres Gewehr", 10, { accuracy: 2, tiles: [85, 85, 84, 82, 80, 77, 74, 70, 66, 61, 55, 49, 42, 35, 30], recoil: 25, reliability: 97 }, "Präzisionsgewehr für schwere Patronen.", { range: "15 Felder", weight: 7, hands: "2" }),

  { kind: "perk", name: "Rüstungstraining I", short_desc: "+5% effektive AR.", effects: [["AR %", "+", "5"]] },
  { kind: "perk", name: "Rüstungstraining II", short_desc: "+10% effektive AR.", effects: [["AR %", "+", "10"]] },
  { kind: "perk", name: "Plattenspezialist", short_desc: "+15% Widerstand gegen Schnitt.", effects: [[`${T.sl} RES %`, "+", "15"]] },
  { kind: "perk", name: "Ballistik-Experte", short_desc: "+10% Widerstand gegen Ballistisch.", effects: [[`${T.ba} RES %`, "+", "10"]] },
  { kind: "perk", name: "Stoßdämpfung", short_desc: "+15% Widerstand gegen Wucht.", effects: [[`${T.bl} RES %`, "+", "15"]] },
  { kind: "perk", name: "Feldingenieur", short_desc: "−20% Zustandsverlust der Rüstung.", effects: [["CON loss %", "-", "20"]] },

  // Status effects (migration 0019). Their bonuses work like a perk's while they last.
  { kind: "status", name: "Blutung", short_desc: "Offene Wunden bluten jede Runde in den Blutverlust. Hält an, bis die Wunde versorgt ist.", data: { rounds: 0, hits: "blood", stack: "add", icon: "🩸" } },
  { kind: "status", name: "Geblendet", short_desc: "Sieht nichts: eine Aktion weniger, schlechter im Treffen und Ausweichen.", data: { rounds: 2, ap: 1, stack: "refresh", icon: "😵" }, effects: [["Treffsicherheit", "-", "20"], ["Ausweichen", "-", "5"]] },
  { kind: "status", name: "Betäubt", short_desc: "Benommen: keine Bewegung, eine Aktion weniger.", data: { rounds: 1, ap: 1, move: 1, stack: "refresh", icon: "💫" } },
  { kind: "status", name: "Brennend", short_desc: "Steht in Flammen: Schaden jede Runde, bis gelöscht oder abgebrannt.", data: { rounds: 3, damage: "1W6", hits: "hp", damage_type: T.th, stack: "refresh", icon: "🔥" } },
  { kind: "item", name: "Blendgranate", short_desc: "Greller Blitz und Knall: Wer im Umkreis nicht rechtzeitig wegsieht, ist geblendet.", data: { weight: 0.4 }, applies: [["Geblendet", 2, "Reflex", 15]] },
];
