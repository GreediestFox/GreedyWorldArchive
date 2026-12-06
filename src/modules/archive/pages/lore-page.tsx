import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { VisibilityBadge } from "@/components/visibility-badge";
import { getT } from "@/i18n/server";
import { loadCampaign } from "@/lib/campaign";
import type { LoreEntry } from "@/lib/types";

export const metadata: Metadata = { title: "Lore · Greedy World Archive" };

/** One lore entry to read, on its own page (search results link here). */
async function Lore({ params }: PageProps<"/campaigns/[id]/archive/lore/[entryId]">) {
  const t = await getT();
  const { id, entryId } = await params;
  const { supabase, seesAll } = await loadCampaign(id, `/campaigns/${id}/archive/lore/${entryId}`);
  const { data: entry } = await supabase
    .from("lore_entries")
    .select("*")
    .eq("id", entryId)
    .eq("campaign_id", id)
    .maybeSingle<LoreEntry>();
  if (!entry) notFound();

  return (
    <article className="space-y-6">
      <PageHeader back={`/campaigns/${id}/archive?tab=lore`} backLabel={t("Archive")} eyebrow={t("Lore")} title={entry.title}>
        {seesAll && <VisibilityBadge visible={entry.visible_to_players} />}
      </PageHeader>
      <div className="max-w-3xl whitespace-pre-wrap text-[1.1rem] leading-relaxed">{entry.body}</div>
    </article>
  );
}

export default async function LorePage(props: PageProps<"/campaigns/[id]/archive/lore/[entryId]">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <Lore {...props} />
    </Suspense>
  );
}
