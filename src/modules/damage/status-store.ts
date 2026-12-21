import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { loadEntries } from "@/modules/rules/data";
import type { Owned } from "@/modules/rules/gear";
import { addStatus, bleedingStatus, statusInfo, statusLoss, tickStatuses, type StatusHits } from "@/modules/rules/status";
import { cleanEntryInput, type RuleEntry } from "@/modules/rules/types";
import { turnOf } from "./combat";
import { cleanSettings, cleanState, EMPTY_STATE, parseDice, rollDice, type CharacterDcs } from "./dcs";
import { loadDcs } from "./data";

// Status effects on characters, server side (status.ts has the rules): put
// them on, make the campaign's bleeding status, and let a round pass. Active
// statuses live in characters.rule_owned; HP and tracks in character_dcs.
// Row Level Security (GM) decides who writes. Not actions themselves:
// status-actions.ts and actions.ts call these.

export type Sb = Awaited<ReturnType<typeof requireUser>>["supabase"];
export const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/i.test(String(v ?? ""));

export type StatusAdd = { entryId: string; rounds?: number | null; amount?: number | null; from?: string };

export const errText = async (e: { code?: string; message: string }) => {
  const t = await getT();
  if (e.code === "42501") return t("Only the GM can change this.");
  if (e.code === "23514" || e.code === "PGRST204" || e.code === "42703") return t("The database update 0019 has not been run yet.");
  return e.message;
};

/** In a running battle a new status's lost points count at once (a flashbang blinds now, not next round). */
async function loseNow(supabase: Sb, campaignId: string, characterId: string, ap: number, move: number) {
  if (!ap && !move) return;
  const { data: row } = await supabase.from("dcs_settings").select("settings").eq("campaign_id", campaignId).maybeSingle<{ settings: unknown }>();
  const s = cleanSettings(row?.settings);
  if (!s.battle.active) return;
  const { data } = await supabase.from("character_dcs").select("*").eq("character_id", characterId).maybeSingle();
  const state = data ? cleanState(data) : EMPTY_STATE;
  const turn = turnOf(state.tracks.combat, s.battle, s);
  const combat = { ...turn, ap: Math.max(0, turn.ap - ap), move: Math.max(0, turn.move - move) };
  await supabase.from("character_dcs").upsert({ character_id: characterId, campaign_id: campaignId, hp: state.hp, hp_max: state.hp_max, tracks: { ...state.tracks, combat }, armor: state.armor, injuries: state.injuries, updated_at: new Date().toISOString() });
}

/**
 * Puts statuses on one character (several in a row add up as the status
 * says). Returns an error text or null. Used by the hit calculator too.
 */
export async function putStatuses(supabase: Sb, campaignId: string, characterId: string, adds: StatusAdd[], entries?: RuleEntry[]): Promise<string | null> {
  if (!isUuid(characterId) || !adds.length) return null;
  const list = entries ?? (await loadEntries(supabase, campaignId)).entries;
  const byId = new Map(list.map((e) => [e.id, e]));
  const { data: c } = await supabase.from("characters").select("rule_owned").eq("id", characterId).eq("campaign_id", campaignId).maybeSingle<{ rule_owned: Owned[] | null }>();
  if (!c) return (await getT())("Not found.");
  let owned = Array.isArray(c.rule_owned) ? c.rule_owned : [];
  let ap = 0;
  let move = 0;
  for (const a of adds.slice(0, 20)) {
    const e = byId.get(String(a.entryId));
    if (!e || e.kind !== "status") continue;
    const had = owned.some((o) => o.entryId === e.id);
    owned = addStatus(owned, e, { rounds: num(a.rounds), amount: num(a.amount), from: String(a.from ?? "") });
    if (!had) { const i = statusInfo(e); ap += i.ap; move += i.move; }
  }
  const { error } = await supabase.from("characters").update({ rule_owned: owned, updated_at: new Date().toISOString() }).eq("id", characterId);
  if (error) return errText(error);
  await loseNow(supabase, campaignId, characterId, ap, move);
  return null;
}

export const num = (v: unknown) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(999, n)) : null;
};

/**
 * The campaign's bleeding status (Blutung). Made when the campaign has none:
 * 0 rounds (until treated), damage into blood loss, adds up per wound.
 */
