"use client";

import { useActionState } from "react";
import { useT } from "@/i18n/client";
import type { FormState } from "@/lib/form-state";
import { addDcsDefaults } from "./actions";

/** GM: fill the rules database with the EP01 damage types, materials, armour, weapons and perks. */
export function DcsDefaultsForm({ campaignId }: { campaignId: string }) {
  const t = useT();
  const [state, action, pending] = useActionState<FormState & { added?: number }, FormData>(addDcsDefaults.bind(null, campaignId), {});
  return (
    <form action={action} className="space-y-2" data-testid="dcs-defaults">
      <p className="text-[0.85rem] text-muted">{t("The eight damage types, the material table, five armour types, thirteen weapons, five guns with seven kinds of ammunition and six armour perks from the EP01 documents, tagged EP01. Ones you already have are skipped.")}</p>
      <button className="btn-ghost w-full" disabled={pending}>{pending ? t("Adding…") : t("Add EP01 defaults")}</button>
      {state.error && <p className="text-sm text-bad">{state.error}</p>}
      {state.ok && <p className="text-sm text-good">{state.added ? t("{n} entries added.", { n: state.added }) : t("You have them all already.")}</p>}
    </form>
  );
}
