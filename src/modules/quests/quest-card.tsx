import Link from "next/link";
import { VisibilityBadge } from "@/components/visibility-badge";
import { getT } from "@/i18n/server";
import type { Quest } from "@/lib/types";

const STATUS_STYLE: Record<Quest["status"], string> = {
  open: "text-accent",
  done: "border-[#5fd37a66] text-[#5fd37a]",
  failed: "text-muted line-through",
};

/** One quest in the log: title, status, who gave it, and the text folded away. */
export async function QuestCard({
  quest,
  campaignId,
  npcName,
  seesAll,
}: {
  quest: Quest;
  campaignId: string;
  npcName?: string;
  seesAll: boolean;
}) {
  const t = await getT();
  const label = quest.status === "open" ? t("Open") : quest.status === "done" ? t("Done") : t("Failed");
  return (
    <details className="card border-l-[3px] border-l-crimson" id={`quest-${quest.id}`}>
      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
        <span className="font-head text-xl font-bold">{quest.title}</span>
        <span className="flex items-center gap-2">
          <span className={`chip ${STATUS_STYLE[quest.status]}`}>{label}</span>
          {seesAll && <VisibilityBadge visible={quest.visible_to_players} />}
        </span>
      </summary>
      {quest.npc_id && npcName && (
        <p className="mt-2 text-sm text-muted">
          {t("Given by")}{" "}
          <Link href={`/campaigns/${campaignId}/bestiary/${quest.npc_id}`} className="text-accent underline">{npcName}</Link>
        </p>
      )}
      {quest.description ? (
        <div className="mt-2 whitespace-pre-wrap text-[1rem] leading-relaxed">{quest.description}</div>
      ) : (
        <p className="mt-2 text-sm italic text-muted">{t("No details yet.")}</p>
      )}
    </details>
  );
}
