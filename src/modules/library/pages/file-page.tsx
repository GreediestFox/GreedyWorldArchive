import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { formatSize, previewOf } from "@/modules/library/files";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import { kindLabel, type CampaignFile } from "@/lib/types";
import { deleteLibraryFile, setFileVisibility } from "../actions";
import { requireUser } from "@/lib/auth";
import { loadCampaign } from "@/lib/campaign";
import { signedLinks } from "@/lib/signed-links";
import { EditFileForm } from "../edit-form";
import { localeOf } from "@/i18n/core";
import { getLang, getT } from "@/i18n/server";

// Text files above this size are cut off in the reader; the full file is
// still a click away.
const TEXT_PREVIEW_BYTES = 300 * 1024;

async function FileView({ params }: PageProps<"/campaigns/[id]/library/[fileId]">) {
  const t = await getT();
  const { id, fileId } = await params;
  const library = `/campaigns/${id}/library`;
  const { supabase } = await requireUser(`${library}/${fileId}`);

  const [{ userId, campaign, isGm, nameOf }, { data: row }] = await Promise.all([
    loadCampaign(id, `${library}/${fileId}`),
    supabase.from("files").select("*").eq("id", fileId).eq("campaign_id", id).maybeSingle<CampaignFile>(),
  ]);
  if (!row) notFound();
  const file = { ...row, tags: row.tags ?? [], description: row.description ?? "" };

  const preview = previewOf(file.mime_type);
  const [links, { data: download }] = await Promise.all([
    signedLinks(supabase, [file.storage_path]),
    supabase.storage.from(STORAGE_BUCKET).createSignedUrl(file.storage_path, 60 * 60, { download: true }),
  ]);
  const url = links.get(file.storage_path);

  let text: string | null = null;
  let truncated = false;
  if (preview === "text") {
    const { data: blob } = await supabase.storage.from(STORAGE_BUCKET).download(file.storage_path);
    if (blob) {
      truncated = blob.size > TEXT_PREVIEW_BYTES;
      text = await (truncated ? blob.slice(0, TEXT_PREVIEW_BYTES) : blob).text();
    }
  }

  const canManage = isGm || file.uploaded_by === userId;

  return (
    <div className="space-y-8">
      <section className="page-hero hero-bleed space-y-3 pb-6">
        <Link href={library} className="nav-link text-[0.95rem] text-muted hover:text-foreground">
          {t("← Library of")} {campaign.name}
        </Link>
        <p className="eyebrow">{t(kindLabel(file.kind))}</p>
        <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{file.title}</h1>
        {file.tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {file.tags.map((t) => (
              <Link key={t} href={`${library}?tag=${encodeURIComponent(t)}`} className="chip text-muted hover:border-crimson">
                {t}
              </Link>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          {preview === "image" && url && (
            <a href={url} target="_blank" rel="noreferrer" title={t("Open full size")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={file.title} className="w-full border border-line/10 bg-shade/40" />
            </a>
          )}
          {preview === "pdf" && url && (
            <object data={url} type="application/pdf" className="h-[80vh] w-full border border-line/10 bg-shade/40">
              <p className="p-4 text-muted">
                {t("This browser can't show PDFs here.")} <a href={url} className="text-accent underline">{t("Open the PDF")}</a>.
              </p>
            </object>
          )}
          {preview === "text" && (
            <article className="card border-l-[3px] border-l-crimson">
              {text === null ? (
                <p className="text-muted">{t("Could not read this file.")}</p>
              ) : (
                <div className="whitespace-pre-wrap break-words font-body text-[1.05rem] leading-relaxed">{text}</div>
              )}
              {truncated && (
                <p className="mt-4 text-sm text-muted">
                  {t("Showing the first")} {formatSize(TEXT_PREVIEW_BYTES)}{t(". Download the file for the rest.")}
                </p>
              )}
            </article>
          )}
          {preview === "none" && <p className="text-muted">{t("No preview for this file type.")}</p>}
          {!url && <p className="text-bad">{t("Could not get a link to this file.")}</p>}
        </div>

        <aside className="space-y-6">
          <div className="card space-y-2 text-sm">
            {file.description && <p className="whitespace-pre-wrap text-base">{file.description}</p>}
            <p className="text-muted">
              {formatSize(file.size_bytes)} {t("· uploaded by")} {nameOf(file.uploaded_by)} {t("on")}{" "}
              {new Date(file.created_at).toLocaleDateString(localeOf(await getLang()), { day: "numeric", month: "short", year: "numeric" })}
            </p>
            {isGm && (
              <p className={file.visible_to_players ? "text-good" : "text-muted"}>
                {file.visible_to_players ? t("Players can see this.") : t("Only GMs can see this.")}
              </p>
            )}
            <div className="flex flex-wrap gap-2 pt-2">
              {download?.signedUrl && <a href={download.signedUrl} className="btn-ghost">{t("Download")}</a>}
              {url && <a href={url} target="_blank" rel="noreferrer" className="btn-ghost">{t("Open in new tab")}</a>}
            </div>
          </div>

          {canManage && (
            <div className="card space-y-4">
              <h2 className="text-2xl font-bold">{t("Edit")}</h2>
              {isGm && (
                <form action={setFileVisibility.bind(null, id, file.id, !file.visible_to_players)}>
                  <button className="btn-ghost w-full">{file.visible_to_players ? t("Hide from players") : t("Show to players")}</button>
                </form>
              )}
              <EditFileForm file={file} isGm={isGm} />
              <form action={deleteLibraryFile.bind(null, id, file.id, file.storage_path)} className="border-t border-line/10 pt-4">
                <button className="btn-ghost btn-danger w-full">{t("Delete file")}</button>
              </form>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

export default async function FilePage(props: PageProps<"/campaigns/[id]/library/[fileId]">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Opening file…")}</p>}>
      <FileView {...props} />
    </Suspense>
  );
}
