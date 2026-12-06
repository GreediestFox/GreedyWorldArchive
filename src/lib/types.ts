export type Role = "gm" | "player";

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

export type Character = {
  id: string;
  campaign_id: string;
  owner_id: string;
  name: string;
  ancestry: string;
  class_name: string;
  level: number;
  hp_current: number;
  hp_max: number;
  armor_class: number;
  abilities: Record<Ability, number>;
  notes: string;
  updated_at: string;
};

export function abilityModifier(score: number): string {
  const mod = Math.floor((score - 10) / 2);
  return mod >= 0 ? `+${mod}` : `${mod}`;
}
