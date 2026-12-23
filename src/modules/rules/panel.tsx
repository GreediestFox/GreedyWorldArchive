import Link from "next/link";
import { nameCell, val } from "@/components/wiki-cells";
import { WikiTable } from "@/components/wiki-table";
import { getT } from "@/i18n/server";
import { listView } from "@/lib/list-view";
import type { CampaignContext } from "@/modules/types";
import { NewEntryForm } from "./new-entry-form";
import { RULE_KINDS, type RuleKind } from "./types";

/** GM side: the rules database at a glance. */
export async function RulesPanel({ ctx, number }: { ctx: CampaignContext; number: string }) {
  const t = await getT();
  const { supabase, campaign } = ctx;
  const { data, error } = await supabase.from("rule_entries").select("kind").eq("campaign_id", campaign.id).returns<{ kind: RuleKind }[]>();
  const count = (k: RuleKind) => (data ?? []).filter((e) => e.kind === k).length;
  const base = `/campaigns/${campaign.id}/rules`;
  return (
    <section id="rules" className="scroll-mt-20 space-y-4">
      <p className="num">{number}</p>
      <h2 className="section-title">{t("Rules database")}</h2>
      <p className="text-sm text-muted">
        {t("Skills, abilities, weapon types, damage types, armor types and items. Every entry has a reference name that formulas use, bonuses it gives, and skills get a progression track. Sheets choose which entries they use.")}
      </p>
      {error && <p className="text-sm text-bad">{t("The database update 0012 has not been run yet.")}</p>}
      {(await listView()) === "table" ? (
        <WikiTable
          label={t("Rules database")}
          cols={[
            { key: "name", label: t("Folder"), kind: "name" },
            { key: "n", label: t("Entries") },
            { key: "desc", label: t("Description"), kind: "text" },
          ]}
          rows={RULE_KINDS.map((k) => ({ id: k.kind, cells: { name: nameCell(t(k.plural), `${base}?kind=${k.kind}`), n: val(count(k.kind)), desc: val(t(k.hint)) } }))}
        />
      ) : <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {RULE_KINDS.map((k) => (
          <li key={k.kind}>
            <Link href={`${base}?kind=${k.kind}`} className="flex items-baseline justify-between border border-border bg-panel px-3 py-2 transition hover:border-accent">
              <span className="font-sc ">{t(k.plural)}</span>
              <span className="font-head text-2xl text-accent">{count(k.kind)}</span>
            </Link>
          </li>
        ))}
      </ul>}
      <div className="flex flex-wrap items-start gap-4">
        <Link href={base} className="btn">{t("Open the rules")}</Link>
        <details className="card min-w-64 flex-1">
          <summary className="cursor-pointer font-head text-xl font-bold">{t("+ New entry")}</summary>
          <div className="mt-3 max-w-sm"><NewEntryForm campaignId={campaign.id} /></div>
        </details>
      </div>
    </section>
  );
}
