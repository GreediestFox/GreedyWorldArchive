// The character's state as effect icons (overview and inventory):
// overencumbered, inventory full, broken or worn-out gear, a weapon too hard
// to hold, badly wounded, mind slipping. Pure; text comes through t().

import type { SheetResult } from "@/modules/rules/engine";
import { durabilityOf, GEAR_KINDS, type Owned } from "@/modules/rules/gear";
import { gearNeeds, type RuleEntry } from "@/modules/rules/types";
import { activeStatuses } from "@/modules/rules/status";
import { handlingFor } from "@/modules/rules/weapons";
import type { Status } from "./gear-ui";

type T = (s: string, v?: Record<string, string | number>) => string;
const fmt = (v: number) => String(Math.round(v * 100) / 100);

export function gearStatuses(
  t: T,
  x: {
    get: (n: string) => number | undefined;
    owned: Owned[];
    entries: RuleEntry[];
    result: SheetResult;
    load: { weight: number; max: number | null; over: boolean };
    boxes: number;
    packCount: number;
    hp?: { now: number; max: number } | null;
    mind?: { now: number; max: number } | null;
  },
): Status[] {
  const out: Status[] = [];
  const byId = new Map(x.entries.map((e) => [e.id, e]));
  if (x.load.over) {
    out.push({ id: "overencumbered", glyph: "weight", tone: "bad", label: t("Overencumbered"), detail: x.load.max !== null ? `${fmt(x.load.weight)} / ${fmt(x.load.max)} kg` : `${fmt(x.load.weight)} kg` });
  }
  if (x.packCount > x.boxes) out.push({ id: "inventory-full", glyph: "full", tone: "orange", label: t("Inventory full"), detail: t("{n} too many", { n: x.packCount - x.boxes }) });
  const worn = x.owned.filter((o) => o.slot && GEAR_KINDS.has(byId.get(o.entryId)?.kind ?? ""));
  const broken = worn.filter((o) => durabilityOf(o, byId.get(o.entryId))?.pct === 0);
  const tired = worn.filter((o) => { const d = durabilityOf(o, byId.get(o.entryId)); return d !== null && d.pct > 0 && d.pct <= 40; });
  const name = (o: Owned) => o.name || byId.get(o.entryId)?.name || "?";
  if (broken.length) out.push({ id: "broken", glyph: "broken", tone: "bad", label: t("Broken gear"), detail: broken.map(name).join(", ") });
  if (tired.length) out.push({ id: "worn-out", glyph: "broken", tone: "orange", label: t("Worn-out gear"), detail: tired.map(name).join(", ") });
  const heavy = worn.filter((o) => { const e = byId.get(o.entryId); return e?.kind === "weapon" && !handlingFor(e, x.result, true, { o, byId }).ok; });
  if (heavy.length) out.push({ id: "too-hard", glyph: "heavy", tone: "bad", label: t("Weapon too hard to hold"), detail: heavy.map(name).join(", ") });
  const unmet = worn.filter((o) => { const e = byId.get(o.entryId); return !!e && gearNeeds(e, x.result).length > 0; });
  if (unmet.length) out.push({ id: "reqs", glyph: "heavy", tone: "orange", label: t("Requirements not met"), detail: unmet.map((o) => `${name(o)} (${gearNeeds(byId.get(o.entryId)!, x.result).map((m) => `${m.ref} ${m.min}`).join(", ")})`).join("; ") });
  // Status effects (Geblendet, Blutung…), with rounds left and damage per round.
  for (const s of activeStatuses(x.owned, byId)) {
    const bits = [
      s.line.rounds ? t("{n} rounds left", { n: s.line.rounds }) : t("until removed"),
      s.damage && s.damage !== "0" ? t("{n} per round", { n: s.damage }) : "",
      s.info.ap ? t("Actions −{n}", { n: s.info.ap }) : "",
      s.info.move ? t("Movement −{n}", { n: s.info.move }) : "",
      s.line.from ? s.line.from : "",
    ].filter(Boolean);
    out.push({ id: `fx-${s.entry.id}`, glyph: "effect", tone: "bad", emoji: s.info.icon || undefined, label: s.entry.name, detail: [s.entry.short_desc, bits.join(" · ")].filter(Boolean).join(" · ") });
  }
  if (x.hp && x.hp.max > 0) {
    if (x.hp.now <= 0) out.push({ id: "down", glyph: "wounded", tone: "bad", label: t("Down"), detail: `${fmt(x.hp.now)} / ${fmt(x.hp.max)}` });
    else if (x.hp.now / x.hp.max <= 0.25) out.push({ id: "wounded", glyph: "wounded", tone: "orange", label: t("Badly wounded"), detail: `${fmt(x.hp.now)} / ${fmt(x.hp.max)}` });
  }
  if (x.mind && x.mind.max > 0 && x.mind.now / x.mind.max <= 0.25) out.push({ id: "mind", glyph: "mind", tone: "warn", label: t("Mind slipping"), detail: `${fmt(x.mind.now)} / ${fmt(x.mind.max)}` });
  return out;
}
