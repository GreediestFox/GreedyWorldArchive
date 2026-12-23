import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListSwitch } from "@/components/list-switch";
import { PageHeader } from "@/components/page-header";
import { nameCell, photoCell, textCell, val } from "@/components/wiki-cells";
import { WikiTable } from "@/components/wiki-table";
import { getLang, getT } from "@/i18n/server";
import { loadCampaign } from "@/lib/campaign";
import { listView } from "@/lib/list-view";
import type { NotebookPage } from "@/lib/types";
import { createNotebookPage } from "../actions";

export const metadata: Metadata = { title: "Notebook · Greedy World Archive" };

/** The player's own notebook for this campaign: a page per idea, drawing and text. */
async function Notebook({ params, searchParams }: PageProps<"/campaigns/[id]/notebook">) {
  const t = await getT();
  const lang = await getLang();
  const { id } = await params;
  const sp = await searchParams;
  const { supabase, userId, campaign } = await loadCampaign(id, `/campaigns/${id}/notebook`);
  // Row Level Security returns only the user's own pages; the filter makes it plain.
  const { data } = await supabase
    .from("notebook_pages")
    .select("*")
    .eq("campaign_id", id)
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(100)
    .returns<NotebookPage[]>();
  const pages = data ?? [];
  const view = await listView();
  const when = new Intl.DateTimeFormat(lang === "de" ? "de-DE" : "en-GB", { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="space-y-6">
      <PageHeader back={`/campaigns/${id}`} backLabel={campaign.name} eyebrow={t("Only you can see this")} title={t("Notebook")}>
        <form action={createNotebookPage.bind(null, id)} className="pt-2">
          <button className="btn">{t("+ New page")}</button>
        </form>
      </PageHeader>
      {typeof sp.error === "string" && <p className="text-sm text-bad">{sp.error}</p>}
      {pages.length > 0 && <ListSwitch view={view} />}
      {pages.length === 0 ? (
        <p className="text-muted">{t("Your notebook is empty. Start a page to sketch a map or jot down what happened.")}</p>
      ) : view === "table" ? (
        <WikiTable
          label={t("Notebook")}
          cols={[
            { key: "title", label: t("Title"), kind: "name" },
            { key: "image", label: t("Picture"), kind: "widePic" },
            { key: "text", label: t("Text"), kind: "text" },
            { key: "changed", label: t("Last changed") },
          ]}
          rows={pages.map((p) => {
            const href = `/campaigns/${id}/notebook/${p.id}`;
            return {
              id: p.id,
              cells: {
                title: nameCell(p.title || t("Untitled page"), href),
                // Drawings are made on dark paper.
                image: { ...photoCell(href, p.drawing), show: <span className="block bg-[#120809]">{photoCell(href, p.drawing).show}</span> },
                text: textCell(p.body),
                changed: val(p.updated_at, when.format(new Date(p.updated_at))),
              },
            };
          })}
        />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {pages.map((p) => (
            <li key={p.id}>
              <Link href={`/campaigns/${id}/notebook/${p.id}`} className="card card-hover block p-0">
                <div className="aspect-[3/4] border-b border-line/10 bg-[#120809] [background-image:radial-gradient(#ffffff14_1px,transparent_1px)] [background-size:12px_12px]">
                  {p.drawing ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a data: URL
                    <img src={p.drawing} alt="" className="h-full w-full object-contain" />
                  ) : (
                    <p className="line-clamp-[10] p-3 text-sm text-muted">{p.body}</p>
                  )}
                </div>
                <div className="p-2">
                  <div className="truncate font-head text-lg font-bold">{p.title || t("Untitled page")}</div>
                  <div className="text-xs text-muted">{when.format(new Date(p.updated_at))}</div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function NotebookListPage(props: PageProps<"/campaigns/[id]/notebook">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <Notebook {...props} />
    </Suspense>
  );
}
