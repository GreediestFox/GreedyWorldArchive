import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { loadCampaign } from "@/lib/campaign";
import type { SessionNote } from "@/lib/types";
import { NoteForm } from "../note-form";
import { NotesList } from "../notes-list";
import { getT } from "@/i18n/server";

export const metadata: Metadata = { title: "Session notes · Greedy World Archive" };

async function Notes({ params }: PageProps<"/campaigns/[id]/notes">) {
  const t = await getT();
  const { id } = await params;
  const { supabase, campaign, isGm, isObserver } = await loadCampaign(id, `/campaigns/${id}/notes`);
  // Players never see the GM's notes (the database hides them too).
  if (!isGm && !isObserver) notFound();

  const { data } = await supabase
    .from("session_notes")
    .select("*")
    .eq("campaign_id", id)
    .order("session_date", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .returns<SessionNote[]>();
  const notes = data ?? [];

  return (
    <div className="space-y-8">
      <section className="page-hero -mx-5 -mt-10 space-y-3 px-5 pb-6 pt-10">
        <Link href={isGm ? `/gm/${id}` : `/campaigns/${id}`} className="nav-link text-[0.95rem] text-muted hover:text-foreground">
          ← {campaign.name}
        </Link>
        <p className="eyebrow">{isGm ? t("GM side · only you and observers see these") : t("Observer · read only")}</p>
        <h1 className="text-[clamp(2.5rem,6vw,4.5rem)] font-bold leading-none">{t("Session notes")}</h1>
      </section>

      {isGm && (
        <details className="card" open={notes.length === 0}>
          <summary className="cursor-pointer font-head text-2xl font-bold">{t("+ New session note")}</summary>
          <div className="mt-4">
            <NoteForm campaignId={id} />
          </div>
        </details>
      )}

      <NotesList campaignId={id} notes={notes} canEdit={isGm} openFirst />
    </div>
  );
}

export default async function NotesPage(props: PageProps<"/campaigns/[id]/notes">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading notes…")}</p>}>
      <Notes {...props} />
    </Suspense>
  );
}
