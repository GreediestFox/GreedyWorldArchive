// Character sheet templates: what a sheet holds and in which order.
// The GM designs them on the GM side; players pick one when they create a
// character. Kept in public.sheet_templates (migration 0011).

export type BlockKind =
  | "vitals"
  | "abilities"
  | "saves"
  | "skills"
  | "senses"
  | "proficiencies"
  | "attacks"
  | "features"
  | "inventory"
  | "spells"
  | "notes"
  | "fields"
  | "text"
  | "bar"
  | "skillbars"
  | "entries"
  | "separator";

/** Where a block sits on the full sheet: the top strip, one of three columns, or the tabs. */
export type Zone = "top" | "left" | "middle" | "right";
export const ZONES: Zone[] = ["top", "left", "middle", "right"];

export type SheetField = {
  id: string;
  label: string;
  type: "number" | "text";
  /** Worked out from other values instead of typed in (rules formula). */
  formula?: string;
};

/** Kinds of rules entries a list block can show. Matches RuleKind (rules module). */
export type EntryKind = "skill" | "ability" | "weapon" | "damage" | "armor" | "item";
const ENTRY_KINDS = new Set<EntryKind>(["skill", "ability", "weapon", "damage", "armor", "item"]);

export type SheetBlock = {
  id: string;
  kind: BlockKind;
  title: string;
  /** Also shown on the small character overview, not only the full sheet. */
  overview: boolean;
  /** Only for kind "fields": the GM's own values (kept in characters.sheet_data). */
  fields?: SheetField[];
  /** Where it sits on the full sheet; default depends on the kind (ZONE_OF). */
  zone?: Zone;
  /** kind "bar": the value and the maximum, by reference name (e.g. HP, Max HP). */
  value?: string;
  max?: string;
  /** kind "skillbars": only skills with this tag (empty = all the sheet uses). */
  tag?: string;
  /** kind "entries": which kind of rules entry it lists. */
  entryKind?: EntryKind;
};

/** The default place of each kind on the full sheet. */
export const ZONE_OF: Record<BlockKind, Zone> = {
  vitals: "top",
  abilities: "top",
  bar: "top",
  saves: "left",
  senses: "left",
  proficiencies: "left",
  fields: "left",
  separator: "left",
  skills: "middle",
  skillbars: "middle",
  attacks: "right",
  features: "right",
  inventory: "right",
  spells: "right",
  notes: "right",
  text: "right",
  entries: "right",
};

export function zoneOf(b: Pick<SheetBlock, "kind" | "zone">): Zone {
  return b.zone ?? ZONE_OF[b.kind];
}

/**
 * Which rules database entries (migration 0012) the sheet uses: all of the
 * campaign's, or only those carrying one of the tags.
 */
export type SheetRules = { mode: "all" | "tags"; tags: string[] };

export type SheetLayout = { blocks: SheetBlock[]; rules?: SheetRules };

export type SheetTemplate = {
  id: string;
  campaign_id: string;
  name: string;
  description: string;
  layout: SheetLayout;
  published: boolean;
  created_at: string;
  updated_at: string;
};

/** Every kind of block, in the order the "add block" list shows them. */
export type PaletteGroup = "classic" | "own" | "rules";

export const BLOCK_KINDS: { kind: BlockKind; title: string; hint: string; group: PaletteGroup; icon: string }[] = [
  { kind: "vitals", title: "Vitals", hint: "Hit points, armor, initiative, speed, proficiency bonus.", group: "classic", icon: "♥" },
  { kind: "abilities", title: "Abilities", hint: "The six ability scores with their modifiers.", group: "classic", icon: "▦" },
  { kind: "saves", title: "Saving throws", hint: "One save per ability, marked when proficient.", group: "classic", icon: "⛨" },
  { kind: "skills", title: "Skills", hint: "The skill list with proficiency and bonus.", group: "classic", icon: "☰" },
  { kind: "senses", title: "Senses", hint: "Passive perception, investigation and insight.", group: "classic", icon: "◉" },
  { kind: "proficiencies", title: "Proficiencies & training", hint: "Armor, weapons, tools, languages.", group: "classic", icon: "✓" },
  { kind: "attacks", title: "Actions", hint: "Attacks with bonus and damage.", group: "classic", icon: "⚔" },
  { kind: "features", title: "Features & traits", hint: "Class and species features.", group: "classic", icon: "✦" },
  { kind: "inventory", title: "Inventory", hint: "Items, weight and money.", group: "classic", icon: "⚖" },
  { kind: "spells", title: "Spells", hint: "Spell slots, save DC and the spell list.", group: "classic", icon: "✺" },
  { kind: "notes", title: "Notes", hint: "The character's free notes.", group: "classic", icon: "✎" },
  { kind: "fields", title: "Own values", hint: "Your own named values (numbers or short text), for stats 5e doesn't have.", group: "own", icon: "#" },
  { kind: "separator", title: "Separator", hint: "A heading line that splits a column into parts.", group: "own", icon: "—" },
  { kind: "bar", title: "Bar", hint: "A bar that drains, like hit points: a value and its maximum, by name.", group: "rules", icon: "▭" },
  { kind: "skillbars", title: "Skill bars", hint: "The skills from the rules database as bars that fill up, with their progression.", group: "rules", icon: "▤" },
  { kind: "entries", title: "Rules list", hint: "Abilities, items, weapons… the character has, from the rules database.", group: "rules", icon: "❖" },
  { kind: "text", title: "Text box", hint: "A free text box with your own title.", group: "own", icon: "¶" },
];

