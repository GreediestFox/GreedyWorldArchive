"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import { FILE_KINDS, type FileKind } from "@/lib/types";

const ACCEPT = "image/png,image/jpeg,image/webp,image/gif,text/plain,text/markdown,application/pdf,.txt,.md";
const MAX_BYTES = 50 * 1024 * 1024;

function guessMime(file: File): string {
  if (file.type) return file.type;
  if (file.name.toLowerCase().endsWith(".md")) return "text/markdown";
  if (file.name.toLowerCase().endsWith(".txt")) return "text/plain";
  return "application/octet-stream";
}

/**
 * Uploads straight from the browser to Supabase Storage, so large maps don't
 * pass through the server (Vercel caps request bodies at about 4.5 MB).
 */
export function UploadForm({ campaignId, isGm }: { campaignId: string; isGm: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setError("Choose a file.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("Files can be at most 50 MB.");
      return;
    }

    setBusy(true);
    setError(null);
    const supabase = createClient();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-80);
    const path = `${campaignId}/${crypto.randomUUID()}-${safeName}`;
    const mime = guessMime(file);

    const upload = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(path, file, { contentType: mime, upsert: false });
    if (upload.error) {
      setBusy(false);
      setError(upload.error.message);
      return;
    }

    const title = String(data.get("title") ?? "").trim() || file.name;
    const insert = await supabase.from("files").insert({
      campaign_id: campaignId,
      kind: data.get("kind") as FileKind,
      title,
      storage_path: path,
      mime_type: mime,
      size_bytes: file.size,
      // Players' own uploads are shared with the group; the GM chooses.
      visible_to_players: isGm ? data.get("visible_to_players") === "on" : true,
    });
    if (insert.error) {
      await supabase.storage.from(STORAGE_BUCKET).remove([path]);
      setBusy(false);
      setError(insert.error.message);
      return;
    }

    form.reset();
    setBusy(false);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="card grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <div className="sm:col-span-3">
        <label className="label" htmlFor="file">File (image, .txt, .md or .pdf, up to 50 MB)</label>
        <input id="file" name="file" type="file" accept={ACCEPT} required className="text-sm" />
      </div>
      <div>
        <label className="label" htmlFor="title">Title</label>
        <input className="input" id="title" name="title" placeholder="Defaults to the file name" maxLength={200} />
      </div>
      <div>
        <label className="label" htmlFor="kind">Type</label>
        <select className="input" id="kind" name="kind" defaultValue={isGm ? "region_map" : "handout"}>
          {FILE_KINDS.map((k) => (
            <option key={k.value} value={k.value}>{k.label}</option>
          ))}
        </select>
      </div>
      <button className="btn" disabled={busy}>{busy ? "Uploading…" : "Upload"}</button>
      {isGm && (
        <label className="flex items-center gap-2 text-sm sm:col-span-3">
          <input type="checkbox" name="visible_to_players" /> Show to players now
        </label>
      )}
      {error && <p className="text-sm text-[#f26457] sm:col-span-3">{error}</p>}
    </form>
  );
}
