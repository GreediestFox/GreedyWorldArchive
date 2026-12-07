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
  | "text";

export type SheetField = { id: string; label: string; type: "number" | "text" };

export type SheetBlock = {
  id: string;
  kind: BlockKind;
  title: string;
  /** Also shown on the small character overview, not only the full sheet. */
  overview: boolean;
  /** Only for kind "fields": the GM's own values (kept in characters.sheet_data). */
  fields?: SheetField[];
};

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
export const BLOCK_KINDS: { kind: BlockKind; title: string; hint: string }[] = [
  { kind: "vitals", title: "Vitals", hint: "Hit points, armor, initiative, speed, proficiency bonus." },
  { kind: "abilities", title: "Abilities", hint: "The six ability scores with their modifiers." },
  { kind: "saves", title: "Saving throws", hint: "One save per ability, marked when proficient." },
  { kind: "skills", title: "Skills", hint: "The skill list with proficiency and bonus." },
  { kind: "senses", title: "Senses", hint: "Passive perception, investigation and insight." },
  { kind: "proficiencies", title: "Proficiencies & training", hint: "Armor, weapons, tools, languages." },
  { kind: "attacks", title: "Actions", hint: "Attacks with bonus and damage." },
  { kind: "features", title: "Features & traits", hint: "Class and species features." },
  { kind: "inventory", title: "Inventory", hint: "Items, weight and money." },
  { kind: "spells", title: "Spells", hint: "Spell slots, save DC and the spell list." },
  { kind: "notes", title: "Notes", hint: "The character's free notes." },
  { kind: "fields", title: "Own values", hint: "Your own named values (numbers or short text), for stats 5e doesn't have." },
  { kind: "text", title: "Text box", hint: "A free text box with your own title." },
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
    if (b.kind === "fields") {
      const fieldIds = new Set<string>();
      block.fields = (Array.isArray(b.fields) ? b.fields.slice(0, 40) : [])
        .map((f) => {
          let fid = str(f?.id, 20).replace(/[^a-z0-9_-]/gi, "") || newBlockId();
          while (fieldIds.has(fid)) fid = newBlockId();
          fieldIds.add(fid);
          return { id: fid, label: str(f?.label, 60).trim(), type: f?.type === "text" ? "text" : "number" } as SheetField;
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
