import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListSwitch } from "@/components/list-switch";
import { PageHeader } from "@/components/page-header";
import { VisibilityBadge } from "@/components/visibility-badge";
import { nameCell, photoCell, tagsCell, textCell, val } from "@/components/wiki-cells";
import { WikiTable } from "@/components/wiki-table";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { loadCampaign } from "@/lib/campaign";
import { listView } from "@/lib/list-view";
import type { CampaignFile } from "@/lib/types";
import { previewOf } from "@/modules/library/files";
import { signedUrls } from "@/modules/library/signed-urls";

export const metadata: Metadata = { title: "Maps · Greedy World Archive" };

/** The regional maps the GM has shared. Battlemaps are shown live at the table. */
async function Maps({ params }: PageProps<"/campaigns/[id]/maps">) {
  const t = await getT();
  const { id } = await params;
  const { supabase } = await requireUser(`/campaigns/${id}/maps`);
  const [{ campaign, seesAll }, { data }] = await Promise.all([
    loadCampaign(id, `/campaigns/${id}/maps`),
    supabase
      .from("files")
      .select("*")
      .eq("campaign_id", id)
      .eq("kind", "region_map")
      .order("created_at", { ascending: false })
      .returns<CampaignFile[]>(),
  ]);
  const maps = (data ?? []).filter((f) => previewOf(f.mime_type) !== "none");
  const urls = await signedUrls(supabase, maps.filter((f) => previewOf(f.mime_type) === "image").map((f) => f.storage_path));
  const view = await listView();

  return (
    <div className="space-y-6">
      <PageHeader back={`/campaigns/${id}`} backLabel={campaign.name} eyebrow={t("Maps")} title={t("Regional maps")}>
        <Link href={`/campaigns/${id}/session`} className="btn-ghost mt-1 inline-flex">{t("Current battlemap →")}</Link>
      </PageHeader>
      {maps.length > 0 && <ListSwitch view={view} />}
      {maps.length === 0 ? (
        <p className="text-muted">{t("No regional maps shared yet.")}</p>
      ) : view === "table" ? (
        <WikiTable
          label={t("Regional maps")}
          cols={[
            { key: "title", label: t("Title"), kind: "name" },
            { key: "image", label: t("Picture"), kind: "widePic" },
            { key: "desc", label: t("Description"), kind: "text" },
            { key: "tags", label: t("Tags"), wrap: true },
            { key: "visible", label: t("Visibility") },
          ]}
          rows={maps.map((f) => {
            const href = `/campaigns/${id}/library/${f.id}`;
            return {
              id: f.id,
              cells: {
                title: nameCell(f.title, href),
                image: photoCell(href, urls.get(f.storage_path), "PDF"),
                desc: textCell(f.description),
                tags: tagsCell(f.tags),
                visible: seesAll ? val(f.visible_to_players ? 0 : 1, <VisibilityBadge visible={f.visible_to_players} />) : undefined,
              },
            };
          })}
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {maps.map((f) => (
            <li key={f.id}>
              <Link href={`/campaigns/${id}/library/${f.id}`} className="card card-hover block p-0">
                {urls.get(f.storage_path) ? (
                  // eslint-disable-next-line @next/next/no-img-element -- signed Supabase URL
                  <img src={urls.get(f.storage_path)} alt={f.title} className="aspect-[4/3] w-full bg-black object-cover" loading="lazy" />
                ) : (
                  <div className="grid aspect-[4/3] place-items-center bg-black text-muted" data-no-i18n>PDF</div>
                )}
                <div className="flex items-center justify-between gap-2 p-3">
                  <span className="font-head text-xl font-bold">{f.title}</span>
                  {seesAll && <VisibilityBadge visible={f.visible_to_players} />}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function MapsPage(props: PageProps<"/campaigns/[id]/maps">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <Maps {...props} />
    </Suspense>
  );
}
