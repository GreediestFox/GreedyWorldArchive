/**
 * Turns the text of a 5e-style stat block (pasted, or read out of a PDF) into
 * a creature sheet. Handles the 2014 layout ("Armor Class 15 (leather armor)",
 * "STR 8 (−1)") and the 2024 one ("AC 15", "Str 8 −1 −1"), several creatures
 * in one text, and stat blocks whose line breaks went missing. Anything it
 * can't place ends up in the description, so nothing is lost.
 */

import { ABILITIES, type Ability } from "@/lib/types";

export type Entry = { name: string; text: string };

export type CreatureSheet = {
  role: "enemy" | "npc";
  name: string;
  size: string;
  creature_type: string;
  alignment: string;
  armor_class: number;
  armor_note: string;
  hp_max: number;
  hit_dice: string;
  speed: string;
  abilities: Record<Ability, number>;
  saving_throws: string;
  skills: string;
  damage_vulnerabilities: string;
  damage_resistances: string;
  damage_immunities: string;
  condition_immunities: string;
  senses: string;
  languages: string;
  challenge: string;
  traits: Entry[];
  actions: Entry[];
  bonus_actions: Entry[];
  reactions: Entry[];
  legendary_actions: Entry[];
  description: string;
  tags: string[];
  token_color: string;
  token_label: string;
  token_size: number;
};

export const SIZES = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"] as const;
/** Token size in grid squares for each creature size. */
export const SIZE_CELLS: Record<string, number> = { Tiny: 0.5, Small: 1, Medium: 1, Large: 2, Huge: 3, Gargantuan: 4 };

export function emptySheet(): CreatureSheet {
  return {
    role: "enemy",
    name: "",
    size: "Medium",
    creature_type: "",
    alignment: "",
    armor_class: 10,
    armor_note: "",
    hp_max: 10,
    hit_dice: "",
    speed: "30 ft.",
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    saving_throws: "",
    skills: "",
    damage_vulnerabilities: "",
    damage_resistances: "",
    damage_immunities: "",
    condition_immunities: "",
    senses: "",
    languages: "",
    challenge: "",
    traits: [],
    actions: [],
    bonus_actions: [],
    reactions: [],
    legendary_actions: [],
    description: "",
    tags: [],
    token_color: "#b3162a",
    token_label: "",
    token_size: 1,
  };
}

// ---------------------------------------------------------------------------

/** Field labels, in the spellings of both rule versions. Longer ones first. */
const FIELDS: [keyof CreatureSheet, RegExp][] = [
  ["saving_throws", /saving throws?/i],
  ["damage_vulnerabilities", /(?:damage )?vulnerabilities/i],
  ["damage_resistances", /(?:damage )?resistances/i],
  ["condition_immunities", /condition immunities/i],
  ["damage_immunities", /(?:damage )?immunities/i],
  ["skills", /skills/i],
  ["senses", /senses/i],
  ["languages", /languages/i],
  ["challenge", /[Cc]hallenge|CR/],
];

const SECTIONS: [keyof CreatureSheet, RegExp][] = [
  ["traits", /^traits$/i],
  ["actions", /^actions$/i],
  ["bonus_actions", /^bonus actions$/i],
  ["reactions", /^reactions$/i],
  ["legendary_actions", /^legendary actions$/i],
];

const SIZE_LINE = new RegExp(
  `^(${SIZES.join("|")})(?:\\s+or\\s+(?:${SIZES.join("|")}))?\\s+([^,]+?)(?:,\\s*(.+))?$`,
  "i",
);

function clean(text: string) {
  return text
    .replace(/\r/g, "")
    .replace(/[−–—]/g, "-") // minus, en and em dash
    .replace(/[‘’]/g, "'")
    .replace(/ﬁ/g, "fi")
    .replace(/ﬂ/g, "fl")
    .replace(/[ \t ]+/g, " ")
    .split("\n")
    .map((l) => l.trim())
    .join("\n");
}

/**
 * Puts line breaks back in front of the labels a stat block always has, for
 * text where they were lost (some PDFs give one long line).
 */
function restoreBreaks(text: string) {
  const labels = [
    "Armor Class", "AC", "Hit Points", "HP", "Speed", "Initiative", "STR", "Str", "Saving Throws", "Skills",
    "Damage Vulnerabilities", "Damage Resistances", "Damage Immunities", "Condition Immunities",
    "Vulnerabilities", "Resistances", "Immunities", "Senses", "Languages", "Challenge", "CR",
    "Proficiency Bonus",
  ];
  let out = text;
  // "Ashen Warden Large Construct, Unaligned": the size starts the second line.
  out = out.replace(new RegExp(`^([^\\n]+?) (${SIZES.join("|")}) (?=[A-Za-z]+[ ,])`), "$1\n$2 ");
  for (const l of labels) {
    out = out.replace(new RegExp(`(\\S) (${l}) (?=[0-9+\\-(A-Z])`, "g"), "$1\n$2 ");
  }
  out = out.replace(
    / ?\b(Bonus Actions|Legendary Actions|Reactions|Traits|(?<!Bonus |Legendary )Actions) (?=[A-Z])/g,
    "\n$1\n",
  );
  return out;
}

