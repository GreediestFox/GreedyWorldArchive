"use client";

import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { createCampaign, joinCampaign, type FormState } from "./actions";

export function CreateCampaignForm() {
  const t = useT();
  const [state, action, pending] = useActionState<FormState, FormData>(createCampaign, {});
  return (
    <form action={action} className="card space-y-3">
      <h2 className="text-2xl font-bold">{t("Start a campaign (you are the GM)")}</h2>
      <input className="input" name="name" placeholder={t("Campaign name")} required maxLength={100} />
      <textarea className="input" name="description" placeholder={t("Short description (optional)")} rows={2} />
      {state.error && <p className="text-sm text-[#f26457]">{state.error}</p>}
      <button className="btn" disabled={pending}>{t("Create campaign")}</button>
    </form>
  );
}

export function JoinCampaignForm() {
  const t = useT();
  const [state, action, pending] = useActionState<FormState, FormData>(joinCampaign, {});
  return (
    <form action={action} className="card space-y-3">
      <h2 className="text-2xl font-bold">{t("Join a friend's campaign")}</h2>
      <input className="input font-mono" name="code" placeholder={t("Invite code from your GM")} required />
      {state.error && <p className="text-sm text-[#f26457]">{state.error}</p>}
      <button className="btn" disabled={pending}>{t("Join")}</button>
    </form>
  );
}
