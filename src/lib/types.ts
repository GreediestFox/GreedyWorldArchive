export type Role = "gm" | "player" | "observer";

export const ROLE_LABELS: Record<Role, string> = { gm: "GM", player: "Player", observer: "Observer" };

export type SessionNote = {
  id: string;
  campaign_id: string;
  title: string;
  body: string;
  session_date: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type FileKind = "region_map" | "battlemap" | "lore" | "handout" | "other";

export const FILE_KINDS: { value: FileKind; label: string }[] = [
  { value: "region_map", label: "Regional map" },
  { value: "battlemap", label: "Battlemap" },
  { value: "lore", label: "Lore document" },
  { value: "handout", label: "Handout" },
  { value: "other", label: "Other" },
];

export function kindLabel(kind: FileKind): string {
  return FILE_KINDS.find((k) => k.value === kind)?.label ?? "Other";
}

export function isFileKind(value: unknown): value is FileKind {
  return FILE_KINDS.some((k) => k.value === value);
}

export type Campaign = {
  id: string;
  name: string;
  description: string;
  invite_code: string;
  created_by: string;
  created_at: string;
};

export type CampaignFile = {
  id: string;
  campaign_id: string;
  kind: FileKind;
  title: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  description: string;
  tags: string[];
  visible_to_players: boolean;
  uploaded_by: string;
  created_at: string;
  updated_at: string;
};

export type LoreEntry = {
  id: string;
  campaign_id: string;
  title: string;
  body: string;
  visible_to_players: boolean;
  created_at: string;
  updated_at: string;
};

export const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;
export type Ability = (typeof ABILITIES)[number];

export type InventoryItem = {
  id: string;
  name: string;
  qty: number;
  weight: number;
  equipped: boolean;
  notes: string;
};

export type Attack = {
  id: string;
  name: string;
  bonus: string; // e.g. "+5"
  damage: string; // e.g. "1d8+3 slashing"
};

export type Currency = { cp: number; sp: number; ep: number; gp: number; pp: number };

export type SpellSlots = Partial<Record<string, { max: number; used: number }>>;

export type Character = {
  id: string;
  campaign_id: string;
  owner_id: string;
  name: string;
  ancestry: string;
  class_name: string;
  subclass: string;
  background: string;
  alignment: string;
  level: number;
  experience: number;
  hp_current: number;
  hp_max: number;
  hp_temp: number;
  hit_die: number;
  hit_dice_used: number;
  death_saves: { successes: number; failures: number };
  armor_class: number;
  speed: number;
  initiative_bonus: number | null;
  abilities: Record<Ability, number>;
  save_proficiencies: Ability[];
  skills: Partial<Record<string, 1 | 2>>;
  conditions: string[];
  inspiration: boolean;
  inventory: InventoryItem[];
  currency: Currency;
  attacks: Attack[];
  features: string;
  proficiencies_text: string;
  spellcasting_ability: "int" | "wis" | "cha" | null;
  spell_slots: SpellSlots;
  spells: string;
  notes: string;
  token_color: string;
  token_label: string;
  token_size: number;
  token_image_path: string | null;
  /** The sheet template it was made with (migration 0011); null = classic. */
  template_id?: string | null;
  /** Values of the template's own fields, by field id. */
  sheet_data?: Record<string, string | number>;
  /** Rules entries the character has (migration 0013); points go onto skill bars. */
  rule_owned?: { entryId: string; points?: number; qty?: number; where?: "worn" | "hands" | "pack" }[];
  updated_at: string;
};

export function abilityModifier(score: number): string {
  const mod = Math.floor((score - 10) / 2);
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

export function abilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function signed(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

export type QuestStatus = "open" | "done" | "failed";

export const QUEST_STATUSES: { value: QuestStatus; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "done", label: "Done" },
  { value: "failed", label: "Failed" },
];

export type Quest = {
  id: string;
  campaign_id: string;
  title: string;
  description: string;
  status: QuestStatus;
  npc_id: string | null;
  visible_to_players: boolean;
  created_at: string;
  updated_at: string;
};

export type NotebookPage = {
  id: string;
  campaign_id: string;
  user_id: string;
  title: string;
  body: string;
  drawing: string | null;
  created_at: string;
  updated_at: string;
};