const num = (s: string | undefined, d: number) => {
  const n = Number.parseInt(s ?? "", 10);
  return Number.isFinite(n) ? n : d;
};

/** Finds where each creature starts: the line before its "Medium humanoid, ..." line. */
function splitBlocks(lines: string[]): string[][] {
  const starts: number[] = [];
  lines.forEach((l, i) => {
    if (SIZE_LINE.test(l) && i > 0) starts.push(i - 1);
  });
  if (starts.length <= 1) return [lines];
  return starts.map((s, k) => lines.slice(s, starts[k + 1] ?? lines.length));
}

/** Reads every creature in the text. */
export function parseStatBlocks(input: string): CreatureSheet[] {
  let text = clean(input);
  if (!/\n.*\n/.test(text) || text.split("\n").length < 6) text = restoreBreaks(text);
  const lines = text.split("\n").filter(Boolean);
  if (!lines.length) return [];
  return splitBlocks(lines).map(parseOne).filter((s) => s.name || s.actions.length || s.traits.length);
}

function parseOne(lines: string[]): CreatureSheet {
  const sheet = emptySheet();
  const leftovers: string[] = [];
  let i = 0;

  // Name, then "Size type, alignment".
  const sizeAt = lines.findIndex((l) => SIZE_LINE.test(l));
  if (sizeAt >= 0) {
    sheet.name = titleCase(lines.slice(0, sizeAt).join(" "));
    const m = lines[sizeAt].match(SIZE_LINE)!;
    sheet.size = capital(m[1]);
    sheet.creature_type = m[2].trim();
    sheet.alignment = (m[3] ?? "").trim();
    i = sizeAt + 1;
  } else {
    sheet.name = titleCase(lines[0]);
    i = 1;
  }
  sheet.token_size = SIZE_CELLS[sheet.size] ?? 1;

  // Everything until the first section heading is the "top" of the block.
  let section: keyof CreatureSheet = "traits";
  let inTop = true;
  const entries: Record<string, Entry[]> = { traits: [], actions: [], bonus_actions: [], reactions: [], legendary_actions: [] };
  const abilityLines: string[] = [];

  for (; i < lines.length; i++) {
    const line = lines[i];
    const heading = SECTIONS.find(([, re]) => re.test(line));
    if (heading) {
      section = heading[0];
      inTop = false;
      continue;
    }

    if (inTop) {
      let m: RegExpMatchArray | null;
      if ((m = line.match(/^(?:Armor Class|AC)\s+(\d+)\s*(?:\(([^)]*)\))?/i))) {
        sheet.armor_class = num(m[1], 10);
        sheet.armor_note = (m[2] ?? "").trim();
        continue;
      }
      if ((m = line.match(/^(?:Hit Points|HP)\s+(\d+)\s*(?:\(([^)]*)\))?/i))) {
        sheet.hp_max = Math.max(1, num(m[1], 10));
        sheet.hit_dice = (m[2] ?? "").trim();
        continue;
      }
      if ((m = line.match(/^Speed\s+(.+)$/i))) {
        sheet.speed = m[1].trim();
        continue;
      }
      if (/^Initiative\b/i.test(line) || /^Proficiency Bonus\b/i.test(line)) continue;
      if (/^(STR|DEX|CON|INT|WIS|CHA)\b/i.test(line) || (abilityLines.length && abilitiesUnfinished(abilityLines, line))) {
        abilityLines.push(line);
        continue;
      }
      const field = FIELDS.find(([, re]) => new RegExp(`^(?:${re.source})\\s+`, re.flags).test(line));
      if (field) {
        const value = line.replace(new RegExp(`^(?:${field[1].source})\\s+`, field[1].flags), "").trim();
        (sheet[field[0]] as string) = value;
        continue;
      }
      // A wrapped line of the previous field ("Senses darkvision 60 ft.,\npassive Perception 9").
      const prev = lines[i - 1] ?? "";
      const prevField = FIELDS.find(([, re]) => new RegExp(`^(?:${re.source})\\s+`, re.flags).test(prev));
      if (prevField && /^[a-z(]/.test(line)) {
        (sheet[prevField[0]] as string) += ` ${line}`;
        continue;
      }
      // Once the abilities and the fields are behind us, the rest are traits.
      if (abilityLines.length || sheet.challenge || sheet.senses || sheet.languages) {
        inTop = false;
      } else {
        leftovers.push(line);
        continue;
      }
    }

    addEntryLine(entries[section], line);
  }

  sheet.abilities = readAbilities(abilityLines.join(" "));
  sheet.traits = entries.traits;
  sheet.actions = entries.actions;
  sheet.bonus_actions = entries.bonus_actions;
  sheet.reactions = entries.reactions;
  sheet.legendary_actions = entries.legendary_actions;
  if (leftovers.length) sheet.description = leftovers.join("\n");
  sheet.challenge = sheet.challenge.replace(/\s+/g, " ").trim();
  return sheet;
}

