import type { CampaignFile } from "@/lib/types";
import { deleteFile, setFileVisibility } from "./actions";
import { getT } from "@/i18n/server";

/** Show/hide and delete buttons for a file, for whoever may change it. */
export async function FileActions({ file, campaignId, canManage, isGm }: {
  file: CampaignFile;
  campaignId: string;
  canManage: boolean;
  isGm: boolean;
}) {
  const t = await getT();
  if (!canManage) return null;
  return (
    <div className="flex gap-2">
      {isGm && (
        <form action={setFileVisibility.bind(null, campaignId, file.id, !file.visible_to_players)}>
          <button className="btn-ghost px-3 py-1 text-sm">{file.visible_to_players ? t("Hide") : t("Show to players")}</button>
        </form>
      )}
      <form action={deleteFile.bind(null, campaignId, file.id, file.storage_path)}>
        <button className="btn-ghost btn-danger px-3 py-1 text-sm">{t("Delete")}</button>
      </form>
    </div>
  );
}
