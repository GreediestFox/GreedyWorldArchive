"use client";

import { useActionState, useId } from "react";
import { useT } from "@/i18n/client";
import { savePlayerNotes, type FormState } from "./actions";

/** The player's own notes for the campaign. Only they can read them. */
export function PlayerNotesForm({ campaignId, body }: { campaignId: string; body: string }) {
  const t = useT();
  const uid = useId();
  const [state, action, pending] = useActionState<FormState, FormData>(savePlayerNotes.bind(null, campaignId), {});
  return (
    <form action={action} className="card space-y-3">
      <label className="label" htmlFor={`${uid}-b`}>{t("Only you can read these notes.")}</label>
      <textarea id={`${uid}-b`} className="input min-h-48" name="body" rows={8} defaultValue={body} maxLength={50000}
        placeholder={t("Names, clues, debts, who lied to us…")} />
      <div className="flex items-center gap-3">
        <button className="btn" disabled={pending}>{pending ? t("Saving…") : t("Save notes")}</button>
        {state.ok && !pending && <span className="text-sm text-[#5fd37a]">{t("Saved.")}</span>}
        {state.error && <span className="text-sm text-[#f26457]">{state.error}</span>}
      </div>
    </form>
  );
}
