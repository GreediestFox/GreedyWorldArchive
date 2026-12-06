"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { useT } from "@/i18n/client";
import { QUEST_STATUSES, type Quest } from "@/lib/types";
import { createQuest, updateQuest, type FormState } from "./actions";

export type NpcChoice = { id: string; name: string; role: "enemy" | "npc" };

/** New quest, or edit one. GM only (the database refuses everyone else). */
export function QuestForm({ campaignId, quest, npcs }: { campaignId: string; quest?: Quest; npcs: NpcChoice[] }) {
  const t = useT();
  const uid = useId();
  const [state, action, pending] = useActionState<FormState, FormData>(
    quest ? updateQuest.bind(null, campaignId, quest.id) : createQuest.bind(null, campaignId),
    {},
  );
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && !quest) ref.current?.reset();
  }, [state, quest]);
  const people = npcs.filter((n) => n.role === "npc");
  const others = npcs.filter((n) => n.role !== "npc");

  return (
    <form ref={ref} action={action} className="space-y-3">
      <div>
        <label className="label" htmlFor={`${uid}-t`}>{t("Title")}</label>
        <input id={`${uid}-t`} className="input" name="title" required maxLength={200} defaultValue={quest?.title}
          placeholder={t("Find the miller's lost daughter")} />
      </div>
      <div>
        <label className="label" htmlFor={`${uid}-d`}>{t("What the players know")}</label>
        <textarea id={`${uid}-d`} className="input" name="description" rows={4} defaultValue={quest?.description} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${uid}-n`}>{t("Given by")}</label>
          <select id={`${uid}-n`} className="input" name="npc_id" defaultValue={quest?.npc_id ?? ""}>
            <option value="">{t("Nobody in the bestiary")}</option>
            {people.length > 0 && (
              <optgroup label={t("NPCs")}>
                {people.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
              </optgroup>
            )}
            {others.length > 0 && (
              <optgroup label={t("Other creatures")}>
                {others.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
              </optgroup>
            )}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`${uid}-s`}>{t("Status")}</label>
          <select id={`${uid}-s`} className="input" name="status" defaultValue={quest?.status ?? "open"}>
            {QUEST_STATUSES.map((s) => <option key={s.value} value={s.value}>{t(s.label)}</option>)}
          </select>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="visible_to_players" defaultChecked={quest?.visible_to_players} /> {t("Show to players")}
      </label>
      {state.error && <p className="text-sm text-[#f26457]">{state.error}</p>}
      {state.ok && quest && <p className="text-sm text-[#5fd37a]">{t("Saved.")}</p>}
      <button className="btn" disabled={pending}>{quest ? t("Save changes") : t("Add quest")}</button>
    </form>
  );
}
