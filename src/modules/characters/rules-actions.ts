"use server";

import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { Character } from "@/lib/types";
import { characterBase } from "@/modules/rules/base-values";
import { entriesForLayout, loadEntries } from "@/modules/rules/data";
import { computeSheet, defaultPlace, GEAR_KINDS, GEAR_PLACES, type Owned } from "@/modules/rules/engine";
import { weaponHandling, weaponSkillMin } from "@/modules/rules/weapons";
import { PLAYER_PICKS, PLAYER_POINTS } from "@/modules/rules/types";
import { layoutOf, type SheetTemplate } from "./templates";

// What a character has from the rules database, plus the values of the
// sheet's own fields and text boxes. Row Level Security decides who may
// write (the owner or the GM); this shapes the input.

/** Amount and place of a weapon, armour or item (players may change both for their own gear). */
function gearOf(kind: string, o: Partial<Owned>): Pick<Owned, "qty" | "where"> {
  if (!GEAR_KINDS.has(kind)) return {};
  const out: Pick<Owned, "qty" | "where"> = {};
  const q = Math.round(Number(o?.qty ?? 1) * 100) / 100;
  if (Number.isFinite(q) && q !== 1) out.qty = Math.max(0, Math.min(9999, q));
  if (o?.where && GEAR_PLACES.includes(o.where)) out.where = o.where;
  return out;
}

export async function saveCharacterRules(
  campaignId: string,
  characterId: string,
  input: { owned: Owned[]; sheetData: Record<string, string | number> },
): Promise<{ error?: string }> {
  const t = await getT();
  const { supabase } = await requireUser();
  const { data: c } = await supabase
    .from("characters").select("*").eq("id", characterId).eq("campaign_id", campaignId)
    .maybeSingle<Character>();
  if (!c) return { error: t("You can only edit your own characters.") };

  const [{ entries: all }, tplRes, { data: gmNow }] = await Promise.all([
    loadEntries(supabase, campaignId),
    c.template_id
      ? supabase.from("sheet_templates").select("layout").eq("id", c.template_id).maybeSingle<Pick<SheetTemplate, "layout">>()
      : Promise.resolve({ data: null }),
    supabase.rpc("is_campaign_gm", { cid: campaignId }),
  ]);
  const isGm = gmNow === true;
  const byId = new Map(all.map((e) => [e.id, e]));
  const known = new Set(byId.keys());

  const seen = new Set<string>();
  const owned: Owned[] = [];
  for (const o of Array.isArray(input.owned) ? input.owned.slice(0, 300) : []) {
    const id = String(o?.entryId ?? "");
    if (!known.has(id) || seen.has(id)) continue;
    seen.add(id);
    const p = Math.round(Number(o?.points ?? 0) * 100) / 100;
    owned.push({ ...(Number.isFinite(p) && p !== 0 ? { entryId: id, points: Math.max(-999, Math.min(999, p)) } : { entryId: id }), ...gearOf(byId.get(id)!.kind, o) });
  }

  // Only the sheet's own fields (not worked out by a formula), the bonus picked per row, and text boxes.
  const layout = layoutOf(tplRes.data ? { layout: tplRes.data.layout } : null);
  const sheetData: Record<string, string | number> = {};
  const raw = input.sheetData ?? {};
  for (const b of layout.blocks) {
    if (b.kind === "text" && raw[b.id] !== undefined) sheetData[b.id] = String(raw[b.id]).slice(0, 5000);
    for (const f of b.fields ?? []) {
      const pick = raw[`${f.id}.bonus`];
      if (pick && b.bonuses?.some((x) => x.id === pick)) sheetData[`${f.id}.bonus`] = String(pick);
      if (f.formula || raw[f.id] === undefined || raw[f.id] === "") continue;
      if (f.type === "number") {
        const n = Number(String(raw[f.id]).replace(",", "."));
        if (Number.isFinite(n)) sheetData[f.id] = n;
      } else sheetData[f.id] = String(raw[f.id]).slice(0, 200);
    }
  }

  // Players: points only into attributes, only perks and gear added by hand, and a
  // perk only once its requirements are met. The GM may change anything.
  let finalOwned: Owned[] = owned;
  if (!isGm) {
    const before = new Map((Array.isArray(c.rule_owned) ? c.rule_owned : []).map((o) => [o.entryId, o]));
    const fresh = new Set<string>();
    finalOwned = owned
      .map((o): Owned | null => {
        const e = byId.get(o.entryId)!;
        const old = before.get(o.entryId);
        if (!old && !PLAYER_PICKS.has(e.kind) && !PLAYER_POINTS.has(e.kind)) return null;
        if (!old && PLAYER_PICKS.has(e.kind)) fresh.add(e.id);
        const points = PLAYER_POINTS.has(e.kind) ? o.points : old?.points;
        return { ...(points ? { entryId: o.entryId, points } : { entryId: o.entryId }), ...gearOf(e.kind, o) };
      })
      .filter((o): o is Owned => !!o);
    // Entries a player had before and isn't allowed to remove (attributes / skills with GM points) stay.
    for (const [id, o] of before) if (!finalOwned.some((x) => x.entryId === id) && byId.has(id) && !PLAYER_PICKS.has(byId.get(id)!.kind) && !PLAYER_POINTS.has(byId.get(id)!.kind)) finalOwned.push(o);
    if (fresh.size) {
      const layoutNow = layoutOf(tplRes.data ? { layout: tplRes.data.layout } : null);
      const result = computeSheet(
        characterBase({ ...c, sheet_data: sheetData }, layoutNow),
        entriesForLayout(all, layoutNow),
        finalOwned.filter((o) => !fresh.has(o.entryId)),
      );
      const blocked = [...fresh].map((id) => byId.get(id)!).filter((e) => !result.meets(e).ok);
      if (blocked.length) return { error: t("{name} needs more first: {list}", { name: blocked[0]!.name, list: result.meets(blocked[0]!).missing.map((m) => `${m.ref} ${m.min}`).join(", ") }) };
    }
    // A weapon with a minimum Fertigkeit can only be taken in hand once the character has it.
    const inHand = finalOwned.filter((o) => {
      const e = byId.get(o.entryId)!;
      return e.kind === "weapon" && weaponSkillMin(e) > 0 && (o.where ?? defaultPlace(e.kind)) === "hands";
    });
    if (inHand.length) {
      const layoutNow = layoutOf(tplRes.data ? { layout: tplRes.data.layout } : null);
      const result = computeSheet(characterBase({ ...c, sheet_data: sheetData }, layoutNow), entriesForLayout(all, layoutNow), finalOwned);
      for (const o of inHand) {
        const e = byId.get(o.entryId)!;
        const h = weaponHandling(e, (n) => result.get(n)?.value);
        if (!h.ok) return { error: t("{name} needs {skill} {min} to be held in the hands.", { name: e.name, skill: h.skill || "?", min: h.min }) };
      }
    }
  }

  const { data, error } = await supabase
    .from("characters")
    .update({ rule_owned: finalOwned, sheet_data: sheetData, updated_at: new Date().toISOString() })
    .eq("id", characterId)
    .eq("campaign_id", campaignId)
    .select("id");
  if (error) return { error: error.code === "42703" ? t("The database update 0013 has not been run yet.") : error.message };
  if (!data?.length) return { error: t("You can only edit your own characters.") };
  revalidatePath(`/campaigns/${campaignId}`, "layout");
  return {};
}
