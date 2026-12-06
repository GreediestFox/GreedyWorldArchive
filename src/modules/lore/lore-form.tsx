"use client";

import { useActionState, useEffect, useRef } from "react";
import { createLoreEntry, type FormState } from "./actions";
import { useT } from "@/i18n/client";

export function LoreForm({ campaignId }: { campaignId: string }) {
  const t = useT();
  const [state, action, pending] = useActionState<FormState, FormData>(
    createLoreEntry.bind(null, campaignId),
    {},
  );
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);

  return (
    <form ref={ref} action={action} className="card space-y-3">
      <h3 className="text-2xl font-bold">{t("New lore entry")}</h3>
      <input className="input" name="title" placeholder={t("Title")} required maxLength={200} />
      <textarea className="input" name="body" placeholder={t("Write the lore…")} rows={6} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="visible_to_players" /> {t("Show to players now")}
      </label>
      {state.error && <p className="text-sm text-[#f26457]">{state.error}</p>}
      <button className="btn" disabled={pending}>{t("Save entry")}</button>
    </form>
  );
}
