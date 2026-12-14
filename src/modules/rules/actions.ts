"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";
import { refKey } from "@/lib/formula";
import { PLACEHOLDERS_5E } from "./placeholders";
import { cleanEntryInput, KIND_SET, newId, type RuleKind } from "./types";

/** Columns from migration 0014 missing, or its new kinds refused. */
/** The dcs column (0015) missing, or the material kind refused. */
const needs0015 = (e: { code?: string; message?: string }, kind?: string) =>
  ((e.code === "PGRST204" || e.code === "42703") && /dcs/.test(e.message ?? "")) || (e.code === "23514" && kind === "material");
/** The ammo kind (0017) refused. */
const needs0017 = (e: { code?: string }, kind?: string) => e.code === "23514" && kind === "ammo";
/** The faction kind (0018) refused. */
const needs0018 = (e: { code?: string }, kind?: string) => e.code === "23514" && kind === "faction";
const needs0014 = (e: { code?: string; message?: string }) =>
  e.code === "PGRST204" || e.code === "42703" || (e.code === "23514" && /kind/.test(e.message ?? ""));

// The rules database is the GM's: Row Level Security (is_campaign_gm, so a
// locked GM side can't write either) decides; these shape input and report.

function paths(campaignId: string, entryId?: string) {
  revalidatePath(`/gm/${campaignId}`);
  revalidatePath(`/campaigns/${campaignId}/rules`);
  if (entryId) revalidatePath(`/campaigns/${campaignId}/rules/${entryId}`);
}

export async function createEntry(campaignId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const t = await getT();
  const { supabase } = await requireUser();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const kind = String(formData.get("kind") ?? "skill") as RuleKind;
  if (!name) return { error: t("Give the entry a name.") };
  if (!KIND_SET.has(kind)) return { error: t("Pick a kind.") };
  const { data, error } = await supabase
    .from("rule_entries")
    .insert({
      campaign_id: campaignId, kind, name, ref: name,
      max_value: kind === "skill" ? 20 : kind === "attribute" ? 30 : null,
      ...(kind === "attribute" ? { formula: "10", modifier: "rounddown(([Value] - 10) / 2)" } : {}),
    })
    .select("id")
    .single();
  if (error) {
    if (needs0018(error, kind)) return { error: t("The database update 0018 has not been run yet.") };
    if (needs0017(error, kind)) return { error: t("The database update 0017 has not been run yet.") };
    if (needs0015(error, kind)) return { error: t("The database update 0015 has not been run yet.") };
    if (needs0014(error)) return { error: t("The database update 0014 has not been run yet.") };
    return { error: error.code === "23505" ? t("That reference name is already taken.") : error.message };
  }
  paths(campaignId);
  redirect(`/gm/${campaignId}/rules/${data.id}`);
}

export async function saveEntry(
  campaignId: string,
  entryId: string,
  input: Record<string, unknown> & { full_desc?: string; icon_path?: string | null },
): Promise<{ error?: string }> {
  const t = await getT();
  const { supabase } = await requireUser();
  const clean = cleanEntryInput(input);
  if (!clean.name) return { error: t("Give the entry a name.") };
  const icon = input.icon_path ? String(input.icon_path) : null;
  if (icon && !icon.startsWith(`${campaignId}/rules/`)) return { error: t("That picture can't be used.") };
  const { data, error } = await supabase
    .from("rule_entries")
    .update({ ...clean, icon_path: icon, updated_at: new Date().toISOString() })
    .eq("id", entryId)
    .eq("campaign_id", campaignId)
    .select("id");
  if (error) {
    if (needs0018(error, clean.kind)) return { error: t("The database update 0018 has not been run yet.") };
    if (needs0017(error, clean.kind)) return { error: t("The database update 0017 has not been run yet.") };
    if (needs0015(error, clean.kind)) return { error: t("The database update 0015 has not been run yet.") };
    if (needs0014(error)) return { error: t("The database update 0014 has not been run yet.") };
    return { error: error.code === "23505" ? t("That reference name is already taken.") : error.message };
  }
  if (!data?.length) return { error: t("Only the GM can change the rules. If you are the GM, unlock the GM side with your GM password and reload the page.") };
  const { error: e2 } = await supabase
    .from("rule_entry_details")
    .upsert({ entry_id: entryId, campaign_id: campaignId, full_desc: String(input.full_desc ?? "").slice(0, 20000) });
  if (e2) return { error: e2.message };
  paths(campaignId, entryId);
  return {};
}

export async function deleteEntry(campaignId: string, entryId: string) {
  const { supabase } = await requireUser();
  await supabase.from("rule_entries").delete().eq("id", entryId).eq("campaign_id", campaignId);
  paths(campaignId);
  redirect(`/campaigns/${campaignId}/rules`);
}

/**
 * GM: add the D&D 5e placeholders (attributes, skills, perks, abilities).
 * Entries whose reference name the campaign already has are left alone.
 */
