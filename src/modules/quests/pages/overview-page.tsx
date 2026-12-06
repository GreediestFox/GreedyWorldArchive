import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { VisibilityBadge } from "@/components/visibility-badge";
import { getT } from "@/i18n/server";
import { loadCampaign } from "@/lib/campaign";
import type { Character, Quest } from "@/lib/types";
import { CharacterCard } from "@/modules/characters/pages/list-page";
import { PlayerNotesForm } from "../player-notes-form";
import { QuestCard } from "../quest-card";

export const metadata: Metadata = { title: "Campaign · Greedy World Archive" };

type NpcRow = { id: string; name: string; role: "enemy" | "npc"; creature_type: string; visible_to_players: boolean };

/**
 * The campaign at a glance for a player: the quest log, the rest of the party,
 * the NPCs met so far with their open quests, and the player's own notes.
 */
async function Overview({ params }: PageProps<"/campaigns/[id]/overview">) {
  const t = await getT();
  const { id } = await params;
  const { supabase, userId, campaign, seesAll, isGm, nameOf } = await loadCampaign(id, `/campaigns/${id}/overview`);

  const [questsRes, charsRes, npcRes, notesRes] = await Promise.all([
    supabase.from("quests").select("*").eq("campaign_id", id).order("created_at", { ascending: false }).returns<Quest[]>(),
    supabase.from("characters").select("*").eq("campaign_id", id).neq("owner_id", userId).order("name").returns<Character[]>(),
    supabase
      .from("creatures")
      .select("id, name, role, creature_type, visible_to_players")
      .eq("campaign_id", id)
      .order("name")
      .returns<NpcRow[]>(),
    supabase.from("player_notes").select("body").eq("campaign_id", id).eq("user_id", userId).maybeSingle<{ body: string }>(),
  ]);
  const quests = questsRes.data ?? [];
  const creatures = npcRes.data ?? [];
  const creatureName = new Map(creatures.map((c) => [c.id, c.name]));
  // Everyone sees the NPCs they have met; the GM also sees the ones not met yet (badged).
  const npcs = creatures.filter((c) => c.role === "npc");
  const open = quests.filter((q) => q.status === "open");
  const finished = quests.filter((q) => q.status !== "open");
  const others = charsRes.data ?? [];

  return (
    <div className="space-y-10">
      <PageHeader back={`/campaigns/${id}`} backLabel={campaign.name} eyebrow={t("The story so far")} title={t("Campaign")}>
        <nav className="flex flex-wrap gap-2 pt-1 text-sm" aria-label={t("On this page")}>
          <a href="#quests" className="chip hover:border-crimson">{t("Quest log")}</a>
          <a href="#party" className="chip hover:border-crimson">{t("Party")}</a>
          <a href="#npcs" className="chip hover:border-crimson">{t("NPCs")}</a>
          <a href="#my-notes" className="chip hover:border-crimson">{t("My notes")}</a>
        </nav>
      </PageHeader>

      <section id="quests" className="scroll-mt-20 space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="section-title">{t("Quest log")}</h2>
          {isGm && <Link href={`/gm/${id}#quests`} className="btn-ghost">{t("Manage quests")}</Link>}
        </div>
        <h3 className="eyebrow pt-1 text-sm">{t("Open quests")} · {open.length}</h3>
        {open.length === 0 && <p className="text-muted">{t("No open quests.")}</p>}
        <div className="space-y-3">
          {open.map((q) => (
            <QuestCard key={q.id} quest={q} campaignId={id} npcName={q.npc_id ? creatureName.get(q.npc_id) : undefined} seesAll={seesAll} />
          ))}
        </div>
        {finished.length > 0 && (
          <details className="pt-2">
            <summary className="eyebrow cursor-pointer text-sm">{t("Finished quests")} · {finished.length}</summary>
            <div className="mt-3 space-y-3">
              {finished.map((q) => (
                <QuestCard key={q.id} quest={q} campaignId={id} npcName={q.npc_id ? creatureName.get(q.npc_id) : undefined} seesAll={seesAll} />
              ))}
            </div>
          </details>
        )}
      </section>

      <section id="party" className="scroll-mt-20 space-y-3">
        <h2 className="section-title">{t("Party")}</h2>
        {others.length === 0 && <p className="text-muted">{t("No other characters yet.")}</p>}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {others.map((c) => (
            <li key={c.id}><CharacterCard c={c} href={`/campaigns/${id}/characters/${c.id}`} playedBy={nameOf(c.owner_id)} /></li>
          ))}
        </ul>
      </section>

      <section id="npcs" className="scroll-mt-20 space-y-3">
        <h2 className="section-title">{t("NPCs")}</h2>
        {npcs.length === 0 && <p className="text-muted">{t("You have not met anyone yet.")}</p>}
        <ul className="grid gap-3 sm:grid-cols-2">
          {npcs.map((n) => {
            const theirs = open.filter((q) => q.npc_id === n.id);
            return (
              <li key={n.id} className="card space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link href={`/campaigns/${id}/bestiary/${n.id}`} className="font-head text-xl font-bold hover:text-accent">{n.name}</Link>
                  {seesAll && <VisibilityBadge visible={n.visible_to_players} />}
                </div>
                {n.creature_type && <p className="text-sm text-muted">{n.creature_type}</p>}
                {theirs.length > 0 ? (
                  <ul className="space-y-1 text-[1rem]">
                    {theirs.map((q) => (
                      <li key={q.id}>
                        <a href={`#quest-${q.id}`} className="text-accent hover:underline">◆ {q.title}</a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm italic text-muted">{t("No open quests.")}</p>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section id="my-notes" className="scroll-mt-20 space-y-3">
        <h2 className="section-title">{t("My notes")}</h2>
        <PlayerNotesForm campaignId={id} body={notesRes.data?.body ?? ""} />
      </section>
    </div>
  );
}

export default async function OverviewPage(props: PageProps<"/campaigns/[id]/overview">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading campaign…")}</p>}>
      <Overview {...props} />
    </Suspense>
  );
}
