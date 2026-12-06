import Link from "next/link";
import { VisibilityBadge } from "@/components/visibility-badge";
import type { CampaignFile } from "@/lib/types";
import type { CampaignContext } from "@/modules/types";
import { FileActions } from "./file-actions";
import { formatSize } from "./files";
import { signedUrls } from "./signed-urls";
import { UploadForm } from "./upload-form";
import { getT } from "@/i18n/server";

/** Campaign home: upload, maps and battlemaps, handouts. Lore files show in the lore panel. */
export async function LibraryPanel({ ctx, number }: { ctx: CampaignContext; number: string }) {
  const t = await getT();
  const { supabase, userId, campaign, isGm, isObserver, seesAll, nameOf } = ctx;
  const { data } = await supabase
    .from("files")
    .select("*")
    .eq("campaign_id", campaign.id)
    .order("created_at", { ascending: false })
    .returns<CampaignFile[]>();
  const files = data ?? [];
  const maps = files.filter((f) => f.kind === "region_map" || f.kind === "battlemap");
  const otherFiles = files.filter((f) => f.kind === "handout" || f.kind === "other");
  const signed = await signedUrls(supabase, [...maps, ...otherFiles].map((f) => f.storage_path));
  const canManage = (f: CampaignFile) => isGm || f.uploaded_by === userId;

  return (
    <>
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="section-title">{t("Upload")}</h2>
          <Link href={`/campaigns/${campaign.id}/library`} className="btn-ghost">
            {t("Open the library (")}{files.length}) →
          </Link>
        </div>
        {isObserver ? (
          <p className="text-sm text-muted">{t("Observers can look at the library but not upload.")}</p>
        ) : (
          <UploadForm campaignId={campaign.id} isGm={isGm} />
        )}
      </section>

      <section className="space-y-4">
        <p className="num">{number}</p>
        <h2 className="section-title">{t("Maps and battlemaps")}</h2>
        {maps.length === 0 && <p className="text-sm text-muted">{t("No maps yet.")}</p>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {maps.map((f) => {
            const url = signed.get(f.storage_path);
            return (
              <figure key={f.id} className="card card-hover space-y-3 p-3">
                {url && f.mime_type.startsWith("image/") ? (
                  <a href={url} target="_blank" rel="noreferrer">
                    {/* Signed URLs change every hour, so next/image caching would not help. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={f.title} className="aspect-video w-full object-cover" />
                  </a>
                ) : (
                  url && <a href={url} target="_blank" rel="noreferrer" className="text-accent underline">{t("Open file")}</a>
                )}
                <figcaption className="flex items-center justify-between gap-2 text-sm">
                  <Link href={`/campaigns/${campaign.id}/library/${f.id}`} className="font-head text-lg font-bold hover:text-accent">
                    {f.title}
                  </Link>
                  <span className="flex items-center gap-2">
                    <span className="chip text-muted">{f.kind === "battlemap" ? t("Battlemap") : t("Region")}</span>
                    {seesAll && <VisibilityBadge visible={f.visible_to_players} />}
                  </span>
                </figcaption>
                <FileActions file={f} campaignId={campaign.id} canManage={canManage(f)} isGm={isGm} />
              </figure>
            );
          })}
        </div>
      </section>

      {otherFiles.length > 0 && (
        <section className="space-y-4">
          <h2 className="section-title">{t("Handouts and other files")}</h2>
          {otherFiles.map((f) => (
            <div key={f.id} className="card flex flex-wrap items-center justify-between gap-2">
              <a href={signed.get(f.storage_path)} target="_blank" rel="noreferrer" className="font-head text-lg font-bold text-accent hover:underline">
                {f.title}
              </a>
              <span className="flex items-center gap-2 text-sm text-muted">
                {formatSize(f.size_bytes)} · {nameOf(f.uploaded_by)} {seesAll && <VisibilityBadge visible={f.visible_to_players} />}
              </span>
              <FileActions file={f} campaignId={campaign.id} canManage={canManage(f)} isGm={isGm} />
            </div>
          ))}
        </section>
      )}
    </>
  );
}
