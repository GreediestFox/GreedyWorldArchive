"use client";

import { useActionState } from "react";
import { useT } from "@/i18n/client";
import type { FormState } from "@/lib/form-state";
import { addPlaceholders } from "./actions";

/** GM: fill the rules database with D&D 5e placeholders to start from. */
export function PlaceholdersForm({ campaignId }: { campaignId: string }) {
  const t = useT();
  const [state, action, pending] = useActionState<FormState & { added?: number }, FormData>(addPlaceholders.bind(null, campaignId), {});
  return (
    <form action={action} className="space-y-2 border-t border-line/10 pt-3" data-testid="placeholders">
      <p className="text-[0.85rem] text-muted">{t("Six attributes, the 18 skills, a few perks with requirements and the abilities they unlock, from D&D 5e. Ones you already have are skipped.")}</p>
      <button className="btn-ghost w-full" disabled={pending}>{pending ? t("Adding…") : t("Add 5e placeholders")}</button>
      {state.error && <p className="text-sm text-bad">{state.error}</p>}
      {state.ok && <p className="text-sm text-good">{state.added ? t("{n} entries added.", { n: state.added }) : t("You have them all already.")}</p>}
    </form>
  );
}
