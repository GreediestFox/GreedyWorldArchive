import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { loadCampaign } from "@/lib/campaign";
import { DCS_KINDS } from "@/modules/rules/types";
import { BLEED_NAMES } from "@/modules/rules/status";
import { BodyEditor } from "../body-editor";
import { BodySummary } from "../body-summary";
import { StatusBox } from "../status-ui";
import { loadDcs } from "../data";

export const metadata: Metadata = { title: "Body & armour · Greedy World Archive" };

/** GM side: one character's HP, tracks, armour condition and injuries. */
async function Body({ params }: PageProps<"/campaigns/[id]/damage/[characterId]">) {
  const t = await getT();
  const { id, characterId } = await params;
  const base = `/campaigns/${id}/damage`;
  const { supabase } = await requireUser(`${base}/${characterId}`);
  const [{ campaign, isGm, isObserver }, { characters, settings, entries, hits, missing }] = await Promise.all([
    loadCampaign(id, `${base}/${characterId}`),
    loadDcs(supabase, id, { characterId, hits: 10 }),
  ]);
  if (!isGm && !isObserver) notFound();
  const c = characters[0];
  if (!c) notFound();
  return (
    <div className="space-y-6">
      <section className="page-hero hero-bleed space-y-2 pb-4">
        <Link href={base} className="nav-link text-[0.95rem] text-muted hover:text-foreground">← {t("Damage & armor")} · {campaign.name}</Link>
        <p className="eyebrow">{t("Body & armour")}</p>
        <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{c.name}</h1>
        <div className="flex flex-wrap gap-2">
          {isGm && <Link href={`${base}/hit?target=${c.id}`} className="btn">{t("Register a hit")}</Link>}
          <Link href={`/campaigns/${id}/characters/${c.id}`} className="btn-ghost">{t("Character")}</Link>
          {isGm && <Link href={`/campaigns/${id}/characters/${c.id}/rules`} className="btn-ghost">{t("Skills & items")}</Link>}
        </div>
      </section>
      {missing && <p className="border border-crimson/60 p-3 text-bad">{t("The database update 0015 has not been run yet.")}</p>}
      {isGm && <StatusBox campaignId={id} characterId={c.id} statuses={c.statuses} all={entries.filter((e) => e.kind === "status")} />}
      {isGm ? (
        <BodyEditor campaignId={id} characterId={c.id} settings={settings} entries={entries.filter((e) => DCS_KINDS.has(e.kind))} armor={c.armor} initial={c.state} hpFormula={c.hpFormula} mindMax={c.mindMax} bleedStatus={(() => { const b = c.statuses.find((x) => BLEED_NAMES.some((n) => n.toLowerCase() === x.name.toLowerCase())); return b ? Number(b.damage) || 0 : null; })()} />
      ) : (
        <div className="card"><BodySummary c={c} /></div>
      )}
      {hits.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-2xl font-bold">{t("Last hits")}</h2>
          <ul className="space-y-1 text-sm">
            {hits.map((h) => <li key={h.id}><span className="text-muted">{new Date(h.created_at).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}</span> · <span data-no-i18n>{h.summary}</span></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

export default async function BodyPage(props: PageProps<"/campaigns/[id]/damage/[characterId]">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <Body {...props} />
    </Suspense>
  );
}
