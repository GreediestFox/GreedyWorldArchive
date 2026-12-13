import Link from "next/link";
import { getT } from "@/i18n/server";
import type { CampaignContext } from "@/modules/types";
import { BodySummary } from "./body-summary";
import { loadDcs } from "./data";

/** GM side: everyone's HP at a glance, and the ways into the hit calculator and the formula sheet. */
export async function DamagePanel({ ctx, number }: { ctx: CampaignContext; number: string }) {
  const t = await getT();
  const { supabase, campaign } = ctx;
  const { characters, missing } = await loadDcs(supabase, campaign.id);
  const base = `/campaigns/${campaign.id}/damage`;
  return (
    <section id="damage" className="scroll-mt-20 space-y-4">
      <p className="num">{number}</p>
      <h2 className="section-title">{t("Damage & armor")}</h2>
      <p className="text-sm text-muted">{t("Register a hit and see every step of the calculation, keep HP, injuries and armour condition, and look up the formulas when players ask.")}</p>
      {missing && <p className="text-sm text-bad">{t("The database update 0015 has not been run yet.")}</p>}
      <div className="flex flex-wrap gap-2">
        <Link href={`${base}/hit`} className="btn">{t("Register a hit")}</Link>
        <Link href={`${base}/formulas`} className="btn-ghost">{t("Formula sheet")}</Link>
        <Link href={`${base}/balance`} className="btn-ghost">{t("Balance tester")}</Link>
        <Link href={base} className="btn-ghost">{t("Everyone's condition")}</Link>
      </div>
      {characters.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {characters.map((c) => (
            <li key={c.id} className="card space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <Link href={`${base}/${c.id}`} className="font-head text-xl font-bold hover:text-accent">{c.name}</Link>
                <Link href={`${base}/hit?target=${c.id}`} className="text-sm text-accent hover:underline">{t("Hit →")}</Link>
              </div>
              <BodySummary c={c} compact />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
