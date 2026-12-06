import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { UploadForm } from "@/components/upload-form";
import { requireUser } from "@/lib/auth";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import type { Campaign, CampaignFile, Character, LoreEntry, Role } from "@/lib/types";
import { deleteFile, deleteLoreEntry, setFileVisibility, setLoreVisibility } from "./actions";
import { CharacterForm, LoreForm } from "./forms";

type Member = { user_id: string; role: Role; profiles: { display_name: string } | null };

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function VisibilityBadge({ visible }: { visible: boolean }) {
  return (
    <span className={`rounded px-1.5 py-0.5 text-xs ${visible ? "bg-green-900/60 text-green-300" : "bg-stone-800 text-muted"}`}>
      {visible ? "Shared" : "GM only"}
    </span>
  );
}

function FileActions({ file, campaignId, canManage, isGm }: {
  file: CampaignFile;
  campaignId: string;
  canManage: boolean;
  isGm: boolean;
}) {
  if (!canManage) return null;
  return (
    <div className="flex gap-2">
      {isGm && (
        <form action={setFileVisibility.bind(null, campaignId, file.id, !file.visible_to_players)}>
          <button className="btn-ghost text-xs">{file.visible_to_players ? "Hide" : "Show to players"}</button>
        </form>
      )}
      <form action={deleteFile.bind(null, campaignId, file.id, file.storage_path)}>
        <button className="btn-ghost text-xs hover:border-red-500">Delete</button>
      </form>
    </div>
  );
}

