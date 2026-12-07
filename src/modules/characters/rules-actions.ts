"use server";

import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { layoutOf, type SheetTemplate } from "./templates";

// What a character has from the rules database, plus the values of the
// sheet's own fields and text boxes. Row Level Security decides who may
// write (the owner or the GM); this shapes the input.

export async function saveCharacterRules(
  campaignId: string,
  characterId: string,
  input: { owned: { entryId: string; points?: number }[]; sheetData: Record<string, string | number> },
): Promise<{ error?: string }> {
  const t = await getT();
  const { supabase } = await requireUser();
  const { data: c } = await supabase
    .from("characters").select("template_id").eq("id", characterId).eq("campaign_id", campaignId)
    .maybeSingle<{ template_id: string | null }>();
  if (!c) return { error: t("You can only edit your own characters.") };

  const [{ data: entries }, tplRes] = await Promise.all([
    supabase.from("rule_entries").select("id").eq("campaign_id", campaignId).returns<{ id: string }[]>(),
    c.template_id
      ? supabase.from("sheet_templates").select("layout").eq("id", c.template_id).maybeSingle<Pick<SheetTemplate, "layout">>()
      : Promise.resolve({ data: null }),
  ]);
  const known = new Set((entries ?? []).map((e) => e.id));

  const seen = new Set<string>();
  const owned: { entryId: string; points?: number }[] = [];
  for (const o of Array.isArray(input.owned) ? input.owned.slice(0, 300) : []) {
    const id = String(o?.entryId ?? "");
    if (!known.has(id) || seen.has(id)) continue;
    seen.add(id);
    const p = Math.round(Number(o?.points ?? 0) * 100) / 100;
    owned.push(Number.isFinite(p) && p !== 0 ? { entryId: id, points: Math.max(-999, Math.min(999, p)) } : { entryId: id });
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

  const { data, error } = await supabase
    .from("characters")
    .update({ rule_owned: owned, sheet_data: sheetData, updated_at: new Date().toISOString() })
    .eq("id", characterId)
    .eq("campaign_id", campaignId)
    .select("id");
  if (error) return { error: error.code === "42703" ? t("The database update 0013 has not been run yet.") : error.message };
  if (!data?.length) return { error: t("You can only edit your own characters.") };
  revalidatePath(`/campaigns/${campaignId}`, "layout");
  return {};
}
