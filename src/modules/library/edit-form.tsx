"use client";

import { useActionState } from "react";
import { FILE_KINDS, type CampaignFile } from "@/lib/types";
import type { FormState } from "@/lib/form-state";
import { updateFileDetails } from "./actions";
import { useT } from "@/i18n/client";

export function EditFileForm({ file, isGm }: { file: CampaignFile; isGm: boolean }) {
  const t = useT();
  const [state, action, pending] = useActionState<FormState, FormData>(
    updateFileDetails.bind(null, file.campaign_id, file.id),
    {},
  );

  return (
    <form action={action} className="space-y-3">
      <fieldset disabled={pending} className="space-y-3">
        <div>
          <label className="label" htmlFor="title">{t("Title")}</label>
          <input className="input" id="title" name="title" defaultValue={file.title} required maxLength={200} />
        </div>
        <div>
          <label className="label" htmlFor="kind">{t("Type")}</label>
          <select className="input" id="kind" name="kind" defaultValue={file.kind}>
            {FILE_KINDS.map((k) => (
              <option key={k.value} value={k.value}>{t(k.label)}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="tags">{t("Tags, separated by commas")}</label>
          <input className="input" id="tags" name="tags" defaultValue={file.tags.join(", ")} maxLength={600} />
        </div>
        <div>
          <label className="label" htmlFor="description">{t("Note")}</label>
          <textarea className="input" id="description" name="description" rows={3} defaultValue={file.description} maxLength={2000} />
        </div>
        {isGm && (
          <label className="flex items-center gap-2 text-sm">
            <input type="hidden" name="has_visibility" value="1" />
            <input type="checkbox" name="visible_to_players" defaultChecked={file.visible_to_players} /> {t("Shown to players")}
          </label>
        )}
      </fieldset>
      <div className="flex items-center gap-3">
        <button className="btn" disabled={pending}>{pending ? t("Saving…") : t("Save")}</button>
        {state.ok && !pending && <span className="text-sm text-[#5fd37a]">{t("Saved.")}</span>}
        {state.error && <span className="text-sm text-[#f26457]">{state.error}</span>}
      </div>
    </form>
  );
}
