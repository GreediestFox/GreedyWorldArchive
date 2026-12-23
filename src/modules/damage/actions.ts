"use server";

import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";
import { refKey } from "@/lib/formula";
import { cleanEntryInput, newId, type RuleEntry } from "@/modules/rules/types";
import { cleanSettings, cleanState, EMPTY_STATE, isZone, type CharacterDcs, type Injury } from "./dcs";
import { DCS_DEFAULTS } from "./defaults";
import { autoReload, fillAllGuns, spend, wearGun } from "@/modules/rules/ammo";
import { loadEntries } from "@/modules/rules/data";
import { turnOf, type Battle, type Combat } from "./combat";
import type { Owned } from "@/modules/rules/gear";
import { bleedingEntry, putStatuses, tickCampaignStatuses, type StatusAdd } from "./status-store";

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
  // The battle isn't the form's: keep the one saved.
  const { data: now } = await supabase.from("dcs_settings").select("settings").eq("campaign_id", campaignId).maybeSingle<{ settings: unknown }>();
  const settings = { ...cleanSettings(input), battle: cleanSettings(now?.settings).battle };
  const { error } = await supabase
    .from("dcs_settings")
    .upsert({ campaign_id: campaignId, settings, updated_at: new Date().toISOString() });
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
  /** Status effects the hit causes (saves already rolled on the page). */
  statuses?: StatusAdd[];
};
export type Spend = { characterId: string; uid: string; n: number; /** In a battle: the shot costs an action; a bolt-action gun then needs cycling. */ turn?: { bolt: boolean } };

/** Takes fired rounds out of a gun's magazine on the attacker's character (GM or owner, by RLS). */
async function spendRounds(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], sp: Spend): Promise<string | null> {
  const n = Math.max(0, Math.min(999, Math.floor(Number(sp.n) || 0)));
  if (!n || !/^[0-9a-f-]{36}$/i.test(String(sp.characterId))) return null;
  const { data: c } = await supabase.from("characters").select("campaign_id, rule_owned").eq("id", sp.characterId).maybeSingle<{ campaign_id: string; rule_owned: Owned[] | null }>();
  if (!c) return null;
  const owned = Array.isArray(c.rule_owned) ? c.rule_owned : [];
  const gunUid = String(sp.uid).slice(0, 20);
  const piece = owned.find((o) => o.uid === gunUid);
  let next = spend(owned, gunUid, n);
  // Every round fired wears the gun down a little.
  const fired = Math.min(n, piece?.mag?.n ?? 0);
  if (piece && fired > 0) {
    const [s, { data: gun }] = await Promise.all([
      battleOf(supabase, c.campaign_id),
      supabase.from("rule_entries").select("id, kind, data, dcs").eq("id", piece.entryId).maybeSingle<Pick<RuleEntry, "id" | "kind" | "data" | "dcs">>(),
    ]);
    if (gun) next = wearGun(next, gunUid, gun, fired, s.gunWear);
  }
  const { error } = await supabase.from("characters").update({ rule_owned: next, updated_at: new Date().toISOString() }).eq("id", sp.characterId);
  if (error) return error.message;
  if (sp.turn) {
    return spendTurn(supabase, sp.characterId, "ap", (c) => (sp.turn!.bolt ? { ...c, cycle: [...new Set([...c.cycle, gunUid])] } : c));
  }
  return null;
}

type Sb = Awaited<ReturnType<typeof requireUser>>["supabase"];

async function battleOf(supabase: Sb, campaignId: string) {
  const { data } = await supabase.from("dcs_settings").select("settings").eq("campaign_id", campaignId).maybeSingle<{ settings: unknown }>();
  return cleanSettings(data?.settings);
}

/**
 * Spends one action ("ap") or movement point ("move") of a character in the
 * running battle and applies change to their turn. Outside a battle it only
 * applies the change. Returns an error text, or null.
 */
