import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { UploadForm } from "@/components/upload-form";
import { requireUser } from "@/lib/auth";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import type { Campaign, CampaignFile, Character, LoreEntry, Role } from "@/lib/types";
import { deleteFile, deleteLoreEntry, setFileVisibility, setLoreVisibility } from "./actions";
import { LoreForm } from "./forms";

type Member = { user_id: string; role: Role; profiles: { display_name: string } | null };

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function VisibilityBadge({ visible }: { visible: boolean }) {
  return (
    <span className={`chip ${visible ? "border-[#5fd37a66] text-[#5fd37a]" : "text-muted"}`}>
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
          <button className="btn-ghost px-3 py-1 text-sm">{file.visible_to_players ? "Hide" : "Show to players"}</button>
        </form>
      )}
      <form action={deleteFile.bind(null, campaignId, file.id, file.storage_path)}>
        <button className="btn-ghost btn-danger px-3 py-1 text-sm">Delete</button>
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
      <section className="page-hero -mx-5 -mt-10 space-y-3 px-5 pb-6 pt-10">
        <Link href="/campaigns" className="nav-link text-[0.95rem] text-muted hover:text-foreground">← All campaigns</Link>
        <p className="eyebrow">{isGm ? "You are the GM" : "You are a player"}</p>
        <h1 className="text-[clamp(2.5rem,6vw,4.5rem)] font-bold leading-none">{campaign.name}</h1>
        {campaign.description && <p className="text-muted">{campaign.description}</p>}
        <div className="pt-1">
          <Link href={`/campaigns/${campaign.id}/session`} className="btn">
            {isGm ? "Open the table" : "Join the table"}
          </Link>
          <Link href={`/campaigns/${campaign.id}/bestiary`} className="btn-ghost ml-3">
            Bestiary
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <span>
            Party:{" "}
            {members.map((m) => `${m.profiles?.display_name || "Unknown"}${m.role === "gm" ? " (GM)" : ""}`).join(", ")}
          </span>
          {isGm && (
            <span>
              Invite code: <code className="border border-crimson bg-black/50 px-2 py-0.5 font-mono text-accent">{campaign.invite_code}</code>
            </span>
          )}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="section-title">Upload</h2>
          <Link href={`/campaigns/${campaign.id}/library`} className="btn-ghost">
            Open the library ({files.length}) →
          </Link>
        </div>
        <UploadForm campaignId={campaign.id} isGm={isGm} />
      </section>

      <section className="space-y-4">
        <p className="num">I</p>
        <h2 className="section-title">Maps and battlemaps</h2>
        {maps.length === 0 && <p className="text-sm text-muted">No maps yet.</p>}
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
                  url && <a href={url} target="_blank" rel="noreferrer" className="text-accent underline">Open file</a>
                )}
                <figcaption className="flex items-center justify-between gap-2 text-sm">
                  <Link href={`/campaigns/${campaign.id}/library/${f.id}`} className="font-head text-lg font-bold hover:text-accent">
                    {f.title}
                  </Link>
                  <span className="flex items-center gap-2">
                    <span className="chip text-muted">{f.kind === "battlemap" ? "Battlemap" : "Region"}</span>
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
        <p className="num">II</p>
        <h2 className="section-title">Lore</h2>
        {lore.length === 0 && loreFiles.length === 0 && <p className="text-sm text-muted">No lore yet.</p>}
        <div className="space-y-3">
          {lore.map((entry) => (
            <details key={entry.id} className="card border-l-[3px] border-l-crimson">
              <summary className="flex cursor-pointer items-center justify-between gap-2">
                <span className="font-head text-xl font-bold">{entry.title}</span>
                {isGm && <VisibilityBadge visible={entry.visible_to_players} />}
              </summary>
              <div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{entry.body}</div>
              {isGm && (
                <div className="mt-3 flex gap-2">
                  <form action={setLoreVisibility.bind(null, campaign.id, entry.id, !entry.visible_to_players)}>
                    <button className="btn-ghost px-3 py-1 text-sm">{entry.visible_to_players ? "Hide" : "Show to players"}</button>
                  </form>
                  <form action={deleteLoreEntry.bind(null, campaign.id, entry.id)}>
                    <button className="btn-ghost btn-danger px-3 py-1 text-sm">Delete</button>
                  </form>
                </div>
              )}
            </details>
          ))}
          {loreFiles.map((f) => (
            <div key={f.id} className="card flex flex-wrap items-center justify-between gap-2">
              <a href={signed.get(f.storage_path)} target="_blank" rel="noreferrer" className="font-head text-lg font-bold text-accent hover:underline">
                {f.title}
              </a>
              <span className="flex items-center gap-2 text-sm text-muted">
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
          <h2 className="section-title">Handouts and other files</h2>
          {otherFiles.map((f) => (
            <div key={f.id} className="card flex flex-wrap items-center justify-between gap-2">
              <a href={signed.get(f.storage_path)} target="_blank" rel="noreferrer" className="font-head text-lg font-bold text-accent hover:underline">
                {f.title}
              </a>
              <span className="flex items-center gap-2 text-sm text-muted">
                {formatSize(f.size_bytes)} · {nameOf(f.uploaded_by)} {isGm && <VisibilityBadge visible={f.visible_to_players} />}
              </span>
              <FileActions file={f} campaignId={campaign.id} canManage={canManage(f)} isGm={isGm} />
            </div>
          ))}
        </section>
      )}

      <section className="space-y-4">
        <p className="num">III</p>
        <h2 className="section-title">Characters</h2>
        {characters.length === 0 && <p className="text-sm text-muted">No characters yet.</p>}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {characters.map((c) => (
            <li key={c.id}>
              <Link href={`/campaigns/${campaign.id}/characters/${c.id}`} className="card block hover:border-accent">
                <div className="font-head text-xl font-bold">{c.name}</div>
                <div className="text-sm text-muted">
                  {[c.ancestry, c.class_name].filter(Boolean).join(" ")} · Level {c.level}
                </div>
                <div className="mt-1 text-sm text-muted">
                  HP {c.hp_current}/{c.hp_max}{c.hp_temp > 0 ? ` (+${c.hp_temp})` : ""} · AC {c.armor_class} · played by {nameOf(c.owner_id)}
                </div>
                {c.conditions?.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {c.conditions.map((x) => <span key={x} className="chip text-accent">{x}</span>)}
                  </div>
                )}
              </Link>
            </li>
          ))}
        </ul>
        <Link href={`/campaigns/${campaign.id}/characters/new`} className="btn inline-flex">
          Create a character
        </Link>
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
