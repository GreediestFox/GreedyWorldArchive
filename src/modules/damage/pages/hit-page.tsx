import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { loadCampaign } from "@/lib/campaign";
import { DCS_KINDS } from "@/modules/rules/types";
import { loadDcs } from "../data";
import { BattlePanel } from "../battle-panel";
import { HitCalculator } from "../hit-calculator";
import { ApplyStatusPanel } from "../status-ui";

export const metadata: Metadata = { title: "Register a hit · Greedy World Archive" };

async function Hit({ params, searchParams }: PageProps<"/campaigns/[id]/damage/hit">) {
  const t = await getT();
  const { id } = await params;
  const sp = await searchParams;
  const base = `/campaigns/${id}/damage`;
  const { supabase } = await requireUser(`${base}/hit`);
  const [{ campaign, isGm }, { characters, settings, entries, missing }] = await Promise.all([
    loadCampaign(id, `${base}/hit`),
    loadDcs(supabase, id),
  ]);
  if (!isGm) notFound();
  const target = typeof sp.target === "string" ? sp.target : null;
  return (
    <div className="space-y-6">
      <section className="page-hero hero-bleed space-y-2 pb-4">
        <Link href={base} className="nav-link text-[0.95rem] text-muted hover:text-foreground">← {t("Damage & armor")} · {campaign.name}</Link>
        <p className="eyebrow">{t("GM side · EP01 Damage Calculation System")}</p>
        <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{t("Register a hit")}</h1>
      </section>
      {missing && <p className="border border-crimson/60 p-3 text-bad">{t("The database update 0015 has not been run yet.")}</p>}
      {!missing && <BattlePanel campaignId={id} settings={settings} characters={characters} entries={entries} />}
      <HitCalculator campaignId={id} settings={settings} entries={entries.filter((e) => DCS_KINDS.has(e.kind))} statuses={entries.filter((e) => e.kind === "status")} characters={characters} initialTarget={target} />
      {!missing && <ApplyStatusPanel campaignId={id} characters={characters} entries={entries} />}
    </div>
  );
}

export default async function HitPage(props: PageProps<"/campaigns/[id]/damage/hit">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <Hit {...props} />
    </Suspense>
  );
}
