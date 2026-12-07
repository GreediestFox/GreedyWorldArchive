"use client";

import { useActionState, useId } from "react";
import { useT } from "@/i18n/client";
import type { FormState } from "@/lib/form-state";
import { createEntry } from "./actions";
import { RULE_KINDS, type RuleKind } from "./types";

/** GM: start a new rules entry, then edit it on the GM side. */
export function NewEntryForm({ campaignId, kind = "skill" }: { campaignId: string; kind?: RuleKind }) {
  const t = useT();
  const uid = useId();
  const [state, action, pending] = useActionState<FormState, FormData>(createEntry.bind(null, campaignId), {});
  return (
    <form action={action} className="space-y-2">
      <div>
        <label className="label" htmlFor={`${uid}-kind`}>{t("Kind")}</label>
        <select id={`${uid}-kind`} name="kind" className="input py-1.5" defaultValue={kind}>
          {RULE_KINDS.map((k) => <option key={k.kind} value={k.kind}>{t(k.title)}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`${uid}-name`}>{t("Name")}</label>
        <input id={`${uid}-name`} name="name" className="input py-1.5" maxLength={80} required placeholder={"Revolver"} />
      </div>
      <button className="btn w-full" disabled={pending}>{t("Create")}</button>
      {state.error && <p className="text-sm text-bad">{state.error}</p>}
    </form>
  );
}
