import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { GmGate } from "@/app/gm/gm-gate";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { loadCampaign } from "@/lib/campaign";
import type { Role } from "@/lib/types";
import { SAMPLE_CHARACTER } from "@/modules/characters/sample-character";
import { cleanLayout, type SheetLayout, type SheetTemplate } from "@/modules/characters/templates";
import { characterBase, sheetValueNames } from "../base-values";
import { iconLinks, loadEntries } from "../data";
import { EntryEditor } from "../entry-editor";

export const metadata: Metadata = { title: "Rules entry · GM side · Greedy World Archive" };

async function Editor({ params }: PageProps<"/gm/[id]/rules/[entryId]">) {
  const t = await getT();
  const { id, entryId } = await params;
  const { supabase, campaign, isGm } = await loadCampaign(id, `/gm/${id}/rules/${entryId}`);
  if (!isGm) redirect(`/campaigns/${id}/rules/${entryId}`);
  const [{ entries }, { data: details }, { data: templates }] = await Promise.all([
    loadEntries(supabase, id),
    supabase.from("rule_entry_details").select("full_desc").eq("entry_id", entryId).maybeSingle<{ full_desc: string }>(),
    supabase.from("sheet_templates").select("layout").eq("campaign_id", id).returns<Pick<SheetTemplate, "layout">[]>(),
  ]);
  const entry = entries.find((e) => e.id === entryId);
  if (!entry) notFound();
  // Own values of every sheet of the campaign can be used in formulas.
  const merged: SheetLayout = { blocks: (templates ?? []).flatMap((x) => cleanLayout(x.layout).blocks) };
  const links = await iconLinks(supabase, [entry]);

  return (
    <div className="space-y-6">
      <section className="page-hero hero-bleed space-y-2 pb-4">
        <Link href={`/campaigns/${id}/rules`} className="nav-link text-[0.95rem] text-muted hover:text-foreground">← {t("Rules")} · {campaign.name}</Link>
        <p className="eyebrow">{t("GM side · Rules entry")}</p>
        <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{entry.name}</h1>
        <Link href={`/campaigns/${id}/rules/${entry.id}`} className="text-sm text-accent hover:underline">{t("See it as players do →")}</Link>
      </section>
      <EntryEditor
        campaignId={id}
        entry={entry}
        fullDesc={details?.full_desc ?? ""}
        iconUrl={entry.icon_path ? links[entry.icon_path] ?? null : null}
        others={entries.filter((e) => e.id !== entry.id)}
        sheetNames={[...new Set(sheetValueNames(merged))]}
        sampleBase={characterBase(SAMPLE_CHARACTER, merged)}
      />
    </div>
  );
}

/** Players go to the player side; GMs meet the GM password first. */
async function Gated(props: PageProps<"/gm/[id]/rules/[entryId]">) {
  const { id, entryId } = await props.params;
  const { supabase, userId } = await requireUser(`/gm/${id}/rules/${entryId}`);
  const { data } = await supabase
    .from("campaign_members").select("role").eq("campaign_id", id).eq("user_id", userId).maybeSingle<{ role: Role }>();
  if (data?.role !== "gm") redirect(`/campaigns/${id}/rules/${entryId}`);
  return (
    <GmGate next={`/gm/${id}/rules/${entryId}`}>
      <Editor {...props} />
    </GmGate>
  );
}

export default async function RuleEditPage(props: PageProps<"/gm/[id]/rules/[entryId]">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <Gated {...props} />
    </Suspense>
  );
}
