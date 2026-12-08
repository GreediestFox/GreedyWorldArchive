// EP01 starting entries for the rules database: the eight damage types,
// the material matrix (DCS spec 5), sample armour and weapons on the Core
// Rules' 50 HP scale (Core 4.1, 6.1, 6.3) and the armour perks (DCS 12).
// All values are the documents' "initial balancing values"; the GM changes
// them in the rules database. German names, like the campaign.

import type { ArmorDcs, WeaponDcs } from "./dcs";

export type DcsDefault = {
  kind: "damage" | "material" | "armor" | "weapon" | "perk";
  name: string;
  short_desc: string;
  data?: Record<string, string | number>;
  dcs?: Record<string, unknown>;
  effects?: [string, "+" | "-", string][];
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

  { kind: "perk", name: "Rüstungstraining I", short_desc: "+5% effektive AR.", effects: [["AR %", "+", "5"]] },
  { kind: "perk", name: "Rüstungstraining II", short_desc: "+10% effektive AR.", effects: [["AR %", "+", "10"]] },
  { kind: "perk", name: "Plattenspezialist", short_desc: "+15% Widerstand gegen Schnitt.", effects: [[`${T.sl} RES %`, "+", "15"]] },
  { kind: "perk", name: "Ballistik-Experte", short_desc: "+10% Widerstand gegen Ballistisch.", effects: [[`${T.ba} RES %`, "+", "10"]] },
  { kind: "perk", name: "Stoßdämpfung", short_desc: "+15% Widerstand gegen Wucht.", effects: [[`${T.bl} RES %`, "+", "15"]] },
  { kind: "perk", name: "Feldingenieur", short_desc: "−20% Zustandsverlust der Rüstung.", effects: [["CON loss %", "-", "20"]] },
];
