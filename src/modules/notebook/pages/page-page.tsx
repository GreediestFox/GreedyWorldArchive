import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { NotebookPage } from "@/lib/types";
import { NotebookEditor } from "../notebook-editor";

export const metadata: Metadata = { title: "Notebook · Greedy World Archive" };

async function Page({ params }: PageProps<"/campaigns/[id]/notebook/[pageId]">) {
  const t = await getT();
  const { id, pageId } = await params;
  const { supabase } = await requireUser(`/campaigns/${id}/notebook/${pageId}`);
  // Someone else's page simply is not found: the database never hands it out.
  const { data: page } = await supabase
    .from("notebook_pages")
    .select("*")
    .eq("id", pageId)
    .eq("campaign_id", id)
    .maybeSingle<NotebookPage>();
  if (!page) notFound();

  return (
    <div className="space-y-4">
      <Link href={`/campaigns/${id}/notebook`} className="nav-link text-[0.95rem] text-muted hover:text-foreground">
        ← {t("Notebook")}
      </Link>
      <NotebookEditor key={page.id} campaignId={id} page={page} />
    </div>
  );
}

export default async function NotebookPageRoute(props: PageProps<"/campaigns/[id]/notebook/[pageId]">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <Page {...props} />
    </Suspense>
  );
}
