"use server";

import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { Character } from "@/lib/types";
import { characterBase } from "@/modules/rules/base-values";
import { loadEntries } from "@/modules/rules/data";
import { entriesForLayout } from "@/modules/rules/layout-entries";
import { computeSheet, defaultPlace, GEAR_KINDS, GEAR_PLACES, type Owned } from "@/modules/rules/engine";
import { entrySlot, EQUIP_SLOTS, isEquippedPiece, MOD_SLOTS, newUid, normalizeGear, type FittedMod, type ModSlot } from "@/modules/rules/gear";
import { handlingFor, weaponSkillMin } from "@/modules/rules/weapons";
import { cleanMag } from "@/modules/rules/ammo";
import { cleanStatusLine } from "@/modules/rules/status";
import { cleanEffect, REQ_KINDS, PLAYER_PICKS, PLAYER_POINTS, type RuleEffect, type RuleEntry } from "@/modules/rules/types";
import { layoutOf, type SheetTemplate } from "./templates";

// What a character has from the rules database, plus the values of the
// sheet's own fields and text boxes. Row Level Security decides who may
// write (the owner or the GM); this shapes the input.

const cleanUid = (v: unknown) => String(v ?? "").replace(/[^a-z0-9_-]/gi, "").slice(0, 20);
const numIn = (v: unknown, lo: number, hi: number) => {
  const n = Math.round(Number(String(v ?? "").replace(",", ".")) * 100) / 100;
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : undefined;
};

/** A piece of gear as it may be saved: amount, slot, durability, the GM's name and effects, fitted mods. */
function gearOf(kind: string, o: Partial<Owned>, byId: Map<string, RuleEntry>): Partial<Owned> {
  if (!GEAR_KINDS.has(kind)) return {};
  const out: Partial<Owned> = { uid: cleanUid(o?.uid) || newUid() };
  const q = numIn(o?.qty ?? 1, 0, 9999);
  if (q !== undefined && q !== 1) out.qty = q;
  if (o?.where && GEAR_PLACES.includes(o.where)) out.where = o.where;
  if (o?.slot && EQUIP_SLOTS.includes(o.slot)) out.slot = o.slot;
  if (o?.dur !== undefined) { const d = numIn(o.dur, 0, 100000); if (d !== undefined) out.dur = d; }
  if (o?.durMax !== undefined) { const d = numIn(o.durMax, 0, 100000); if (d !== undefined && d > 0) out.durMax = d; }
  const name = String(o?.name ?? "").trim().slice(0, 80);
  if (name) out.name = name;
  const fx = (Array.isArray(o?.fx) ? o.fx.slice(0, 20) : []).map(cleanEffect).filter((x): x is RuleEffect => !!x);
  if (fx.length) out.fx = fx;
  if (kind === "weapon" && o?.mods && typeof o.mods === "object") {
    const mods: Owned["mods"] = {};
    for (const slot of MOD_SLOTS) {
      const m = (o.mods as Record<string, Partial<FittedMod> | undefined>)[slot];
      const me = m ? byId.get(String(m.entryId ?? "")) : undefined;
      if (!m || !me || entrySlot(me) !== slot) continue;
      mods[slot] = { entryId: me.id, uid: cleanUid(m.uid) || newUid(), ...(m.dur !== undefined && numIn(m.dur, 0, 100000) !== undefined ? { dur: numIn(m.dur, 0, 100000) } : {}) };
    }
    if (Object.keys(mods).length) out.mods = mods;
  }
  if (kind === "weapon" && o?.mag) {
    const mag = cleanMag(byId.get(String(o.entryId ?? "")), o.mag, byId);
    if (mag) out.mag = mag;
  }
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

  // Skills, perks… once each; gear once per piece (several of one weapon are fine).
  const seen = new Set<string>();
  const owned: Owned[] = [];
  for (const o of Array.isArray(input.owned) ? input.owned.slice(0, 400) : []) {
    const id = String(o?.entryId ?? "");
    if (!known.has(id)) continue;
    const gear = { ...gearOf(byId.get(id)!.kind, o, byId), ...(byId.get(id)!.kind === "status" ? cleanStatusLine(o) : {}) };
    const key = gear.uid ? `g:${gear.uid}` : id;
    if (seen.has(key)) continue;
    seen.add(key);
    const p = Math.round(Number(o?.points ?? 0) * 100) / 100;
    owned.push({ ...(Number.isFinite(p) && p !== 0 ? { entryId: id, points: Math.max(-999, Math.min(999, p)) } : { entryId: id }), ...gear });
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
    const beforePieces = new Map((Array.isArray(c.rule_owned) ? c.rule_owned : []).filter((o) => o.uid).map((o) => [o.uid!, o]));
    const fresh = new Set<string>();
    finalOwned = owned
      .map((o): Owned | null => {
        const e = byId.get(o.entryId)!;
        const old = before.get(o.entryId);
        if (!old && !PLAYER_PICKS.has(e.kind) && !PLAYER_POINTS.has(e.kind)) return null;
        if (!old && PLAYER_PICKS.has(e.kind)) fresh.add(e.id);
        // Statuses are the GM's: a player can't shorten or remove them.
        if (e.kind === "status") return old ?? null;
        const points = PLAYER_POINTS.has(e.kind) ? o.points : old?.points;
        const out: Owned = { ...o, ...(points ? { points } : {}) };
        if (!points) delete out.points;
        if (GEAR_KINDS.has(e.kind)) {
          // The GM's own name, effects and durability of a piece stay as the GM set them.
          const prev = o.uid ? beforePieces.get(o.uid) : undefined;
          delete out.name; delete out.fx; delete out.durMax; delete out.dur;
          if (prev?.entryId === o.entryId) {
            if (prev.name) out.name = prev.name;
            if (prev.fx?.length) out.fx = prev.fx;
            if (prev.durMax !== undefined) out.durMax = prev.durMax;
            if (prev.dur !== undefined) out.dur = prev.dur;
          }
          // Fitted mods keep the durability they had.
          for (const [slot, m] of Object.entries(out.mods ?? {})) {
            const old = prev?.mods?.[slot as ModSlot];
            if (m) { delete m.dur; if (old?.uid === m.uid && old.dur !== undefined) m.dur = old.dur; }
          }
        }
        return out;
      })
      .filter((o): o is Owned => !!o);
    // Entries a player had before and isn't allowed to remove (attributes / skills with GM points) stay.
    for (const [id, o] of before) if (!GEAR_KINDS.has(byId.get(id)?.kind ?? "") && !finalOwned.some((x) => x.entryId === id) && byId.has(id) && !PLAYER_PICKS.has(byId.get(id)!.kind) && !PLAYER_POINTS.has(byId.get(id)!.kind)) finalOwned.push(o);
    finalOwned = normalizeGear(finalOwned, all);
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
        const h = handlingFor(e, result);
        if (!h.ok) return { error: t("{name} needs {skill} {min} to be held in the hands.", { name: e.name, skill: h.skill || "?", min: h.min }) };
      }
    }
    // Requirements on weapons, armour and items (Stärke 13): a piece can only be newly equipped or taken in hand once they are met.
    const wasOn = new Set((Array.isArray(c.rule_owned) ? c.rule_owned : []).filter((o) => o.uid && isEquippedPiece(byId.get(o.entryId)?.kind ?? "", o)).map((o) => o.uid!));
    const newlyOn = normalizeGear(finalOwned, all).filter((o) => {
      const e = byId.get(o.entryId);
      return !!e && REQ_KINDS.has(e.kind) && e.kind !== "perk" && e.reqs.length > 0 && !!o.uid && !wasOn.has(o.uid) && isEquippedPiece(e.kind, o);
    });
    if (newlyOn.length) {
      const layoutNow = layoutOf(tplRes.data ? { layout: tplRes.data.layout } : null);
      // Worked out without the pieces themselves, so a piece can't lift its own requirement.
      const ids = new Set(newlyOn.map((o) => o.uid));
      const result = computeSheet(characterBase({ ...c, sheet_data: sheetData }, layoutNow), entriesForLayout(all, layoutNow), finalOwned.filter((o) => !ids.has(o.uid)));
      for (const o of newlyOn) {
        const e = byId.get(o.entryId)!;
        const m = result.meets(e);
        if (!m.ok) return { error: t("{name} needs {list} to be equipped.", { name: e.name, list: m.missing.map((x) => `${x.ref} ${x.min}`).join(", ") }) };
      }
    }
  }

  // Every piece gets a body slot or an inventory box; a two-handed weapon takes both hands.
  finalOwned = normalizeGear(finalOwned, all);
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

