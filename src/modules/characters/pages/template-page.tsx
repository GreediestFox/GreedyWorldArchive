import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { GmGate } from "@/app/gm/gm-gate";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { loadCampaign } from "@/lib/campaign";
import type { Role } from "@/lib/types";
import { iconLinks, loadEntries } from "@/modules/rules/data";
import { TemplateEditor } from "../template-editor";
import { cleanLayout, type SheetTemplate } from "../templates";

export const metadata: Metadata = { title: "Character sheet design · Greedy World Archive" };

async function Editor({ params }: PageProps<"/gm/[id]/sheets/[templateId]">) {
  const t = await getT();
  const { id, templateId } = await params;
  const { supabase, campaign, isGm } = await loadCampaign(id, `/gm/${id}/sheets/${templateId}`);
  if (!isGm) redirect(`/campaigns/${id}`);
  const [{ data: template }, { count }, { entries }] = await Promise.all([
    supabase.from("sheet_templates").select("*").eq("id", templateId).eq("campaign_id", id).maybeSingle<SheetTemplate>(),
    supabase.from("characters").select("id", { count: "exact", head: true }).eq("template_id", templateId),
    loadEntries(supabase, id),
  ]);
  const icons = await iconLinks(supabase, entries);
  const tagCount = new Map<string, number>();
  for (const r of entries) for (const tg of r.tags ?? []) tagCount.set(tg, (tagCount.get(tg) ?? 0) + 1);
  const ruleTags = [...tagCount].map(([tag, n]) => ({ tag, n })).sort((a, b) => a.tag.localeCompare(b.tag, "de"));
  if (!template) notFound();

  return (
    <div className="space-y-6">
      <section className="page-hero hero-bleed space-y-2 pb-4">
        <Link href={`/gm/${id}#sheets`} className="nav-link text-[0.95rem] text-muted hover:text-foreground">← {campaign.name}</Link>
        <p className="eyebrow">{t("GM side · Character sheet")}</p>
        <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{template.name}</h1>
      </section>
      <TemplateEditor
        campaignId={id}
        template={{ ...template, layout: cleanLayout(template.layout) }}
        usedBy={count ?? 0}
        ruleTags={ruleTags}
        entries={entries}
        icons={icons}
      />
    </div>
  );
}

/** Players go to the player side; GMs meet the GM password first. */
async function Gated(props: PageProps<"/gm/[id]/sheets/[templateId]">) {
  const { id, templateId } = await props.params;
  const { supabase, userId } = await requireUser(`/gm/${id}/sheets/${templateId}`);
  const { data } = await supabase
    .from("campaign_members").select("role").eq("campaign_id", id).eq("user_id", userId).maybeSingle<{ role: Role }>();
  if (data?.role !== "gm") redirect(`/campaigns/${id}`);
  return (
    <GmGate next={`/gm/${id}/sheets/${templateId}`}>
      <Editor {...props} />
    </GmGate>
  );
}

export default async function TemplatePage(props: PageProps<"/gm/[id]/sheets/[templateId]">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <Gated {...props} />
    </Suspense>
  );
}
