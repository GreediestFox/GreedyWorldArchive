import { REFLEX_NAMES } from "./tactics";
import { turnOf, type Combat } from "./combat";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Character } from "@/lib/types";
import { characterBase } from "@/modules/rules/base-values";
import { loadEntries } from "@/modules/rules/data";
import { entriesForLayout } from "@/modules/rules/layout-entries";
import { computeSheet } from "@/modules/rules/engine";
import type { RuleEntry } from "@/modules/rules/types";
import { handlingFor, type Handling } from "@/modules/rules/weapons";
import { durabilityOf, normalizeGear, type Magazine } from "@/modules/rules/gear";
import { isBallistic } from "@/modules/rules/ammo";
import { activeStatuses, appliesOf, type StatusHits } from "@/modules/rules/status";
import { cleanLayout, type SheetTemplate } from "@/modules/characters/templates";
import {
  catalog, cleanSettings, cleanState, DODGE_PCT_NAMES, dodgeChance, EMPTY_STATE, gearMods, HP_MAX_NAMES, MIND_MAX_NAMES, MOD_NAMES, modBaseNames, readMods,
  type CharacterDcs, type DcsCatalog, type DcsMods, type DcsSettings,
} from "./dcs";

export type DcsCharacter = {
  id: string;
  name: string;
  owner_id: string;
  state: CharacterDcs;
  /** The GM has a record for this character (character_dcs row). */
  tracked: boolean;
  hpMax: number;
  hp: number;
  /** Max HP from a sheet value such as "Lebenspunkte max", if there is one. */
  hpFormula: number | null;
  /** Mind (Verstand): only when the sheet has "Verstand max". */
  mindMax: number | null;
  mind: number | null;
  /** Armour entries the character has (from "Skills & items"). */
  armor: RuleEntry[];
  weapons: RuleEntry[];
  mods: DcsMods;
  /** Per armour entry id: its own modifiers from tag bonuses (equipped armour with a tag a perk boosts). */
  armorMods: Record<string, DcsMods>;
  /** Guns (weapons with a calibre), per weapon entry id: the piece used (in the hands, else the first), its magazine and condition %. */
  guns: Record<string, { uid: string; mag: Magazine | null; cond: number | null }>;
  /** Attack bonus per weapon entry id: [Treffsicherheit] + the weapon's Fertigkeit. */
  handling: Record<string, Handling>;
  /** Suggested Evade parts from the sheet, when it has them. */
  agility: number | null;
  evade: number | null;
  /** Dodge chance in percent: a value "Ausweichen %" on the sheet, else worked out from Ausweichen. */
  dodge: number | null;
  accuracy: number | null;
  /** This battle's turn: actions and moves left, bolt guns to cycle (full points outside a battle). */
  turn: Combat;
  /** The sheet's Reflex / Fingerfertigkeit value (the save uses its modifier), null = none. */
  reflex: number | null;
  /** Active status effects (Geblendet, Blutung…). */
  statuses: StatusView[];
  /** The values status saves use (by the name the save names), where the sheet has them. */
  saves: Record<string, number>;
};

export type StatusView = { entryId: string; name: string; icon: string; short: string; rounds: number | null; damage: string; hits: StatusHits; ap: number; move: number; from: string };

export type DcsHit = { id: string; character_id: string | null; target_name: string; summary: string; detail: Record<string, unknown>; created_at: string };

/**
 * Everything the DCS pages need: settings, the rules catalog, and every
 * character with its HP, tracks, armour and perk modifiers worked out.
 * `missing` is true while migration 0015 has not been run.
 */
