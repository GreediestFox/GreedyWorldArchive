"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import type { SessionNote } from "@/lib/types";
import { createNote, updateNote, type FormState } from "./actions";
import { useT } from "@/i18n/client";

/** New note, or edit an existing one. */
export function NoteForm({ campaignId, note }: { campaignId: string; note?: SessionNote }) {
  const t = useT();
  const uid = useId();
  const [state, action, pending] = useActionState<FormState, FormData>(
    note ? updateNote.bind(null, campaignId, note.id) : createNote.bind(null, campaignId),
    {},
  );
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && !note) ref.current?.reset();
  }, [state, note]);

  return (
    <form ref={ref} action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <div>
          <label className="label" htmlFor={`${uid}-t`}>{t("Title")}</label>
          <input id={`${uid}-t`} className="input" name="title" required maxLength={200}
            defaultValue={note?.title} placeholder={t("Session 12: the bridge at Northreach")} />
        </div>
        <div>
          <label className="label" htmlFor={`${uid}-d`}>{t("Session date")}</label>
          <input id={`${uid}-d`} className="input" type="date" name="session_date" defaultValue={note?.session_date ?? ""} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor={`${uid}-b`}>{t("Notes")}</label>
        <textarea id={`${uid}-b`} className="input" name="body" rows={note ? 10 : 8} defaultValue={note?.body}
          placeholder={t("What happened, what the players are planning, hooks for next time…")} />
      </div>
      {state.error && <p className="text-sm text-[#f26457]">{state.error}</p>}
      {state.ok && note && <p className="text-sm text-[#5fd37a]">{t("Saved.")}</p>}
      <button className="btn" disabled={pending}>{note ? t("Save changes") : t("Save note")}</button>
    </form>
  );
}
