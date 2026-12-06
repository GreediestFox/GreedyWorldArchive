"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { parseTags } from "@/modules/library/files";
import { createClient } from "@/lib/supabase/client";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import { FILE_KINDS, type FileKind } from "@/lib/types";
import { useT } from "@/i18n/client";

const ACCEPT = "image/png,image/jpeg,image/webp,image/gif,text/plain,text/markdown,application/pdf,.txt,.md";
const MAX_BYTES = 50 * 1024 * 1024;

function guessMime(file: File): string {
  if (file.type) return file.type;
  if (file.name.toLowerCase().endsWith(".md")) return "text/markdown";
  if (file.name.toLowerCase().endsWith(".txt")) return "text/plain";
  return "application/octet-stream";
}

function titleFromName(name: string) {
  return name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || name;
}

/**
 * Uploads straight from the browser to Supabase Storage, so large maps don't
 * pass through the server (Vercel caps request bodies at about 4.5 MB).
 * Several files can go at once; they share the type, tags and visibility.
 */
export function UploadForm({
  campaignId,
  isGm,
  defaultKind,
}: {
  campaignId: string;
  isGm: boolean;
  defaultKind?: FileKind;
}) {
  const t = useT();
  const router = useRouter();
  // Unique ids: Next keeps the previous page mounted (hidden) after a
  // client-side navigation, so the campaign page's form may still exist.
  const uid = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const [kind, setKind] = useState<FileKind>(defaultKind ?? (isGm ? "region_map" : "handout"));

  function onFilesChosen(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    setCount(files.length);
    // Text and PDFs are almost always lore; switch away from a map type.
    if (files.length && files.every((f) => !guessMime(f).startsWith("image/")) && (kind === "region_map" || kind === "battlemap")) {
      setKind("lore");
    }
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const files = data.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length === 0) {
      setError(t("Choose at least one file."));
      return;
    }
    const tooBig = files.find((f) => f.size > MAX_BYTES);
    if (tooBig) {
      setError(t("{name} is over 50 MB.", { name: tooBig.name }));
      return;
    }

    const title = String(data.get("title") ?? "").trim();
    const description = String(data.get("description") ?? "").trim().slice(0, 2000);
    const tags = parseTags(String(data.get("tags") ?? ""));
    // Players' own uploads are shared with the group; the GM chooses.
    const visible = isGm ? data.get("visible_to_players") === "on" : true;

    setBusy(true);
    setError(null);
    const supabase = createClient();
    const failed: string[] = [];

    for (const [i, file] of files.entries()) {
      setProgress(files.length > 1 ? t("Uploading {n} of {total}…", { n: i + 1, total: files.length }) : t("Uploading…"));
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-80);
      const path = `${campaignId}/${crypto.randomUUID()}-${safeName}`;
      const mime = guessMime(file);

      const upload = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(path, file, { contentType: mime, upsert: false });
      if (upload.error) {
        failed.push(`${file.name}: ${upload.error.message}`);
        continue;
      }

      const insert = await supabase.from("files").insert({
        campaign_id: campaignId,
        kind,
        // A typed title only makes sense for a single file.
        title: (files.length === 1 && title) || titleFromName(file.name),
        description,
        tags,
        storage_path: path,
        mime_type: mime,
        size_bytes: file.size,
        visible_to_players: visible,
      });
      if (insert.error) {
        await supabase.storage.from(STORAGE_BUCKET).remove([path]);
        failed.push(`${file.name}: ${insert.error.message}`);
      }
    }

    setBusy(false);
    setProgress(null);
    if (failed.length) {
      setError(`${t("Some files did not upload.")} ${failed.join(" · ")}`);
    } else {
      form.reset();
      setCount(0);
    }
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="card grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${uid}-file`}>{t("Files (images, .txt, .md or .pdf, up to 50 MB each)")}</label>
        <input id={`${uid}-file`} name="file" type="file" accept={ACCEPT} multiple required className="text-sm" onChange={onFilesChosen} />
      </div>
      <div>
        <label className="label" htmlFor={`${uid}-title`}>{t("Title")}</label>
        <input
          className="input"
          id={`${uid}-title`}
          name="title"
          placeholder={count > 1 ? t("Each file keeps its own name") : t("Defaults to the file name")}
          maxLength={200}
          disabled={count > 1}
        />
      </div>
      <div>
        <label className="label" htmlFor={`${uid}-kind`}>{t("Type")}</label>
        <select className="input" id={`${uid}-kind`} name="kind" value={kind} onChange={(e) => setKind(e.target.value as FileKind)}>
          {FILE_KINDS.map((k) => (
            <option key={k.value} value={k.value}>{t(k.label)}</option>
          ))}
        </select>
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${uid}-tags`}>{t("Tags, separated by commas")}</label>
        <input className="input" id={`${uid}-tags`} name="tags" placeholder={t("Northreach, session 3, bandits")} maxLength={600} />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${uid}-description`}>{t("Note (optional)")}</label>
        <textarea className="input" id={`${uid}-description`} name="description" rows={2} maxLength={2000} placeholder={t("What players should know, or a reminder for yourself")} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
        {isGm ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="visible_to_players" /> {t("Show to players now")}
          </label>
        ) : (
          <span className="text-sm text-muted">{t("Your uploads are shared with the party.")}</span>
        )}
        <button className="btn" disabled={busy}>{busy ? progress : count > 1 ? t("Upload {n} files", { n: count }) : t("Upload")}</button>
      </div>
      {error && <p className="text-sm text-[#f26457] sm:col-span-2">{error}</p>}
    </form>
  );
}
