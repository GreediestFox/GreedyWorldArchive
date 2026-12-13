"use server";

import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";
import { refKey } from "@/lib/formula";
import { cleanEntryInput, newId } from "@/modules/rules/types";
import { cleanSettings, cleanState, EMPTY_STATE, isZone, type CharacterDcs, type Injury } from "./dcs";
import { DCS_DEFAULTS } from "./defaults";
import { spend } from "@/modules/rules/ammo";
import type { Owned } from "@/modules/rules/gear";

// The DCS tables are the GM's: Row Level Security (is_campaign_gm, so a
// locked GM side can't write either) decides; these shape input and report.

const missing = (e: { code?: string } | null) => !!e && (e.code === "42P01" || e.code === "PGRST205" || e.code === "PGRST204" || e.code === "42703");

function paths(campaignId: string) {
  revalidatePath(`/gm/${campaignId}`);
  revalidatePath(`/campaigns/${campaignId}`, "layout");
}

export async function saveDcsSettings(campaignId: string, input: unknown): Promise<{ error?: string }> {
  const t = await getT();
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("dcs_settings")
    .upsert({ campaign_id: campaignId, settings: cleanSettings(input), updated_at: new Date().toISOString() });
  if (error) return { error: missing(error) ? t("The database update 0015 has not been run yet.") : error.code === "42501" ? t("Only the GM can change this.") : error.message };
  paths(campaignId);
  return {};
}

async function readState(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], characterId: string) {
  const { data, error } = await supabase.from("character_dcs").select("*").eq("character_id", characterId).maybeSingle();
  return { state: data ? cleanState(data) : EMPTY_STATE, error };
}

async function writeState(campaignId: string, characterId: string, s: CharacterDcs) {
  const { supabase } = await requireUser();
  return supabase.from("character_dcs").upsert({
    character_id: characterId,
    campaign_id: campaignId,
    hp: s.hp,
    hp_max: s.hp_max,
    tracks: s.tracks,
    armor: s.armor,
    injuries: s.injuries,
    updated_at: new Date().toISOString(),
  });
}

/** GM: save a character's HP, tracks, armour condition and injuries as edited. */
export async function saveCharacterDcs(campaignId: string, characterId: string, input: unknown): Promise<{ error?: string }> {
  const t = await getT();
  const { error } = await writeState(campaignId, characterId, cleanState(input));
  if (error) return { error: missing(error) ? t("The database update 0015 has not been run yet.") : error.code === "42501" ? t("Only the GM can change this.") : error.message };
  paths(campaignId);
  return {};
}

export type ApplyHit = {
  characterId: string | null;
  targetName: string;
  damage: number;
  /** The character's max HP as the calculator worked it out (sheet formula); a saved Max HP wins. */
  hpMax?: number;
  zone: string;
  /** Condition lost per armour item and layer in the hit zone. */
  wear: { itemId: string; layerId: string; loss: number }[];
  injury?: Partial<Injury> | null;
  summary: string;
  detail: Record<string, unknown>;
  /** EP01 ballistics: rounds the attack fired, taken out of the attacker's gun (once per attack). */
  spend?: Spend | null;
};
export type Spend = { characterId: string; uid: string; n: number };

/** Takes fired rounds out of a gun's magazine on the attacker's character (GM or owner, by RLS). */
async function spendRounds(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], sp: Spend): Promise<string | null> {
  const n = Math.max(0, Math.min(999, Math.floor(Number(sp.n) || 0)));
  if (!n || !/^[0-9a-f-]{36}$/i.test(String(sp.characterId))) return null;
  const { data: c } = await supabase.from("characters").select("rule_owned").eq("id", sp.characterId).maybeSingle<{ rule_owned: Owned[] | null }>();
  if (!c) return null;
  const next = spend(Array.isArray(c.rule_owned) ? c.rule_owned : [], String(sp.uid).slice(0, 20), n);
  const { error } = await supabase.from("characters").update({ rule_owned: next, updated_at: new Date().toISOString() }).eq("id", sp.characterId);
  return error ? error.message : null;
}

/**
 * GM: put a worked-out hit on the record: HP down, armour condition down in
 * the hit zone, an injury if the GM added one, and the steps in the hit log.
 * Applied to the character's current values, so two hits in a row add up.
 */