export async function addPlaceholders(campaignId: string, _prev: FormState): Promise<FormState & { added?: number }> {
  const t = await getT();
  const { supabase } = await requireUser();
  const { data: have, error: e1 } = await supabase
    .from("rule_entries").select("id, ref, name").eq("campaign_id", campaignId).returns<{ id: string; ref: string; name: string }[]>();
  if (e1) return { error: e1.message };
  const idOf = new Map<string, string>();
  for (const e of have ?? []) { idOf.set(refKey(e.ref), e.id); idOf.set(refKey(e.name), e.id); }
  const fresh = PLACEHOLDERS_5E.filter((p) => !idOf.has(refKey(p.name)));
  if (!fresh.length) return { ok: true, added: 0 };
  for (const p of fresh) idOf.set(refKey(p.name), crypto.randomUUID());
  const idFor = (name?: string) => (name ? idOf.get(refKey(name)) ?? null : null);

  const rows = fresh.map((p, i) => ({
    id: idFor(p.name)!,
    campaign_id: campaignId,
    sort: i,
    ...cleanEntryInput({
      kind: p.kind,
      name: p.name,
      ref: p.name,
      short_desc: p.short_desc,
      formula: p.formula ?? "",
      modifier: p.modifier ?? "",
      max_value: p.max_value ?? null,
      data: p.data ?? {},
      tags: ["5e"],
      reqs: (p.reqs ?? []).map(([ref, min]) => ({ id: newId(), ref, min })),
      effects: (p.effects ?? []).map(([target, op, formula]) => ({ id: newId(), target, op, formula })),
      unlocks: (p.unlocks ?? []).map(idFor).filter(Boolean),
      milestones: (p.milestones ?? []).map((m) => ({ id: newId(), at: m.at, title: m.title, text: m.text, unlock: idFor(m.unlock) })),
    }),
  }));
  const { error } = await supabase.from("rule_entries").insert(rows);
  if (error) {
    if (needs0014(error)) return { error: t("The database update 0014 has not been run yet.") };
    return { error: error.code === "42501" ? t("Only the GM can change the rules. If you are the GM, unlock the GM side with your GM password and reload the page.") : error.message };
  }
  paths(campaignId);
  return { ok: true, added: rows.length };
}

/** Starting values a new entry of this kind gets. */
function kindDefaults(kind: RuleKind) {
  return {
    max_value: kind === "skill" ? 20 : kind === "attribute" ? 30 : null,
    ...(kind === "attribute" ? { formula: "10", modifier: "rounddown(([Value] - 10) / 2)" } : {}),
  };
}

/**
 * GM, quick creator on the rules page: a whole entry in one go (name, icon,
 * the kind's own values, short description, tags). Returns the new id.
 */
export async function quickCreate(campaignId: string, input: Record<string, unknown>): Promise<{ id?: string; error?: string }> {
  const t = await getT();
  const { supabase } = await requireUser();
  const kind = (KIND_SET.has(input.kind as RuleKind) ? input.kind : "skill") as RuleKind;
  const clean = cleanEntryInput({ ...kindDefaults(kind), ...input, kind });
  if (!clean.name) return { error: t("Give the entry a name.") };
  const icon = input.icon_path ? String(input.icon_path) : null;
  if (icon && !icon.startsWith(`${campaignId}/rules/`)) return { error: t("That picture can't be used.") };
  const { data, error } = await supabase
    .from("rule_entries")
    .insert({ campaign_id: campaignId, ...clean, icon_path: icon })
    .select("id")
    .single();
  if (error) {
    if (needs0018(error, kind)) return { error: t("The database update 0018 has not been run yet.") };
    if (needs0017(error, kind)) return { error: t("The database update 0017 has not been run yet.") };
    if (needs0015(error, kind)) return { error: t("The database update 0015 has not been run yet.") };
    if (needs0014(error)) return { error: t("The database update 0014 has not been run yet.") };
    if (error.code === "42501") return { error: t("Only the GM can change the rules. If you are the GM, unlock the GM side with your GM password and reload the page.") };
    return { error: error.code === "23505" ? t("That reference name is already taken.") : error.message };
  }
  paths(campaignId);
  return { id: data.id };
}

/**
 * GM: one entry per dropped picture, named after the file. Names the
 * campaign already has get a number ("Revolver 2").
 */
export async function quickCreateMany(
  campaignId: string,
  kind: RuleKind,
  items: { name: string; icon_path: string }[],
  tags: string[] = [],
): Promise<{ added?: number; error?: string }> {
  const t = await getT();
  const { supabase } = await requireUser();
  if (!KIND_SET.has(kind)) return { error: t("Pick a kind.") };
  const { data: have, error: e1 } = await supabase
    .from("rule_entries").select("ref, name").eq("campaign_id", campaignId).returns<{ ref: string; name: string }[]>();
  if (e1) return { error: e1.message };
  const taken = new Set((have ?? []).flatMap((e) => [refKey(e.ref), refKey(e.name)]));
  const rows = [];
  for (const it of items.slice(0, 60)) {
    const icon = String(it.icon_path ?? "");
    if (!icon.startsWith(`${campaignId}/rules/`)) continue;
    const stem = String(it.name ?? "").trim().slice(0, 74) || t("New entry");
    let name = stem;
    for (let n = 2; taken.has(refKey(name)); n++) name = `${stem} ${n}`;
    taken.add(refKey(name));
    rows.push({ campaign_id: campaignId, ...cleanEntryInput({ ...kindDefaults(kind), kind, name, ref: name, tags }), icon_path: icon });
  }
  if (!rows.length) return { added: 0 };
  const { error } = await supabase.from("rule_entries").insert(rows);
  if (error) {
    if (needs0018(error, kind)) return { error: t("The database update 0018 has not been run yet.") };
    if (needs0017(error, kind)) return { error: t("The database update 0017 has not been run yet.") };
    if (needs0015(error, kind)) return { error: t("The database update 0015 has not been run yet.") };
    if (needs0014(error)) return { error: t("The database update 0014 has not been run yet.") };
    return { error: error.code === "42501" ? t("Only the GM can change the rules. If you are the GM, unlock the GM side with your GM password and reload the page.") : error.message };
  }
  paths(campaignId);
  return { added: rows.length };
}
