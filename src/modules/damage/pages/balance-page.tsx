import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { loadCampaign } from "@/lib/campaign";
import { DCS_KINDS } from "@/modules/rules/types";
import { BalanceTester } from "../balance-tester";
import { loadDcs } from "../data";

export const metadata: Metadata = { title: "Balance tester · Greedy World Archive" };

async function Balance({ params }: PageProps<"/campaigns/[id]/damage/balance">) {
  const t = await getT();
  const { id } = await params;
  const base = `/campaigns/${id}/damage`;
  const { supabase } = await requireUser(`${base}/balance`);
  const [{ campaign, isGm }, { settings, entries, missing }] = await Promise.all([
    loadCampaign(id, `${base}/balance`),
    loadDcs(supabase, id),
  ]);
  if (!isGm) notFound();
  return (
    <div className="space-y-6">
      <section className="page-hero hero-bleed space-y-2 pb-4">
        <Link href={base} className="nav-link text-[0.95rem] text-muted hover:text-foreground">← {t("Damage & armor")} · {campaign.name}</Link>
        <p className="eyebrow">{t("GM side · EP01 ballistics")}</p>
        <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{t("Balance tester")}</h1>
        <p className="max-w-3xl text-muted">{t("Fires thousands of simulated shots with the campaign's rules: weapon, ammunition and target armour. Nothing is saved; it shows what a choice does on average.")}</p>
      </section>
      {missing && <p className="border border-crimson/60 p-3 text-bad">{t("The database update 0015 has not been run yet.")}</p>}
      <BalanceTester settings={settings} entries={entries.filter((e) => DCS_KINDS.has(e.kind))} />
    </div>
  );
}

export default async function BalancePage(props: PageProps<"/campaigns/[id]/damage/balance">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <Balance {...props} />
    </Suspense>
  );
}
