"use client";

import { useActionState, useId } from "react";
import { useT } from "@/i18n/client";
import type { FormState } from "@/lib/form-state";
import { createTemplate } from "./template-actions";

/** GM side: start a new sheet template (a copy of the classic blocks, as a draft). */
export function NewTemplateForm({ campaignId }: { campaignId: string }) {
  const t = useT();
  const uid = useId();
  const [state, action, pending] = useActionState<FormState, FormData>(createTemplate.bind(null, campaignId), {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <div className="min-w-48 flex-1">
        <label className="label" htmlFor={`${uid}-name`}>{t("Name of the new sheet")}</label>
        <input id={`${uid}-name`} name="name" className="input" maxLength={80} required placeholder={"Europunk"} />
      </div>
      <button className="btn" disabled={pending}>{t("Create sheet")}</button>
      {state.error && <p className="w-full text-sm text-bad">{state.error}</p>}
    </form>
  );
}