export async function applyHit(campaignId: string, hit: ApplyHit): Promise<{ error?: string }> {
  const t = await getT();
  const { supabase } = await requireUser();
  if (hit.spend) {
    const e = await spendRounds(supabase, hit.spend);
    if (e) return { error: e };
  }
  const zone = isZone(hit.zone) ? hit.zone : null;
  if (hit.characterId && zone) {
    const { state, error: e0 } = await readState(supabase, hit.characterId);
    if (e0) return { error: missing(e0) ? t("The database update 0015 has not been run yet.") : e0.message };
    const { data: settingsRow } = await supabase.from("dcs_settings").select("settings").eq("campaign_id", campaignId).maybeSingle<{ settings: unknown }>();
    const fromSheet = Number(hit.hpMax);
    const max = state.hp_max ?? (Number.isFinite(fromSheet) && fromSheet >= 1 ? Math.min(9999, Math.round(fromSheet)) : cleanSettings(settingsRow?.settings).hp);
    const dmg = Math.max(0, Math.round(Number(hit.damage) || 0));
    const next: CharacterDcs = { ...state, hp: Math.max(0, Math.min(max, state.hp ?? max) - dmg), armor: { ...state.armor } };
    for (const w of (Array.isArray(hit.wear) ? hit.wear : []).slice(0, 40)) {
      const loss = Math.max(0, Math.round(Number(w.loss) || 0));
      if (!loss || !/^[0-9a-f-]{36}$/i.test(String(w.itemId))) continue;
      const a = next.armor[w.itemId] ?? { equipped: true, con: {} };
      const per = { ...(a.con[zone] ?? {}) };
      const lid = String(w.layerId).slice(0, 20);
      per[lid] = Math.max(0, (per[lid] ?? 100) - loss);
      next.armor[w.itemId] = { ...a, con: { ...a.con, [zone]: per } };
    }
    if (hit.injury) next.injuries = [...state.injuries, { ...hit.injury, id: newId(), at: new Date().toISOString() } as Injury];
    const { error } = await writeState(campaignId, hit.characterId, cleanState(next));
    if (error) return { error: error.code === "42501" ? t("Only the GM can change this.") : error.message };
  }
  const { error: e2 } = await supabase.from("dcs_hits").insert({
    campaign_id: campaignId,
    character_id: hit.characterId,
    target_name: String(hit.targetName ?? "").slice(0, 120),
    summary: String(hit.summary ?? "").slice(0, 500),
    detail: hit.detail && typeof hit.detail === "object" ? hit.detail : {},
  });
  if (e2) return { error: missing(e2) ? t("The database update 0015 has not been run yet.") : e2.code === "42501" ? t("Only the GM can change this.") : e2.message };
  paths(campaignId);
  return {};
}

/**
 * GM: an attack that did no damage (missed, jammed, suppressive fire): the
 * rounds come out of the gun and it goes into the hit log.
 */
export async function recordShots(campaignId: string, input: { targetId: string | null; targetName: string; summary: string; detail: Record<string, unknown>; spend: Spend | null }): Promise<{ error?: string }> {
  const t = await getT();
  const { supabase } = await requireUser();
  if (input.spend) {
    const e = await spendRounds(supabase, input.spend);
    if (e) return { error: e };
  }
  const { error } = await supabase.from("dcs_hits").insert({
    campaign_id: campaignId,
    character_id: input.targetId && /^[0-9a-f-]{36}$/i.test(input.targetId) ? input.targetId : null,
    target_name: String(input.targetName ?? "").slice(0, 120),
    summary: String(input.summary ?? "").slice(0, 500),
    detail: input.detail && typeof input.detail === "object" ? input.detail : {},
  });
  if (error) return { error: missing(error) ? t("The database update 0015 has not been run yet.") : error.code === "42501" ? t("Only the GM can change this.") : error.message };
  paths(campaignId);
  return {};
}

export async function deleteHit(campaignId: string, hitId: string) {
  const { supabase } = await requireUser();
  await supabase.from("dcs_hits").delete().eq("id", hitId).eq("campaign_id", campaignId);
  paths(campaignId);
}

/**
 * GM: add the EP01 damage types, materials, sample armour and weapons and
 * the armour perks. Entries whose reference name exists are left alone,
 * except that an existing damage type without DCS values gets them.
 */
export async function addDcsDefaults(campaignId: string, _prev: FormState): Promise<FormState & { added?: number }> {
  const t = await getT();
  const { supabase } = await requireUser();
  const { data: have, error: e1 } = await supabase
    .from("rule_entries").select("id, ref, name, kind, dcs").eq("campaign_id", campaignId)
    .returns<{ id: string; ref: string; name: string; kind: string; dcs: Record<string, unknown> | null }[]>();
  if (e1) return { error: missing(e1) ? t("The database update 0015 has not been run yet.") : e1.message };
  const taken = new Map<string, NonNullable<typeof have>[number]>();
  for (const e of have ?? []) { taken.set(refKey(e.ref), e); taken.set(refKey(e.name), e); }
  const fresh = DCS_DEFAULTS.filter((p) => !taken.has(refKey(p.name)));
  for (const p of DCS_DEFAULTS) {
    const old = taken.get(refKey(p.name));
    if (old && old.kind === p.kind && p.dcs && (!old.dcs || !Object.keys(old.dcs).length)) {
      await supabase.from("rule_entries").update({ dcs: p.dcs }).eq("id", old.id);
    }
  }
  if (!fresh.length) { paths(campaignId); return { ok: true, added: 0 }; }
  // Every row names the same columns (a bulk insert fills missing ones with null).
  const rows = fresh.map((p, i) => ({
    campaign_id: campaignId,
    sort: 100 + i,
    dcs: {},
    ...cleanEntryInput({
      kind: p.kind,
      name: p.name,
      ref: p.name,
      short_desc: p.short_desc,
      data: p.data ?? {},
      dcs: p.dcs ?? {},
      tags: ["EP01"],
      effects: (p.effects ?? []).map(([target, op, formula]) => ({ id: newId(), target, op, formula })),
    }),
  }));
  let { error } = await supabase.from("rule_entries").insert(rows);
  if (error?.code === "23514" && rows.some((r) => r.kind === "ammo")) {
    // Without 0017 the ammunition can't be stored: add the rest and say why it's missing.
    const rest = rows.filter((r) => r.kind !== "ammo");
    ({ error } = rest.length ? await supabase.from("rule_entries").insert(rest) : { error: null });
    if (!error) { paths(campaignId); return { error: t("The database update 0017 has not been run yet."), added: rest.length }; }
  }
  if (error) {
    if (missing(error) || error.code === "23514") return { error: t("The database update 0015 has not been run yet.") };
    return { error: error.code === "42501" ? t("Only the GM can change the rules.") : error.message };
  }
  paths(campaignId);
  return { ok: true, added: rows.length };
}
