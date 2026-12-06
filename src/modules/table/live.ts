/** Shared types and maths for the live session ("show this to the table"). */

import type { Role } from "@/lib/types";

/** Centre of the view as a fraction of the image (0..1) and zoom relative to "fit". */
export type View = { x: number; y: number; zoom: number };

export const FIT: View = { x: 0.5, y: 0.5, zoom: 1 };
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 10;

export type LiveSession = {
  campaign_id: string;
  file_id: string | null;
  lore_entry_id: string | null;
  view: View | null;
  grid: Grid | null;
  updated_by: string | null;
  updated_at: string;
};

/** What public.live_content() returns for the thing on the table. */
export type LiveContent =
  | {
      type: "file";
      id: string;
      kind: string;
      title: string;
      description: string;
      mime_type: string;
      storage_path: string;
      size_bytes: number;
    }
  | { type: "lore"; id: string; title: string; body: string };

/** Something the GM can put on the table. */
export type LiveChoice = {
  type: "file" | "lore";
  id: string;
  title: string;
  group: "Maps" | "Battlemaps" | "Handouts" | "Lore";
  detail: string;
  shared: boolean;
  tags: string[];
};

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n));
}

/** Makes any stored or incoming view safe to use. */
export function cleanView(v: unknown): View {
  if (!v || typeof v !== "object") return FIT;
  const o = v as Record<string, unknown>;
  const num = (x: unknown, d: number) => (typeof x === "number" && Number.isFinite(x) ? x : d);
  return {
    x: clamp(num(o.x, 0.5), 0, 1),
    y: clamp(num(o.y, 0.5), 0, 1),
    zoom: clamp(num(o.zoom, 1), MIN_ZOOM, MAX_ZOOM),
  };
}

export function sameView(a: View, b: View) {
  return Math.abs(a.x - b.x) < 1e-4 && Math.abs(a.y - b.y) < 1e-4 && Math.abs(a.zoom - b.zoom) < 1e-4;
}

/** A map's grid, in image pixels. `feet` is what one cell stands for. */
export type Grid = { size: number; ox: number; oy: number; feet: number };

export function cleanGrid(g: unknown): Grid | null {
  if (!g || typeof g !== "object") return null;
  const o = g as Record<string, unknown>;
  const num = (x: unknown, d: number) => (typeof x === "number" && Number.isFinite(x) ? x : d);
  const size = num(o.size, 0);
  if (size < 4) return null;
  return { size, ox: num(o.ox, 0), oy: num(o.oy, 0), feet: num(o.feet, 5) };
}

export type Token = {
  id: string;
  campaign_id: string;
  file_id: string;
  character_id: string | null;
  owner_id: string | null;
  label: string;
  color: string;
  x: number;
  y: number;
  size: number;
  /** Token picture in Storage (from a character or bestiary sheet). */
  image_path?: string | null;
  creature_id?: string | null;
  updated_at: string;
};

export type RollPart = {
  term: string;
  value: number;
  sides?: number;
  rolls?: number[];
  keep?: "h" | "l" | null;
};

export type ChatMessage = {
  id: string;
  campaign_id: string;
  user_id: string;
  body: string;
  roll: { formula: string; parts: RollPart[]; total: number } | null;
  to_gm: boolean;
  created_at: string;
};

export type PartyMember = {
  id: string;
  name: string;
  role: Role;
  color: string;
};

// Player colours, picked by user id so they stay the same in every session.
const COLORS = ["#e0432f", "#d9a441", "#5fd37a", "#4fb3d9", "#8f7ae0", "#d96bb0", "#e07f3a", "#9bc45a"];
export function colorFor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

export function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "?") + (words[1]?.[0] ?? "")).toUpperCase();
}
