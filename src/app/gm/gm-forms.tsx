"use client";

import { useActionState, useId } from "react";
import type { FormState } from "@/lib/form-state";
import { ROLE_LABELS, type Role } from "@/lib/types";
import { useT } from "@/i18n/client";
import { removeMember, setMemberRole, updateCampaign } from "./actions";

/** One member on the GM side: their role, and remove them. */
export function MemberControls({ campaignId, userId, role, isMe }: { campaignId: string; userId: string; role: Role; isMe: boolean }) {
  const t = useT();
  const uid = useId();
  const [roleState, roleAction, rolePending] = useActionState<FormState, FormData>(setMemberRole.bind(null, campaignId, userId), {});
  const [removeState, removeAction, removePending] = useActionState<FormState>(removeMember.bind(null, campaignId, userId), {});
  const error = roleState.error ?? removeState.error;

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <form action={roleAction} className="flex items-center gap-2">
          <label htmlFor={`${uid}-r`} className="sr-only">{t("Role")}</label>
          <select id={`${uid}-r`} name="role" defaultValue={role} className="input w-auto py-1 text-sm">
            {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
              <option key={r} value={r}>{t(ROLE_LABELS[r])}</option>
            ))}
          </select>
          <button className="btn-ghost px-3 py-1 text-sm" disabled={rolePending}>{t("Set role")}</button>
        </form>
        <form action={removeAction}>
          <button className="btn-ghost btn-danger px-3 py-1 text-sm" disabled={removePending}>
            {isMe ? t("Leave") : t("Remove")}
          </button>
        </form>
      </div>
      {error && <p className="text-sm text-[#f26457]">{error}</p>}
    </div>
  );
}

export function CampaignDetailsForm({ campaignId, name, description }: { campaignId: string; name: string; description: string }) {
  const t = useT();
  const uid = useId();
  const [state, action, pending] = useActionState<FormState, FormData>(updateCampaign.bind(null, campaignId), {});
  return (
    <form action={action} className="card space-y-3">
      <div>
        <label className="label" htmlFor={`${uid}-n`}>{t("Name")}</label>
        <input id={`${uid}-n`} className="input" name="name" defaultValue={name} required maxLength={100} />
      </div>
      <div>
        <label className="label" htmlFor={`${uid}-d`}>{t("Description")}</label>
        <textarea id={`${uid}-d`} className="input" name="description" defaultValue={description} rows={2} />
      </div>
      {state.error && <p className="text-sm text-[#f26457]">{state.error}</p>}
      {state.ok && <p className="text-sm text-[#5fd37a]">{t("Saved.")}</p>}
      <button className="btn" disabled={pending}>{t("Save")}</button>
    </form>
  );
}