const KINDS = new Set(BLOCK_KINDS.map((b) => b.kind));

/** Keep in step with public.default_sheet_layout() in migration 0011. */
export const DEFAULT_LAYOUT: SheetLayout = {
  blocks: [
    { id: "vitals", kind: "vitals", title: "Vitals", overview: true },
    { id: "abilities", kind: "abilities", title: "Abilities", overview: true },
    { id: "saves", kind: "saves", title: "Saving throws", overview: true },
    { id: "senses", kind: "senses", title: "Senses", overview: false },
    { id: "proficiencies", kind: "proficiencies", title: "Proficiencies & training", overview: false },
    { id: "skills", kind: "skills", title: "Skills", overview: false },
    { id: "attacks", kind: "attacks", title: "Actions", overview: false },
    { id: "features", kind: "features", title: "Features & traits", overview: false },
    { id: "inventory", kind: "inventory", title: "Inventory", overview: false },
    { id: "spells", kind: "spells", title: "Spells", overview: false },
    { id: "notes", kind: "notes", title: "Notes", overview: false },
  ],
};

export function newBlockId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function str(v: unknown, max: number): string {
  return String(v ?? "").slice(0, max);
}

/** Shapes an untrusted layout (from the GM's editor) into a valid one. */
export function cleanLayout(v: unknown): SheetLayout {
  const raw = (v ?? {}) as { blocks?: unknown };
  const list = Array.isArray(raw.blocks) ? raw.blocks.slice(0, 60) : [];
  const seen = new Set<string>();
  const blocks: SheetBlock[] = [];
  for (const item of list) {
    const b = (item ?? {}) as Partial<SheetBlock>;
    if (!b.kind || !KINDS.has(b.kind)) continue;
    let id = str(b.id, 20).replace(/[^a-z0-9_-]/gi, "") || newBlockId();
    while (seen.has(id)) id = newBlockId();
    seen.add(id);
    const block: SheetBlock = {
      id,
      kind: b.kind,
      title: str(b.title, 80).trim() || BLOCK_KINDS.find((k) => k.kind === b.kind)!.title,
      overview: Boolean(b.overview),
    };
    const zone = (b as Partial<SheetBlock>).zone;
    if (zone && (ZONES as string[]).includes(zone) && zone !== ZONE_OF[b.kind]) block.zone = zone;
    if (b.kind === "bar") {
      block.value = str(b.value, 80).trim() || "HP";
      block.max = str(b.max, 80).trim() || "Max HP";
    }
    if (b.kind === "skillbars") {
      const tag = str(b.tag, 40).trim();
      if (tag) block.tag = tag;
    }
    if (b.kind === "entries") block.entryKind = ENTRY_KINDS.has(b.entryKind as EntryKind) ? (b.entryKind as EntryKind) : "ability";
    if (b.kind === "fields") {
      const fieldIds = new Set<string>();
      block.fields = (Array.isArray(b.fields) ? b.fields.slice(0, 40) : [])
        .map((f) => {
          let fid = str(f?.id, 20).replace(/[^a-z0-9_-]/gi, "") || newBlockId();
          while (fieldIds.has(fid)) fid = newBlockId();
          fieldIds.add(fid);
          const field: SheetField = { id: fid, label: str(f?.label, 60).trim(), type: f?.type === "text" ? "text" : "number" };
          const formula = field.type === "number" ? str(f?.formula, 500).trim() : "";
          if (formula) field.formula = formula;
          return field;
        })
        .filter((f) => f.label);
    }
    blocks.push(block);
  }
  const out: SheetLayout = { blocks };
  const r = (raw as { rules?: Partial<SheetRules> }).rules;
  if (r && r.mode === "tags") {
    const tags = [...new Set((Array.isArray(r.tags) ? r.tags : []).map((x) => str(x, 40).trim()).filter(Boolean))].slice(0, 40);
    out.rules = { mode: "tags", tags };
  }
  return out;
}

/** The layout a character is shown with: its template's, or the classic one. */
export function layoutOf(template: Pick<SheetTemplate, "layout"> | null | undefined): SheetLayout {
  return template ? cleanLayout(template.layout) : DEFAULT_LAYOUT;
}
