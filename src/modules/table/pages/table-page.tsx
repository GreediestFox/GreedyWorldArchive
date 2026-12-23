import type { Metadata } from "next";
import { Suspense } from "react";
import { previewOf } from "@/modules/library/files";
import {
  cleanGrid,
  colorFor,
  type ChatMessage,
  type LiveChoice,
  type LiveContent,
  type LiveSession,
  type PartyMember,
  type Token,
} from "@/modules/table/live";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import { kindLabel, type CampaignFile, type Character, type LoreEntry } from "@/lib/types";
import { loadCampaign } from "@/lib/campaign";
import { signedLinks } from "@/lib/signed-links";
import { LiveTable } from "../live-table";
import { getT } from "@/i18n/server";

export const metadata: Metadata = { title: "The table · Greedy World Archive" };

const TEXT_PREVIEW_BYTES = 300 * 1024;
const CHAT_HISTORY = 100;

function groupOf(f: CampaignFile): LiveChoice["group"] | null {
  const preview = previewOf(f.mime_type);
  if (f.kind === "region_map" && preview === "image") return "Maps";
  if (f.kind === "battlemap" && preview === "image") return "Battlemaps";
  if (f.kind === "lore" || preview === "text") return "Lore";
  if (preview === "image" || preview === "pdf") return "Handouts";
  return null;
}

async function Table({ params }: PageProps<"/campaigns/[id]/session">) {
  const t = await getT();
  const { id } = await params;
  const { supabase, userId, campaign, isGm, isObserver, members } = await loadCampaign(id, `/campaigns/${id}/session`);

  const [sessionRes, contentRes, charactersRes, chatRes, filesRes, loreRes] = await Promise.all([
    supabase.from("live_sessions").select("*").eq("campaign_id", id).maybeSingle<LiveSession>(),
    supabase.rpc("live_content", { cid: id }),
    supabase.from("characters").select("*").eq("campaign_id", id).order("name").returns<Character[]>(),
    supabase
      .from("chat_messages")
      .select("*")
      .eq("campaign_id", id)
      .order("created_at", { ascending: false })
      .limit(CHAT_HISTORY)
      .returns<ChatMessage[]>(),
    isGm
      ? supabase.from("files").select("*").eq("campaign_id", id).order("title").returns<CampaignFile[]>()
      : Promise.resolve({ data: [] as CampaignFile[] }),
    isGm
      ? supabase.from("lore_entries").select("*").eq("campaign_id", id).order("title").returns<LoreEntry[]>()
      : Promise.resolve({ data: [] as LoreEntry[] }),
  ]);

  const session = sessionRes.data ? { ...sessionRes.data, grid: cleanGrid(sessionRes.data.grid) } : null;
  const content = (contentRes.data as LiveContent | null) ?? null;

  // What is on the table now, ready to show without a second round trip.
  let url: string | null = null;
  let text: string | null = null;
  let tokens: Token[] = [];
  if (content?.type === "file") {
    if (previewOf(content.mime_type) === "text") {
      const { data: blob } = await supabase.storage.from(STORAGE_BUCKET).download(content.storage_path);
      if (blob) text = await blob.slice(0, TEXT_PREVIEW_BYTES).text();
    } else {
      const [links, { data: rows }] = await Promise.all([
        signedLinks(supabase, [content.storage_path]),
        supabase.from("tokens").select("*").eq("file_id", content.id).returns<Token[]>(),
      ]);
      url = links.get(content.storage_path) ?? null;
      tokens = rows ?? [];
    }
  }

  const choices: LiveChoice[] = [];
  for (const f of filesRes.data ?? []) {
    const group = groupOf(f);
    if (!group) continue;
    choices.push({
      type: "file",
      id: f.id,
      title: f.title,
      group,
      detail: [t(kindLabel(f.kind)), ...(f.tags ?? [])].join(" · "),
      shared: f.visible_to_players,
      tags: f.tags ?? [],
    });
  }
  for (const l of loreRes.data ?? []) {
    choices.push({ type: "lore", id: l.id, title: l.title, group: "Lore", detail: t("Lore entry"), shared: l.visible_to_players, tags: [] });
  }

  // Observers watch; they are not part of the party.
  const party: PartyMember[] = members
    .filter((m) => m.role !== "observer")
    .map((m) => ({
      id: m.user_id,
      name: m.profiles?.display_name || t("Unknown"),
      role: m.role,
      color: colorFor(m.user_id),
    }))
    .sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === "gm" ? -1 : 1));
  const me: PartyMember = party.find((p) => p.id === userId) ?? {
    id: userId,
    name: t("You"),
    role: isObserver ? "observer" : "player",
    color: colorFor(userId),
  };

  return (
    <LiveTable
      campaignId={id}
      campaignName={campaign.name}
      isGm={isGm}
      readOnly={isObserver}
      me={me}
      party={party}
      initialSession={session}
      initialShown={{ content, url, text }}
      initialTokens={tokens}
      initialCharacters={charactersRes.data ?? []}
      initialMessages={(chatRes.data ?? []).reverse()}
      choices={choices}
    />
  );
}

export default async function SessionPage(props: PageProps<"/campaigns/[id]/session">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Setting the table…")}</p>}>
      <Table {...props} />
    </Suspense>
  );
}