export async function bleedingEntry(supabase: Sb, campaignId: string, entries: RuleEntry[]): Promise<RuleEntry | { error: string }> {
  const have = bleedingStatus(entries);
  if (have) return have;
  const row = {
    campaign_id: campaignId,
    sort: 900,
    ...cleanEntryInput({
      kind: "status",
      name: "Blutung",
      ref: "Blutung",
      short_desc: "Offene Wunden bluten jede Runde. Hält an, bis die Wunde versorgt ist.",
      data: { rounds: 0, hits: "blood", stack: "add", icon: "🩸" },
      tags: ["EP01"],
    }),
  };
  const { data, error } = await supabase.from("rule_entries").insert(row).select("*").single<RuleEntry>();
  if (error || !data) return { error: error ? await errText(error) : "?" };
  return { ...data, applies: [], reqs: [], unlocks: [], effects: [], milestones: [], tags: data.tags ?? [], data: data.data ?? {} };
}

const rollSrc = (src: string) => {
  const d = parseDice(src);
  return d ? rollDice(d).total : 0;
};

/**
 * A round passes for everyone (battle "Next round"; on "Start battle" only the
 * lost points count): status damage goes to HP
 * or its track, statuses count down, and the new round's action and movement
 * points lose what the statuses take. Returns the log lines.
 */
export async function tickCampaignStatuses(supabase: Sb, campaignId: string, tick = true): Promise<string[]> {
  const t = await getT();
  const { characters, entries, settings } = await loadDcs(supabase, campaignId);
  const byId = new Map(entries.map((e) => [e.id, e]));
  const { data: rows } = await supabase.from("characters").select("id, rule_owned").eq("campaign_id", campaignId).returns<{ id: string; rule_owned: Owned[] | null }[]>();
  const lines: string[] = [];
  for (const row of rows ?? []) {
    const owned = Array.isArray(row.rule_owned) ? row.rule_owned : [];
    if (!owned.some((o) => byId.get(o.entryId)?.kind === "status")) continue;
    const ch = characters.find((c) => c.id === row.id);
    if (!ch) continue;
    // tick = false (a battle starts): only the points of round 1.
    const r = tick ? tickStatuses(owned, byId, rollSrc) : { owned, ticks: [], damage: { hp: 0, blood: 0, mind: 0, rad: 0, chem: 0, fatigue: 0 } };
    if (tick) {
      const { error } = await supabase.from("characters").update({ rule_owned: r.owned, updated_at: new Date().toISOString() }).eq("id", row.id);
      if (error) continue;
    }
    const st: CharacterDcs = { ...ch.state, tracks: { ...ch.state.tracks } };
    const d = r.damage;
    if (d.hp) st.hp = Math.max(0, ch.hp - d.hp);
    if (d.mind && ch.mindMax !== null) st.tracks.mind = Math.max(0, (ch.mind ?? ch.mindMax) - d.mind);
    st.tracks.blood += d.blood;
    st.tracks.rad += d.rad;
    st.tracks.chem += d.chem;
    st.tracks.fatigue = Math.min(5, st.tracks.fatigue + d.fatigue);
    // The new round's points, less what the statuses still running take.
    const loss = statusLoss(r.owned, byId);
    if (settings.battle.active && (loss.ap || loss.move)) {
      const turn = turnOf(st.tracks.combat, settings.battle, settings);
      st.tracks.combat = { ...turn, ap: Math.max(0, turn.ap - loss.ap), move: Math.max(0, turn.move - loss.move) };
    }
    const changed = Object.values(d).some(Boolean) || loss.ap || loss.move;
    if (changed) {
      // Armour as saved (loadDcs marks unworn armour for the pages only).
      const { data: raw } = await supabase.from("character_dcs").select("armor").eq("character_id", row.id).maybeSingle<{ armor: unknown }>();
      const clean = cleanState({ ...st, armor: raw?.armor ?? {} });
      await supabase.from("character_dcs").upsert({ character_id: row.id, campaign_id: campaignId, hp: clean.hp, hp_max: clean.hp_max, tracks: clean.tracks, armor: clean.armor, injuries: clean.injuries, updated_at: new Date().toISOString() });
    }
    const unit: Record<StatusHits, string> = { hp: "HP", blood: "BP", mind: t("Mind"), rad: "RP", chem: t("Chemical exposure"), fatigue: t("Fatigue") };
    const bits = r.ticks.map((x) => `${x.name}${x.damage ? ` −${x.damage} ${unit[x.hits]}` : ""}${x.ended ? ` (${t("ended")})` : ""}`);
    if (bits.length) {
      const line = `${ch.name}: ${bits.join(", ")}`;
      lines.push(line);
      await supabase.from("dcs_hits").insert({ campaign_id: campaignId, character_id: row.id, target_name: ch.name, summary: `${t("Round {n}", { n: settings.battle.round })} · ${line}`.slice(0, 500), detail: { statusTick: r.ticks } });
    }
  }
  return lines;
}