async function CampaignContent({ params }: PageProps<"/campaigns/[id]">) {
  const { id } = await params;
  const { supabase, userId } = await requireUser(`/campaigns/${id}`);

  const [campaignRes, membersRes, filesRes, loreRes, charactersRes] = await Promise.all([
    supabase.from("campaigns").select("*").eq("id", id).maybeSingle<Campaign>(),
    supabase.from("campaign_members").select("user_id, role, profiles(display_name)").eq("campaign_id", id).returns<Member[]>(),
    supabase.from("files").select("*").eq("campaign_id", id).order("created_at", { ascending: false }).returns<CampaignFile[]>(),
    supabase.from("lore_entries").select("*").eq("campaign_id", id).order("created_at", { ascending: false }).returns<LoreEntry[]>(),
    supabase.from("characters").select("*").eq("campaign_id", id).order("name").returns<Character[]>(),
  ]);

  const campaign = campaignRes.data;
  if (!campaign) notFound();

  const members = membersRes.data ?? [];
  const isGm = members.some((m) => m.user_id === userId && m.role === "gm");
  const nameOf = (uid: string) => members.find((m) => m.user_id === uid)?.profiles?.display_name || "Unknown";

  const files = filesRes.data ?? [];
  const lore = loreRes.data ?? [];
  const characters = charactersRes.data ?? [];

  // Private bucket: hand out short-lived signed links.
  const signed = new Map<string, string>();
  if (files.length) {
    const { data } = await supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUrls(files.map((f) => f.storage_path), 60 * 60);
    for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl);
  }

  const maps = files.filter((f) => f.kind === "region_map" || f.kind === "battlemap");
  const loreFiles = files.filter((f) => f.kind === "lore");
  const otherFiles = files.filter((f) => f.kind === "handout" || f.kind === "other");
  const canManage = (f: CampaignFile) => isGm || f.uploaded_by === userId;

  return (
    <div className="space-y-10">
      <section className="space-y-2">
        <Link href="/campaigns" className="text-sm text-muted hover:text-accent">← All campaigns</Link>
        <h1 className="text-3xl font-bold">{campaign.name}</h1>
        {campaign.description && <p className="text-muted">{campaign.description}</p>}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <span>
            Party:{" "}
            {members.map((m) => `${m.profiles?.display_name || "Unknown"}${m.role === "gm" ? " (GM)" : ""}`).join(", ")}
          </span>
          {isGm && (
            <span>
              Invite code: <code className="rounded bg-panel px-2 py-0.5 font-mono text-accent">{campaign.invite_code}</code>
            </span>
          )}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Upload</h2>
        <UploadForm campaignId={campaign.id} isGm={isGm} />
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Maps and battlemaps</h2>
        {maps.length === 0 && <p className="text-sm text-muted">No maps yet.</p>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {maps.map((f) => {
            const url = signed.get(f.storage_path);
            return (
              <figure key={f.id} className="card space-y-2">
                {url && f.mime_type.startsWith("image/") ? (
                  <a href={url} target="_blank" rel="noreferrer">
                    {/* Signed URLs change every hour, so next/image caching would not help. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={f.title} className="aspect-video w-full rounded object-cover" />
                  </a>
                ) : (
                  url && <a href={url} target="_blank" rel="noreferrer" className="text-accent underline">Open file</a>
                )}
                <figcaption className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium">{f.title}</span>
                  <span className="flex items-center gap-2">
                    <span className="text-xs text-muted">{f.kind === "battlemap" ? "Battlemap" : "Region"}</span>
                    {isGm && <VisibilityBadge visible={f.visible_to_players} />}
                  </span>
                </figcaption>
                <FileActions file={f} campaignId={campaign.id} canManage={canManage(f)} isGm={isGm} />
              </figure>
            );
          })}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Lore</h2>
        {lore.length === 0 && loreFiles.length === 0 && <p className="text-sm text-muted">No lore yet.</p>}
        <div className="space-y-3">
          {lore.map((entry) => (
            <details key={entry.id} className="card">
              <summary className="flex cursor-pointer items-center justify-between gap-2">
                <span className="font-medium">{entry.title}</span>
                {isGm && <VisibilityBadge visible={entry.visible_to_players} />}
              </summary>
              <div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{entry.body}</div>
              {isGm && (
                <div className="mt-3 flex gap-2">
                  <form action={setLoreVisibility.bind(null, campaign.id, entry.id, !entry.visible_to_players)}>
                    <button className="btn-ghost text-xs">{entry.visible_to_players ? "Hide" : "Show to players"}</button>
                  </form>
                  <form action={deleteLoreEntry.bind(null, campaign.id, entry.id)}>
                    <button className="btn-ghost text-xs hover:border-red-500">Delete</button>
                  </form>
                </div>
              )}
            </details>
          ))}
          {loreFiles.map((f) => (
            <div key={f.id} className="card flex flex-wrap items-center justify-between gap-2">
              <a href={signed.get(f.storage_path)} target="_blank" rel="noreferrer" className="font-medium text-accent underline">
                {f.title}
              </a>
              <span className="flex items-center gap-2 text-xs text-muted">
                {formatSize(f.size_bytes)} {isGm && <VisibilityBadge visible={f.visible_to_players} />}
              </span>
              <FileActions file={f} campaignId={campaign.id} canManage={canManage(f)} isGm={isGm} />
            </div>
          ))}
        </div>
        {isGm && <LoreForm campaignId={campaign.id} />}
      </section>

      {otherFiles.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">Handouts and other files</h2>
          {otherFiles.map((f) => (
            <div key={f.id} className="card flex flex-wrap items-center justify-between gap-2">
              <a href={signed.get(f.storage_path)} target="_blank" rel="noreferrer" className="font-medium text-accent underline">
                {f.title}
              </a>
              <span className="flex items-center gap-2 text-xs text-muted">
                {formatSize(f.size_bytes)} · {nameOf(f.uploaded_by)} {isGm && <VisibilityBadge visible={f.visible_to_players} />}
              </span>
              <FileActions file={f} campaignId={campaign.id} canManage={canManage(f)} isGm={isGm} />
            </div>
          ))}
        </section>
      )}

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Characters</h2>
        {characters.length === 0 && <p className="text-sm text-muted">No characters yet.</p>}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {characters.map((c) => (
            <li key={c.id}>
              <Link href={`/campaigns/${campaign.id}/characters/${c.id}`} className="card block hover:border-accent">
                <div className="font-semibold">{c.name}</div>
                <div className="text-sm text-muted">
                  {[c.ancestry, c.class_name].filter(Boolean).join(" ")} · Level {c.level}
                </div>
                <div className="mt-1 text-xs text-muted">
                  HP {c.hp_current}/{c.hp_max} · AC {c.armor_class} · played by {nameOf(c.owner_id)}
                </div>
              </Link>
            </li>
          ))}
        </ul>
        <details className="card">
          <summary className="cursor-pointer font-semibold">Create a character</summary>
          <div className="mt-4">
            <CharacterForm campaignId={campaign.id} />
          </div>
        </details>
      </section>
    </div>
  );
}

export default function CampaignPage(props: PageProps<"/campaigns/[id]">) {
  return (
    <Suspense fallback={<p className="text-muted">Loading campaign…</p>}>
      <CampaignContent {...props} />
    </Suspense>
  );
}
