// Placeholder entries from D&D 5e for the four linked groups: the six
// attributes, the 18 skills (each worked out from its attribute), a few
// perks with requirements (5e feats) and the abilities they unlock. German,
// like the campaign. The GM renames, changes or deletes them as needed.

import type { RuleKind } from "./types";

export type Placeholder = {
  kind: RuleKind;
  name: string;
  short_desc: string;
  formula?: string;
  modifier?: string;
  max_value?: number;
  reqs?: [string, number][];
  effects?: [string, "+" | "-" | "*" | "=", string][];
  /** By name, among the placeholders or the campaign's entries. */
  unlocks?: string[];
  milestones?: { at: number; title: string; text: string; unlock?: string }[];
  data?: Record<string, string>;
};

const MOD = "abrunden(([Wert] - 10) / 2)";
const attr = (name: string, short: string, desc: string): Placeholder => ({
  kind: "attribute", name, short_desc: desc, formula: "10", modifier: MOD, max_value: 30, data: { short },
});
const skill = (name: string, from: string, desc: string, milestones?: Placeholder["milestones"]): Placeholder => ({
  kind: "skill", name, short_desc: desc, formula: `[${from} Mod]`, max_value: 20, milestones,
});

export const PLACEHOLDERS_5E: Placeholder[] = [
  attr("Stärke", "STÄ", "Körperliche Kraft: heben, stoßen, zuschlagen."),
  attr("Geschicklichkeit", "GES", "Gewandtheit, Reflexe und Gleichgewicht."),
  attr("Konstitution", "KON", "Ausdauer und Widerstandskraft."),
  attr("Intelligenz", "INT", "Gedächtnis, Wissen und logisches Denken."),
  attr("Weisheit", "WEI", "Wahrnehmung, Gespür und Willenskraft."),
  attr("Charisma", "CHA", "Ausstrahlung, Überzeugungskraft und Persönlichkeit."),

  skill("Akrobatik", "Geschicklichkeit", "Balancieren, springen, abrollen."),
  skill("Athletik", "Stärke", "Klettern, schwimmen, ringen.", [
    { at: 6, title: "Bärenkräfte", text: "Du kannst Zweiter Atem einsetzen.", unlock: "Zweiter Atem" },
  ]),
  skill("Heimlichkeit", "Geschicklichkeit", "Ungesehen und ungehört bleiben.", [
    { at: 5, title: "Schattengänger", text: "Du lernst den hinterhältigen Angriff.", unlock: "Hinterhältiger Angriff" },
  ]),
  skill("Fingerfertigkeit", "Geschicklichkeit", "Taschendiebstahl, Taschenspielertricks, Schlösser."),
  skill("Arkane Kunde", "Intelligenz", "Wissen über Magie und Zauber."),
  skill("Geschichte", "Intelligenz", "Wissen über vergangene Ereignisse und Völker."),
  skill("Nachforschungen", "Intelligenz", "Hinweise finden und Schlüsse ziehen."),
  skill("Naturkunde", "Intelligenz", "Wissen über Tiere, Pflanzen und Wetter."),
  skill("Religion", "Intelligenz", "Wissen über Götter, Riten und Kulte."),
  skill("Heilkunde", "Weisheit", "Wunden versorgen und Krankheiten erkennen."),
  skill("Mit Tieren umgehen", "Weisheit", "Tiere beruhigen, lenken und verstehen."),
  skill("Motiv erkennen", "Weisheit", "Lügen und Absichten durchschauen."),
  skill("Überlebenskunst", "Weisheit", "Spuren lesen, jagen, sich orientieren."),
  skill("Wahrnehmung", "Weisheit", "Etwas sehen, hören oder riechen."),
  skill("Auftreten", "Charisma", "Musik, Tanz, Schauspiel und Erzählkunst."),
  skill("Einschüchtern", "Charisma", "Durch Drohungen beeinflussen."),
  skill("Täuschen", "Charisma", "Lügen und überzeugend verkleiden."),
  skill("Überzeugen", "Charisma", "Mit Takt und guten Gründen beeinflussen."),

  { kind: "perk", name: "Athlet", short_desc: "Trainierter Körper: +2 Athletik, +1 Akrobatik.", reqs: [["Stärke", 13]], effects: [["Athletik", "+", "2"], ["Akrobatik", "+", "1"]] },
  { kind: "perk", name: "Wachsam", short_desc: "Immer auf der Hut: +2 Wahrnehmung.", reqs: [["Weisheit", 12]], effects: [["Wahrnehmung", "+", "2"]], unlocks: ["Gefahrensinn"] },
  { kind: "perk", name: "Schauspieler", short_desc: "+2 Täuschen und +2 Auftreten.", reqs: [["Charisma", 13]], effects: [["Täuschen", "+", "2"], ["Auftreten", "+", "2"]] },
  { kind: "perk", name: "Schleicher", short_desc: "Leiser als ein Schatten: +2 Heimlichkeit.", reqs: [["Geschicklichkeit", 13], ["Heimlichkeit", 2]], effects: [["Heimlichkeit", "+", "2"]] },
  { kind: "perk", name: "Gelehrter", short_desc: "+1 Geschichte, Arkane Kunde und Religion.", reqs: [["Intelligenz", 13]], effects: [["Geschichte", "+", "1"], ["Arkane Kunde", "+", "1"], ["Religion", "+", "1"]] },
  { kind: "perk", name: "Heiler", short_desc: "+2 Heilkunde, schaltet Wundversorgung frei.", reqs: [["Weisheit", 13], ["Heilkunde", 2]], effects: [["Heilkunde", "+", "2"]], unlocks: ["Wundversorgung"] },
  { kind: "perk", name: "Kampfmeister", short_desc: "+2 Athletik, schaltet Zweiter Atem frei.", reqs: [["Stärke", 15], ["Athletik", 4]], effects: [["Athletik", "+", "2"]], unlocks: ["Zweiter Atem"] },

  { kind: "ability", name: "Gefahrensinn", short_desc: "Du spürst Fallen und Hinterhalte, bevor sie zuschnappen.", data: { uses: "immer" } },
  { kind: "ability", name: "Wundversorgung", short_desc: "Einmal pro Rast heilst du ein Gruppenmitglied um 1W6 + Weisheit-Mod.", data: { uses: "1 pro Rast" } },
  { kind: "ability", name: "Zweiter Atem", short_desc: "Als Bonusaktion erhältst du 1W10 + Stufe Trefferpunkte zurück.", data: { uses: "1 pro Rast" } },
  { kind: "ability", name: "Hinterhältiger Angriff", short_desc: "Einmal pro Zug 1W6 zusätzlicher Schaden, wenn du im Vorteil bist.", data: { cost: "—" } },
];
