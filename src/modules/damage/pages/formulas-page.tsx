import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { loadCampaign } from "@/lib/campaign";
import { loadDcs } from "../data";
import { FormulaSheet } from "../formula-sheet";
import { PrintButton } from "@/modules/characters/print-button";

export const metadata: Metadata = { title: "Formula sheet · Greedy World Archive" };

async function Formulas({ params }: PageProps<"/campaigns/[id]/damage/formulas">) {
  const t = await getT();
  const { id } = await params;
  const base = `/campaigns/${id}/damage`;
  const { supabase } = await requireUser(`${base}/formulas`);
  const [{ campaign, isGm, isObserver }, { settings }] = await Promise.all([
    loadCampaign(id, `${base}/formulas`),
    loadDcs(supabase, id),
  ]);
  if (!isGm && !isObserver) notFound();
  return (
    <div className="space-y-6">
      <section className="page-hero hero-bleed space-y-2 pb-4" data-no-print>
        <Link href={base} className="nav-link text-[0.95rem] text-muted hover:text-foreground">← {t("Damage & armor")} · {campaign.name}</Link>
        <p className="eyebrow">{t("GM side · EP01 DCS Formula Sheet v1")}</p>
        <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{t("Formula sheet")}</h1>
        <div className="flex flex-wrap gap-2">
          {isGm && <Link href={`${base}/hit`} className="btn">{t("Register a hit")}</Link>}
          <PrintButton label={t("Print / PDF")} />
        </div>
      </section>
      <FormulaSheet settings={settings} />
    </div>
  );
}

export default async function FormulasPage(props: PageProps<"/campaigns/[id]/damage/formulas">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <Formulas {...props} />
    </Suspense>
  );
}