async function spendTurn(supabase: Sb, characterId: string, cost: "ap" | "move" | "none", change: (c: Combat) => Combat = (c) => c): Promise<string | null> {
  const t = await getT();
  const { data: ch } = await supabase.from("characters").select("campaign_id").eq("id", characterId).maybeSingle<{ campaign_id: string }>();
  if (!ch) return null;
  const s = await battleOf(supabase, ch.campaign_id);
  if (!s.battle.active) return null;
  const { state, error } = await readState(supabase, characterId);
  if (error) return missing(error) ? t("The database update 0015 has not been run yet.") : error.message;
  let turn = turnOf(state.tracks.combat, s.battle, s);
  if (cost !== "none") {
    if (turn[cost] <= 0) return cost === "ap" ? t("No action left this round.") : t("No movement left this round.");
    turn = { ...turn, [cost]: turn[cost] - 1 };
  }
  turn = change(turn);
  const { error: e2 } = await writeState(ch.campaign_id, characterId, cleanState({ ...state, tracks: { ...state.tracks, combat: turn } }));
  return e2 ? (e2.code === "42501" ? t("Only the GM can change this.") : e2.message) : null;
}

/** Every character's guns of the campaign topped up from their inventory. */
async function fillCampaignGuns(supabase: Sb, campaignId: string) {
  const [{ entries }, { data: chars }] = await Promise.all([
    loadEntries(supabase, campaignId),
    supabase.from("characters").select("id, rule_owned").eq("campaign_id", campaignId).returns<{ id: string; rule_owned: Owned[] | null }[]>(),
  ]);
  const byId = new Map(entries.map((e) => [e.id, e]));
  for (const c of chars ?? []) {
    const owned = Array.isArray(c.rule_owned) ? c.rule_owned : [];
    const next = fillAllGuns(owned, byId);
    if (JSON.stringify(next) !== JSON.stringify(owned))
      await supabase.from("characters").update({ rule_owned: next, updated_at: new Date().toISOString() }).eq("id", c.id);
  }
}

/**
 * GM: start a battle (round 1, everyone full points, magazines filled from
 * the inventory), go to the next round, or end it (magazines filled again,
 * so nobody forgets to reload).
 */
export async function battleStep(campaignId: string, step: "start" | "next" | "end"): Promise<{ error?: string }> {
  const t = await getT();
  const { supabase } = await requireUser();
  const s = await battleOf(supabase, campaignId);
  let battle: Battle = s.battle;
  if (step === "start") battle = { active: true, round: 1, id: newId() };
  else if (step === "next") { if (!battle.active) return { error: t("No battle is running.") }; battle = { ...battle, round: battle.round + 1 }; }
  else battle = { ...battle, active: false };
  const { error } = await supabase.from("dcs_settings").upsert({ campaign_id: campaignId, settings: { ...s, battle }, updated_at: new Date().toISOString() });
  if (error) return { error: missing(error) ? t("The database update 0015 has not been run yet.") : error.code === "42501" ? t("Only the GM can change this.") : error.message };
  if (step !== "next") await fillCampaignGuns(supabase, campaignId);
  // Status effects: a new round does their damage and counts them down; every round (and round 1) loses their points.
  if (step !== "end") await tickCampaignStatuses(supabase, campaignId, step === "next");
  paths(campaignId);
  return {};
}

/**
 * GM, in a battle: Nachladen (1 action: the same ammunition first, then
 * another that fits; the rounds come out of the inventory), Repetieren
 * (1 action, a bolt-action gun is ready again), a move, or another action.
 */
