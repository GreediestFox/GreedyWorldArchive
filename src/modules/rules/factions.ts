// Factions (migration 0018): entries of kind "faction" with a symbol or flag
// (the entry's picture) and lore. Weapons, armour and items name one in
// data.faction; a character wearing or holding such gear is taken for one of
// them. The GM decides what that means at the table (a guard waves them
// through, a cage-fight crowd turns on a corpo suit). Pure.

import { refKey } from "@/lib/formula";
import { GEAR_KINDS, pieceName, type Owned } from "./gear";
import type { RuleEntry } from "./types";

type F = Pick<RuleEntry, "id" | "kind" | "name" | "ref" | "icon_path">;
type G = Pick<RuleEntry, "id" | "kind" | "name" | "data">;

/** The faction whose flag a piece of gear carries, if any. */
export function factionOf<T extends F>(e: G | undefined, entries: T[]): T | undefined {
  const v = String(e?.data?.faction ?? "").trim();
  if (!v || !e || !GEAR_KINDS.has(e.kind)) return undefined;
  const k = refKey(v);
  return entries.find((f) => f.kind === "faction" && (refKey(f.ref || f.name) === k || refKey(f.name) === k));
}

/** Who the character is taken for: the factions of the equipped gear, most pieces first. */
export function seenAs<T extends F & G>(owned: Owned[], entries: T[]): { faction: T; pieces: string[] }[] {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const out = new Map<string, { faction: T; pieces: string[] }>();
  for (const o of owned) {
    if (!o.slot) continue;
    const e = byId.get(o.entryId);
    const f = factionOf(e, entries);
    if (!e || !f) continue;
    const row = out.get(f.id) ?? { faction: f, pieces: [] };
    row.pieces.push(pieceName(o, e));
    out.set(f.id, row);
  }
  return [...out.values()].sort((a, b) => b.pieces.length - a.pieces.length || a.faction.name.localeCompare(b.faction.name));
}
