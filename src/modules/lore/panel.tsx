import { VisibilityBadge } from "@/components/visibility-badge";
import { foldText, val } from "@/components/wiki-cells";
import { WikiTable } from "@/components/wiki-table";
import { listView } from "@/lib/list-view";
import type { CampaignFile, LoreEntry } from "@/lib/types";
import { FileActions } from "@/modules/library/file-actions";
import { formatSize } from "@/modules/library/files";
import { signedUrls } from "@/modules/library/signed-urls";
import type { CampaignContext } from "@/modules/types";
import { deleteLoreEntry, setLoreVisibility } from "./actions";
import { LoreForm } from "./lore-form";
import { getT } from "@/i18n/server";

/** Campaign home: lore entries written in the site, plus uploaded lore files. */
export async function LorePanel({ ctx, number }: { ctx: CampaignContext; number: string }) {
  const t = await getT();
  const { supabase, userId, campaign, isGm, seesAll } = ctx;
  const [loreRes, filesRes] = await Promise.all([
    supabase.from("lore_entries").select("*").eq("campaign_id", campaign.id).order("created_at", { ascending: false }).returns<LoreEntry[]>(),
    supabase.from("files").select("*").eq("campaign_id", campaign.id).eq("kind", "lore").order("created_at", { ascending: false }).returns<CampaignFile[]>(),
  ]);
  const lore = loreRes.data ?? [];
  const loreFiles = filesRes.data ?? [];
  const signed = await signedUrls(supabase, loreFiles.map((f) => f.storage_path));

  const table = (await listView()) === "table" && lore.length + loreFiles.length > 0;
  const shared = (v: boolean) => (seesAll ? val(v ? 0 : 1, <VisibilityBadge visible={v} />) : undefined);
  const actions = (entry: LoreEntry) => (
    <div className="flex flex-wrap gap-2">
      <form action={setLoreVisibility.bind(null, campaign.id, entry.id, !entry.visible_to_players)}>
        <button className="btn-ghost px-3 py-1 text-sm">{entry.visible_to_players ? t("Hide") : t("Show to players")}</button>
      </form>
      <form action={deleteLoreEntry.bind(null, campaign.id, entry.id)}>
        <button className="btn-ghost btn-danger px-3 py-1 text-sm">{t("Delete")}</button>
      </form>
    </div>
  );

  return (
    <section className="space-y-4">
      <p className="num">{number}</p>
      <h2 className="section-title">{t("Lore")}</h2>
      {lore.length === 0 && loreFiles.length === 0 && <p className="text-sm text-muted">{t("No lore yet.")}</p>}
      {table ? (
        <WikiTable
          label={t("Lore")}
          cols={[
            { key: "title", label: t("Title"), kind: "name" },
            { key: "text", label: t("Text"), kind: "text" },
            { key: "size", label: t("Size") },
            { key: "visible", label: t("Visibility") },
            { key: "actions", label: t("Actions"), fixed: true, wrap: true },
          ]}
          rows={[
            ...lore.map((e) => ({
              id: e.id,
              cells: {
                title: val(e.title, <b className="text-xl lg:text-[1em]">{e.title}</b>),
                text: val(e.body, (
                  foldText(e.body, t("Read all"))
                )),
                visible: shared(e.visible_to_players),
                actions: isGm ? val(1, actions(e)) : undefined,
              },
            })),
            ...loreFiles.map((f) => ({
              id: f.id,
              cells: {
                title: val(f.title, <a href={signed.get(f.storage_path)} target="_blank" rel="noreferrer" className="text-xl font-bold text-accent hover:underline lg:text-[1em]">{f.title}</a>),
                text: val(f.description || t("Lore document")),
                size: val(f.size_bytes, formatSize(f.size_bytes)),
                visible: shared(f.visible_to_players),
                actions: isGm || f.uploaded_by === userId ? val(1, <FileActions file={f} campaignId={campaign.id} canManage isGm={isGm} />) : undefined,
              },
            })),
          ]}
        />
      ) : <div className="space-y-3">
        {lore.map((entry) => (
          <details key={entry.id} className="card border-l-[3px] border-l-crimson">
            <summary className="flex cursor-pointer items-center justify-between gap-2">
              <span className="font-head text-xl font-bold">{entry.title}</span>
              {seesAll && <VisibilityBadge visible={entry.visible_to_players} />}
            </summary>
            <div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{entry.body}</div>
            {isGm && (
              <div className="mt-3">{actions(entry)}</div>
            )}
          </details>
        ))}
        {loreFiles.map((f) => (
          <div key={f.id} className="card flex flex-wrap items-center justify-between gap-2">
            <a href={signed.get(f.storage_path)} target="_blank" rel="noreferrer" className="font-head text-lg font-bold text-accent hover:underline">
              {f.title}
            </a>
            <span className="flex items-center gap-2 text-sm text-muted">
              {formatSize(f.size_bytes)} {seesAll && <VisibilityBadge visible={f.visible_to_players} />}
            </span>
            <FileActions file={f} campaignId={campaign.id} canManage={isGm || f.uploaded_by === userId} isGm={isGm} />
          </div>
        ))}
      </div>}
      {isGm && <LoreForm campaignId={campaign.id} />}
    </section>
  );
}
