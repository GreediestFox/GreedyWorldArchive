import type { SessionNote } from "@/lib/types";
import { deleteNote } from "./actions";
import { NoteForm } from "./note-form";

export function formatDate(d: string | null) {
  if (!d) return "No date";
  return new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

/** The campaign's session notes, newest first. The GM can edit and delete. */
export function NotesList({ campaignId, notes, canEdit, openFirst }: {
  campaignId: string;
  notes: SessionNote[];
  canEdit: boolean;
  openFirst?: boolean;
}) {
  if (notes.length === 0) return <p className="text-sm text-muted">No session notes yet.</p>;
  return (
    <div className="space-y-3">
      {notes.map((n, i) => (
        <details key={n.id} className="card border-l-[3px] border-l-crimson" open={openFirst && i === 0}>
          <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2">
            <span className="font-head text-xl font-bold">{n.title}</span>
            <span className="text-sm text-muted">{formatDate(n.session_date)}</span>
          </summary>
          <div className="mt-3 whitespace-pre-wrap text-[1.05rem] leading-relaxed">{n.body || <span className="text-muted">Empty.</span>}</div>
          {canEdit && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-3">
              <details className="w-full">
                <summary className="btn-ghost inline-flex cursor-pointer list-none px-3 py-1 text-sm">Edit</summary>
                <div className="mt-3">
                  <NoteForm campaignId={campaignId} note={n} />
                </div>
              </details>
              <form action={deleteNote.bind(null, campaignId, n.id)}>
                <button className="btn-ghost btn-danger px-3 py-1 text-sm">Delete</button>
              </form>
            </div>
          )}
        </details>
      ))}
    </div>
  );
}
