import { VisibilityBadge } from "@/components/visibility-badge";
import { getT } from "@/i18n/server";
import { listView } from "@/lib/list-view";
import type { Quest } from "@/lib/types";
import type { CampaignContext } from "@/modules/types";
import { deleteQuest, setQuestStatus, setQuestVisibility } from "./actions";
import { QuestTable } from "./quest-table";
import { QuestForm, type NpcChoice } from "./quest-form";

/** GM side: write quests, link them to NPCs, share them and close them. */
export async function QuestsPanel({ ctx, number }: { ctx: CampaignContext; number: string }) {
  const t = await getT();
  const { supabase, campaign } = ctx;
  const [questsRes, npcRes] = await Promise.all([
    supabase.from("quests").select("*").eq("campaign_id", campaign.id).order("created_at", { ascending: false }).returns<Quest[]>(),
    supabase.from("creatures").select("id, name, role").eq("campaign_id", campaign.id).order("name").returns<NpcChoice[]>(),
  ]);
  // Open quests first, then done, then failed.
  const rank = { open: 0, done: 1, failed: 2 };
  const quests = [...(questsRes.data ?? [])].sort((a, b) => rank[a.status] - rank[b.status]);
  const npcs = npcRes.data ?? [];
  const nameOf = new Map(npcs.map((n) => [n.id, n.name]));
  const statusLabel = { open: t("Open"), done: t("Done"), failed: t("Failed") };

  const actions = (q: Quest) => (
    <>
      {q.status !== "done" && (
        <form action={setQuestStatus.bind(null, campaign.id, q.id, "done")}>
          <button className="btn-ghost px-3 py-1 text-sm">{t("Mark done")}</button>
        </form>
      )}
      {q.status !== "open" && (
        <form action={setQuestStatus.bind(null, campaign.id, q.id, "open")}>
          <button className="btn-ghost px-3 py-1 text-sm">{t("Reopen")}</button>
        </form>
      )}
      <form action={setQuestVisibility.bind(null, campaign.id, q.id, !q.visible_to_players)}>
        <button className="btn-ghost px-3 py-1 text-sm">{q.visible_to_players ? t("Hide") : t("Show to players")}</button>
      </form>
      <form action={deleteQuest.bind(null, campaign.id, q.id)}>
        <button className="btn-ghost btn-danger px-3 py-1 text-sm">{t("Delete")}</button>
      </form>
    </>
  );
  const edit = (q: Quest) => (
    <details>
      <summary className="cursor-pointer text-sm text-muted hover:text-accent">{t("Edit")}</summary>
      <div className="mt-3">
        <QuestForm campaignId={campaign.id} quest={q} npcs={npcs} />
      </div>
    </details>
  );

  return (
    <section id="quests" className="scroll-mt-20 space-y-4">
      <p className="num">{number}</p>
      <h2 className="section-title">{t("Quests")}</h2>
      <p className="text-sm text-muted">
        {t("Players see a quest in their quest log once you share it. Link a quest to an NPC from the bestiary; players see the NPC once you share their bestiary entry.")}
      </p>
      {quests.length === 0 && <p className="text-sm text-muted">{t("No quests yet.")}</p>}
      {quests.length > 0 && (await listView()) === "table" ? (
        <QuestTable quests={quests} campaignId={campaign.id} npcName={(n) => nameOf.get(n)} seesAll label={t("Quests")} actions={actions} edit={edit} />
      ) : (
      <ul className="space-y-3">
        {quests.map((q) => (
          <li key={q.id} className="card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-head text-xl font-bold">{q.title}</span>
              <span className="flex flex-wrap items-center gap-2">
                <span className="chip text-accent">{statusLabel[q.status]}</span>
                <VisibilityBadge visible={q.visible_to_players} />
              </span>
            </div>
            {q.npc_id && <p className="text-sm text-muted">{t("Given by")} {nameOf.get(q.npc_id)}</p>}
            <div className="flex flex-wrap gap-2">{actions(q)}</div>
            {edit(q)}
          </li>
        ))}
      </ul>
      )}
      <details className="card" open={quests.length === 0}>
        <summary className="cursor-pointer font-head text-2xl font-bold">{t("+ New quest")}</summary>
        <div className="mt-4">
          <QuestForm campaignId={campaign.id} npcs={npcs} />
        </div>
      </details>
    </section>
  );
}
