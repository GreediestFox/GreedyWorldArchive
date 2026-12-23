import Link from "next/link";
import { foldText, val } from "@/components/wiki-cells";
import { WikiTable } from "@/components/wiki-table";
import { VisibilityBadge } from "@/components/visibility-badge";
import { getT } from "@/i18n/server";
import type { Quest } from "@/lib/types";

const RANK = { open: 0, done: 1, failed: 2 };

/** The quest log as a table. Links to #quest-<id> land on the row. */
export async function QuestTable({ quests, campaignId, npcName, seesAll, label, actions, edit }: {
  quests: Quest[];
  campaignId: string;
  npcName: (id: string) => string | undefined;
  seesAll: boolean;
  label: string;
  /** GM side: the buttons of a quest, and its form below the text. */
  actions?: (q: Quest) => React.ReactNode;
  edit?: (q: Quest) => React.ReactNode;
}) {
  const t = await getT();
  const status = { open: t("Open"), done: t("Done"), failed: t("Failed") };
  return (
    <WikiTable
      label={label}
      cols={[
        { key: "title", label: t("Title"), kind: "name" },
        { key: "status", label: t("Status") },
        { key: "npc", label: t("Given by"), wrap: true },
        { key: "desc", label: t("Description"), kind: "text" },
        { key: "visible", label: t("Visibility") },
        { key: "actions", label: t("Actions"), fixed: true, wrap: true },
      ]}
      rows={quests.map((q) => {
        const npc = q.npc_id ? npcName(q.npc_id) : undefined;
        return {
          id: q.id,
          anchor: `quest-${q.id}`,
          cells: {
            title: val(q.title, <span className="text-xl font-bold lg:text-[1em]">{q.title}</span>),
            status: val(RANK[q.status], <span className={q.status === "open" ? "text-accent" : q.status === "done" ? "text-good" : "text-muted"}>{status[q.status]}</span>),
            npc: val(npc, npc && <Link href={`/campaigns/${campaignId}/bestiary/${q.npc_id}`} className="text-accent hover:underline">{npc}</Link>),
            desc: {
              v: q.description || (edit ? "" : null),
              show: <div className="space-y-2">{q.description && foldText(q.description, t("Read all"))}{edit?.(q)}</div>,
            },
            visible: seesAll ? val(q.visible_to_players ? 0 : 1, <VisibilityBadge visible={q.visible_to_players} />) : undefined,
            actions: actions ? val(1, <div className="flex flex-wrap gap-2 lg:min-w-40">{actions(q)}</div>) : undefined,
          },
        };
      })}
    />
  );
}
