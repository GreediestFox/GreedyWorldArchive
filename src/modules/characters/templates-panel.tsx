import Link from "next/link";
import { nameCell, val } from "@/components/wiki-cells";
import { WikiTable } from "@/components/wiki-table";
import { getT } from "@/i18n/server";
import { listView } from "@/lib/list-view";
import type { CampaignContext } from "@/modules/types";
import { NewTemplateForm } from "./new-template-form";
import type { SheetTemplate } from "./templates";

/** GM side: the campaign's character sheet templates. Only the GM designs them. */
export async function SheetTemplatesPanel({ ctx, number }: { ctx: CampaignContext; number: string }) {
  const t = await getT();
  const { supabase, campaign } = ctx;
  const [tplRes, charRes] = await Promise.all([
    supabase.from("sheet_templates").select("*").eq("campaign_id", campaign.id).order("name").returns<SheetTemplate[]>(),
    supabase.from("characters").select("template_id").eq("campaign_id", campaign.id).returns<{ template_id: string | null }[]>(),
  ]);
  const used = new Map<string, number>();
  for (const c of charRes.data ?? []) if (c.template_id) used.set(c.template_id, (used.get(c.template_id) ?? 0) + 1);
  const templates = tplRes.data ?? [];

  return (
    <section id="sheets" className="scroll-mt-20 space-y-4">
      <p className="num">{number}</p>
      <h2 className="section-title">{t("Character sheets")}</h2>
      <p className="text-sm text-muted">
        {t("The sheets players can pick from when they create a character. Choose which blocks a sheet holds, in which order, and which show on the small overview. Drafts stay hidden from players.")}
      </p>
      {tplRes.error && <p className="text-sm text-bad">{t("The database update 0011 has not been run yet.")}</p>}
      {templates.length > 0 && (await listView()) === "table" ? (
        <WikiTable
          label={t("Character sheets")}
          cols={[
            { key: "name", label: t("Name"), kind: "name" },
            { key: "status", label: t("Status") },
            { key: "blocks", label: t("Blocks") },
            { key: "used", label: t("Characters") },
            { key: "go", label: t("Actions"), fixed: true },
          ]}
          rows={templates.map((x) => ({
            id: x.id,
            cells: {
              name: nameCell(x.name, `/gm/${campaign.id}/sheets/${x.id}`),
              status: val(x.published ? t("Players can pick it") : t("Draft")),
              blocks: val(x.layout?.blocks?.length ?? 0),
              used: val(used.get(x.id) ?? 0),
              go: val(1, <Link href={`/gm/${campaign.id}/sheets/${x.id}`} className="text-accent hover:underline">{t("Design this sheet →")}</Link>),
            },
          }))}
        />
      ) : (
      <ul className="grid gap-3 md:grid-cols-2">
        {templates.map((x) => (
          <li key={x.id}>
            <Link href={`/gm/${campaign.id}/sheets/${x.id}`} className="group block border border-border bg-panel p-4 transition hover:border-accent" data-testid="template-card">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-head text-2xl font-bold group-hover:text-accent">{x.name}</span>
                <span className={`chip ${x.published ? "text-accent" : "text-muted"}`}>{x.published ? t("Players can pick it") : t("Draft")}</span>
              </span>
              <span className="mt-1 block text-sm text-muted">
                {t("{n} blocks", { n: x.layout?.blocks?.length ?? 0 })} · {t("{n} characters", { n: used.get(x.id) ?? 0 })}
              </span>
              <span className="mt-2 block text-sm text-accent">{t("Design this sheet →")}</span>
            </Link>
          </li>
        ))}
      </ul>
      )}
      <details className="card">
        <summary className="cursor-pointer font-head text-2xl font-bold">{t("+ New character sheet")}</summary>
        <div className="mt-4">
          <NewTemplateForm campaignId={campaign.id} />
        </div>
      </details>
    </section>
  );
}
