import { foldText, val } from "@/components/wiki-cells";
import { WikiTable } from "@/components/wiki-table";
import { listView } from "@/lib/list-view";
import type { SessionNote } from "@/lib/types";
import { deleteNote } from "./actions";
import { NoteForm } from "./note-form";
import { localeOf, type Lang, type T } from "@/i18n/core";
import { getLang, getT } from "@/i18n/server";

export function formatDate(d: string | null, t: T, lang: Lang) {
  if (!d) return t("No date");
  return new Date(`${d}T12:00:00`).toLocaleDateString(localeOf(lang), { day: "numeric", month: "long", year: "numeric" });
}

/** The campaign's session notes, newest first. The GM can edit and delete. */
export async function NotesList({ campaignId, notes, canEdit, openFirst }: {
  campaignId: string;
  notes: SessionNote[];
  canEdit: boolean;
  openFirst?: boolean;
}) {
  const t = await getT();
  const lang = await getLang();
  if (notes.length === 0) return <p className="text-sm text-muted">{t("No session notes yet.")}</p>;
  if ((await listView()) === "table") {
    return (
      <WikiTable
        label={t("Session notes")}
        cols={[
          { key: "title", label: t("Title"), kind: "name" },
          { key: "date", label: t("Date") },
          { key: "text", label: t("Text"), kind: "text" },
          { key: "actions", label: t("Actions"), fixed: true },
        ]}
        rows={notes.map((n) => ({
          id: n.id,
          cells: {
            title: val(n.title, <b className="text-xl lg:text-[1em]">{n.title}</b>),
            date: val(n.session_date, formatDate(n.session_date, t, lang)),
            text: {
              v: n.body,
              show: (
                <div className="space-y-2">
                  {foldText(n.body || t("Empty."), t("Read all"))}
                  {canEdit && (
                    <details>
                      <summary className="cursor-pointer text-sm text-muted hover:text-accent">{t("Edit")}</summary>
                      <div className="mt-3"><NoteForm campaignId={campaignId} note={n} /></div>
                    </details>
                  )}
                </div>
              ),
            },
            actions: canEdit ? val(1, (
              <form action={deleteNote.bind(null, campaignId, n.id)}>
                <button className="btn-ghost btn-danger px-3 py-1 text-sm">{t("Delete")}</button>
              </form>
            )) : undefined,
          },
        }))}
      />
    );
  }
  return (
    <div className="space-y-3">
      {notes.map((n, i) => (
        <details key={n.id} className="card border-l-[3px] border-l-crimson" open={openFirst && i === 0}>
          <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2">
            <span className="font-head text-xl font-bold">{n.title}</span>
            <span className="text-sm text-muted">{formatDate(n.session_date, t, lang)}</span>
          </summary>
          <div className="mt-3 whitespace-pre-wrap text-[1.05rem] leading-relaxed">{n.body || <span className="text-muted">{t("Empty.")}</span>}</div>
          {canEdit && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-line/10 pt-3">
              <details className="w-full">
                <summary className="btn-ghost inline-flex cursor-pointer list-none px-3 py-1 text-sm">{t("Edit")}</summary>
                <div className="mt-3">
                  <NoteForm campaignId={campaignId} note={n} />
                </div>
              </details>
              <form action={deleteNote.bind(null, campaignId, n.id)}>
                <button className="btn-ghost btn-danger px-3 py-1 text-sm">{t("Delete")}</button>
              </form>
            </div>
          )}
        </details>
      ))}
    </div>
  );
}