/**
 * "Give to…": hands one piece of gear (or part of a stack) to another
 * character of the campaign, through give_gear() (migration 0016), since a
 * player can't write other players' characters.
 */
export async function giveGear(
  campaignId: string,
  fromId: string,
  toId: string,
  uid: string,
  amount: number | null,
): Promise<{ error?: string }> {
  const t = await getT();
  const { supabase } = await requireUser();
  const { data: c } = await supabase
    .from("characters").select("*").eq("id", fromId).eq("campaign_id", campaignId)
    .maybeSingle<Character>();
  if (!c) return { error: t("You can only edit your own characters.") };
  // Older saves have pieces without a uid: store them with theirs first.
  const owned = Array.isArray(c.rule_owned) ? c.rule_owned : [];
  if (owned.some((o) => !o.uid)) {
    const { entries } = await loadEntries(supabase, campaignId);
    const fixed = normalizeGear(owned, entries);
    const { data } = await supabase.from("characters").update({ rule_owned: fixed }).eq("id", fromId).select("id");
    if (!data?.length) return { error: t("You can only edit your own characters.") };
  }
  const { error } = await supabase.rpc("give_gear", {
    from_character: fromId,
    to_character: toId,
    piece_uid: cleanUid(uid),
    amount: amount !== null && Number.isFinite(amount) && amount > 0 ? amount : null,
  });
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") return { error: t("The database update 0016 has not been run yet.") };
    return { error: error.message };
  }
  revalidatePath(`/campaigns/${campaignId}`, "layout");
  return {};
}