/** "Multiattack. The goblin makes two attacks." starts an entry; other lines continue it. */
function addEntryLine(list: Entry[], line: string) {
  const m = line.match(/^([A-Z][A-Za-z0-9'’ ,/\-]*(?:\([^)]{1,40}\))?[A-Za-z0-9')]?)\.\s+(.*)$/);
  const looksLikeName = m && m[1].split(/\s+/).length <= 8 && !/^(The|A|An|If|It|On|When|While|Each|This|Hit|Melee|Ranged)\b/.test(m[1]);
  if (m && looksLikeName) {
    list.push({ name: m[1].trim(), text: m[2].trim() });
  } else if (list.length) {
    const last = list[list.length - 1];
    // A hyphen at the end of a PDF line usually splits a word.
    last.text = last.text.endsWith("-") ? last.text.slice(0, -1) + line : `${last.text} ${line}`;
  } else {
    list.push({ name: "", text: line });
  }
}

/** True while the ability scores wrap onto more lines ("... WIS" / "10 (+0) CHA 1 (-5)"). */
function abilitiesUnfinished(sofar: string[], line: string) {
  const joined = sofar.join(" ");
  const scores = joined.match(/\d{1,2}\s*\(\s*[+-]?\s*\d+\s*\)/g)?.length ?? 0;
  const tags = joined.match(/\b(STR|DEX|CON|INT|WIS|CHA)\b/gi)?.length ?? 0;
  if (scores >= 6 || (scores === 0 && tags >= 6 && /\d/.test(joined))) return false;
  return line.length < 100 && (/^[\d(+\-]/.test(line) || /\b(STR|DEX|CON|INT|WIS|CHA)\b/i.test(line));
}

function readAbilities(text: string): Record<Ability, number> {
  const out: Record<Ability, number> = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
  // 2014: "STR DEX CON INT WIS CHA 8 (-1) 14 (+2) ..." or "STR 8 (-1) DEX 14 (+2) ..."
  const paren = [...text.matchAll(/(\d{1,2})\s*\(\s*[+-]?\s*\d+\s*\)/g)].map((m) => Number(m[1]));
  if (paren.length >= 6) {
    ABILITIES.forEach((a, k) => (out[a] = paren[k]));
    return out;
  }
  // 2024: "Str 8 -1 -1 Dex 14 +2 +2 ..." (score, modifier, save)
  for (const a of ABILITIES) {
    const m = text.match(new RegExp(`\\b${a}\\b\\s+(\\d{1,2})`, "i"));
    if (m) out[a] = Number(m[1]);
  }
  return out;
}

function capital(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

/** "GOBLIN BOSS" -> "Goblin Boss"; leaves mixed case alone. */
function titleCase(s: string) {
  const t = s.trim();
  if (t !== t.toUpperCase()) return t;
  return t.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Average hit points of a hit dice formula like "4d8+8". */
export function averageHp(dice: string): number | null {
  const m = dice.replace(/\s+/g, "").match(/^(\d+)d(\d+)([+-]\d+)?$/i);
  if (!m) return null;
  return Math.floor(Number(m[1]) * ((Number(m[2]) + 1) / 2) + Number(m[3] ?? 0));
}

/** A saved sheet, as stored in public.creatures. */
export type Creature = CreatureSheet & {
  id: string;
  campaign_id: string;
  token_image_path: string | null;
  source_pdf_path: string | null;
  visible_to_players: boolean;
  created_at: string;
  updated_at: string;
};

export const ENTRY_SECTIONS = [
  ["traits", "Traits"],
  ["actions", "Actions"],
  ["bonus_actions", "Bonus Actions"],
  ["reactions", "Reactions"],
  ["legendary_actions", "Legendary Actions"],
] as const;

/** Keeps only the columns a sheet has, with safe types, for saving. */
export function sheetFields(s: CreatureSheet): CreatureSheet {
  const base = emptySheet();
  const out = { ...base } as Record<string, unknown>;
  for (const key of Object.keys(base) as (keyof CreatureSheet)[]) {
    const v = s[key];
    if (v !== undefined && v !== null) out[key] = v;
  }
  const sheet = out as CreatureSheet;
  sheet.name = sheet.name.trim().slice(0, 100) || "Unnamed creature";
  sheet.armor_class = clampInt(sheet.armor_class, 0, 50, 10);
  sheet.hp_max = clampInt(sheet.hp_max, 1, 10000, 10);
  for (const a of ABILITIES) sheet.abilities[a] = clampInt(sheet.abilities[a], 1, 30, 10);
  for (const [k] of ENTRY_SECTIONS) {
    sheet[k] = (sheet[k] ?? []).filter((e) => e.name.trim() || e.text.trim()).map((e) => ({ name: e.name.trim(), text: e.text.trim() }));
  }
  return sheet;
}

function clampInt(v: unknown, lo: number, hi: number, d: number) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
}