export async function combatStep(campaignId: string, characterId: string, step: "reload" | "cycle" | "move" | "act", uid?: string): Promise<{ error?: string; loaded?: number }> {
  const t = await getT();
  const { supabase } = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(characterId)) return { error: t("Not found.") };
  const gunUid = String(uid ?? "").slice(0, 20);
  if (step === "reload") {
    const [{ entries }, { data: c }] = await Promise.all([
      loadEntries(supabase, campaignId),
      supabase.from("characters").select("rule_owned").eq("id", characterId).maybeSingle<{ rule_owned: Owned[] | null }>(),
    ]);
    if (!c) return { error: t("Not found.") };
    const r = autoReload(Array.isArray(c.rule_owned) ? c.rule_owned : [], gunUid, new Map(entries.map((e) => [e.id, e])));
    if (!r.loaded) return { error: t("No fitting ammunition left in the inventory.") };
    const e0 = await spendTurn(supabase, characterId, "ap");
    if (e0) return { error: e0 };
    const { error } = await supabase.from("characters").update({ rule_owned: r.owned, updated_at: new Date().toISOString() }).eq("id", characterId);
    if (error) return { error: error.message };
    paths(campaignId);
    return { loaded: r.loaded };
  }
  const e = step === "cycle"
    ? await spendTurn(supabase, characterId, "ap", (x) => ({ ...x, cycle: x.cycle.filter((u) => u !== gunUid) }))
    : await spendTurn(supabase, characterId, step === "move" ? "move" : "ap");
  if (e) return { error: e };
  paths(campaignId);
  return {};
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
  if (hit.characterId) {
    // Status effects: what the weapon / ammunition causes, and the wound's bleeding into the bleeding status.
    const adds: StatusAdd[] = Array.isArray(hit.statuses) ? hit.statuses.slice(0, 20) : [];
    const bleed = Math.max(0, Math.round(Number(hit.injury?.bleed) || 0));
    if (bleed > 0 || adds.length) {
      const { entries } = await loadEntries(supabase, campaignId);
      if (bleed > 0) {
        const b = await bleedingEntry(supabase, campaignId, entries);
        if ("error" in b) return { error: b.error };
        if (!entries.some((e) => e.id === b.id)) entries.push(b);
        adds.push({ entryId: b.id, amount: bleed, from: String(hit.injury?.type ?? "").slice(0, 80) });
      }
      const e3 = await putStatuses(supabase, campaignId, hit.characterId, adds, entries);
      if (e3) return { error: e3 };
    }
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
 * rounds come out of the gun and it goes into the hit log. A jam (jammedId:
 * the attacker) costs an action in a battle, but no rounds.
 */
export async function recordShots(campaignId: string, input: { targetId: string | null; targetName: string; summary: string; detail: Record<string, unknown>; spend: Spend | null; jammedId?: string | null }): Promise<{ error?: string }> {
  const t = await getT();
  const { supabase } = await requireUser();
  if (input.spend) {
    const e = await spendRounds(supabase, input.spend);
    if (e) return { error: e };
  } else if (input.jammedId && /^[0-9a-f-]{36}$/i.test(input.jammedId)) {
    const e = await spendTurn(supabase, input.jammedId, "ap");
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
  if (error?.code === "23514" && rows.some((r) => r.kind === "status")) {
    // Without 0019 the status effects can't be stored: add the rest and say why they're missing.
    const rest = rows.filter((r) => r.kind !== "status");
    ({ error } = rest.length ? await supabase.from("rule_entries").insert(rest) : { error: null });
    if (!error) { paths(campaignId); return { error: t("The database update 0019 has not been run yet."), added: rest.length }; }
  }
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
  // What new items cause, by the statuses' names (they have ids only now).
  const withApplies = fresh.filter((p) => p.applies?.length);
  if (withApplies.length) {
    const { entries } = await loadEntries(supabase, campaignId);
    const idOf = (n: string) => entries.find((e) => e.kind === "status" && refKey(e.name) === refKey(n))?.id;
    for (const p of withApplies) {
      const me = entries.find((e) => e.kind === p.kind && refKey(e.name) === refKey(p.name));
      const applies = p.applies!.flatMap(([n, rounds, save, dc]) => { const id = idOf(n); return id ? [{ id: newId(), status: id, rounds, amount: null, save, dc }] : []; });
      if (me && applies.length) await supabase.from("rule_entries").update({ applies }).eq("id", me.id);
    }
  }
  paths(campaignId);
  return { ok: true, added: rows.length };
}