export async function loadDcs(supabase: SupabaseClient, campaignId: string, opts: { characterId?: string; hits?: number } = {}) {
  let chars = supabase.from("characters").select("*").eq("campaign_id", campaignId).order("name");
  if (opts.characterId) chars = chars.eq("id", opts.characterId);
  const [{ entries }, settingsRes, statesRes, charsRes, tplRes, hitsRes] = await Promise.all([
    loadEntries(supabase, campaignId),
    supabase.from("dcs_settings").select("settings").eq("campaign_id", campaignId).maybeSingle<{ settings: unknown }>(),
    supabase.from("character_dcs").select("*").eq("campaign_id", campaignId),
    chars.returns<Character[]>(),
    supabase.from("sheet_templates").select("id, layout").eq("campaign_id", campaignId).returns<Pick<SheetTemplate, "id" | "layout">[]>(),
    opts.hits
      ? (opts.characterId
        ? supabase.from("dcs_hits").select("*").eq("campaign_id", campaignId).eq("character_id", opts.characterId)
        : supabase.from("dcs_hits").select("*").eq("campaign_id", campaignId)
      ).order("created_at", { ascending: false }).limit(opts.hits).returns<DcsHit[]>()
      : Promise.resolve({ data: [] as DcsHit[], error: null }),
  ]);
  const missing = !!settingsRes.error || !!statesRes.error;
  const settings: DcsSettings = cleanSettings(settingsRes.data?.settings);
  const cat: DcsCatalog = catalog(entries);
  const typeNames = cat.types.map((t) => t.name);
  const layouts = new Map((tplRes.data ?? []).map((x) => [x.id, cleanLayout(x.layout)]));
  const states = new Map((statesRes.data ?? []).map((r: Record<string, unknown>) => [String(r.character_id), cleanState(r)]));
  const byId = new Map(entries.map((e) => [e.id, e]));
  const saveRefs = [...new Set(entries.flatMap((e) => appliesOf(e).map((a) => a.save)).filter(Boolean))];

  const characters: DcsCharacter[] = (charsRes.data ?? []).map((c) => {
    const saved = states.get(c.id) ?? EMPTY_STATE;
    // Armour put in the backpack or carried in the hands on Skills & items isn't worn.
    const state = { ...saved, armor: { ...saved.armor } };
    // Pieces of gear (several of one entry possible): armour counts as worn when one piece of it is.
    const owned = normalizeGear(Array.isArray(c.rule_owned) ? c.rule_owned : [], entries);
    const wornArmor = new Set(owned.filter((o) => o.where === "worn").map((o) => o.entryId));
    for (const o of owned)
      if (byId.get(o.entryId)?.kind === "armor" && !wornArmor.has(o.entryId)) state.armor[o.entryId] = { con: saved.armor[o.entryId]?.con ?? {}, equipped: false };
    const layout = c.template_id ? layouts.get(c.template_id) ?? null : null;
    const base = characterBase(c, layout);
    for (const n of modBaseNames(typeNames)) if (!(n in base)) base[n] = 0;
    const result = computeSheet(base, entriesForLayout(entries, layout), owned);
    const get = (n: string) => result.get(n)?.value;
    const firstOf = (names: readonly string[]) => {
      for (const n of names) { const v = get(n); if (v !== undefined) return v; }
      return null;
    };
    const whole = (v: number | null) => (v === null || !Number.isFinite(v) ? null : Math.max(1, Math.round(v)));
    const hpFormula = whole(firstOf(HP_MAX_NAMES));
    const hpMax = state.hp_max ?? hpFormula ?? settings.hp;
    const mindMax = whole(firstOf(MIND_MAX_NAMES));
    const mind = mindMax === null ? null : Math.min(mindMax, state.tracks.mind ?? mindMax);
    const mine = [...result.owned].map((id) => byId.get(id)).filter((e): e is RuleEntry => !!e);
    return {
      id: c.id,
      name: c.name,
      owner_id: c.owner_id,
      state,
      tracked: states.has(c.id),
      hpMax,
      hp: Math.min(hpMax, state.hp ?? hpMax),
      hpFormula,
      mindMax,
      mind,
      armor: mine.filter((e) => e.kind === "armor"),
      weapons: mine.filter((e) => e.kind === "weapon"),
      mods: readMods(get, typeNames),
      armorMods: Object.fromEntries(
        mine.filter((e) => e.kind === "armor" && result.equipped(e.id))
          .map((e) => [e.id, gearMods(result.gearBonuses(e), typeNames)] as const)
          .filter((x): x is [string, DcsMods] => !!x[1]),
      ),
      guns: Object.fromEntries(entries.filter((e) => isBallistic(e)).flatMap((e) => {
        const pieces = owned.filter((o) => o.entryId === e.id && o.uid);
        const piece = pieces.find((o) => o.slot) ?? pieces[0];
        return piece ? [[e.id, { uid: piece.uid!, mag: piece.mag ?? null, cond: durabilityOf(piece, e)?.pct ?? null }] as const] : [];
      })),
      handling: Object.fromEntries(entries.filter((e) => e.kind === "weapon").map((e) => {
        // The piece in the hands (else any piece) brings its mods' bonuses.
        const pieces = owned.filter((o) => o.entryId === e.id);
        const piece = pieces.find((o) => o.slot) ?? pieces[0];
        return [e.id, handlingFor(e, result, result.owned.has(e.id), piece ? { o: piece, byId } : undefined)];
      })),
      agility: firstOf(MOD_NAMES.agility),
      evade: layout ? firstOf(MOD_NAMES.evade) : null,
      dodge: (() => {
        const own = firstOf(DODGE_PCT_NAMES);
        if (own !== null) return Math.round(Math.min(100, Math.max(0, own)));
        const ev = layout ? firstOf(MOD_NAMES.evade) : null;
        return ev !== null ? dodgeChance(ev) : null;
      })(),
      accuracy: firstOf(MOD_NAMES.accuracy),
      turn: turnOf(state.tracks.combat, settings.battle, settings),
      reflex: (() => {
        for (const n of REFLEX_NAMES) {
          const v = get(n);
          if (v !== undefined) return v;
        }
        return null;
      })(),
      statuses: activeStatuses(owned, byId).map((x) => ({
        entryId: x.entry.id, name: x.entry.name, icon: x.info.icon, short: x.entry.short_desc, rounds: x.line.rounds ?? null,
        damage: x.damage, hits: x.info.hits, ap: x.info.ap, move: x.info.move, from: x.line.from ?? "",
      })),
      saves: Object.fromEntries(saveRefs.flatMap((n) => {
        let v = get(n);
        // A save on "Reflex" also finds Reflexe / Fingerfertigkeit, as the arm-hit save does.
        if (v === undefined && (REFLEX_NAMES as readonly string[]).some((r) => r.toLowerCase() === n.toLowerCase()))
          for (const r of REFLEX_NAMES) { v = get(r); if (v !== undefined) break; }
        return v === undefined ? [] : [[n, v] as const];
      })),
    };
  });

  /** The GM saved DCS settings: the campaign uses the system. */
  const configured = !!settingsRes.data;
  return { settings, cat, entries, characters, hits: hitsRes.data ?? [], missing, configured };
}
