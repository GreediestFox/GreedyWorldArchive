import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { CharacterSheetForm } from "../sheet-form";
import { getT } from "@/i18n/server";

async function NewContent({ params }: PageProps<"/campaigns/[id]/characters/new">) {
  const t = await getT();
  const { id } = await params;
  const { supabase, userId } = await requireUser(`/campaigns/${id}/characters/new`);
  const [{ data: campaign }, { data: me }] = await Promise.all([
    supabase.from("campaigns").select("name").eq("id", id).maybeSingle(),
    supabase.from("campaign_members").select("role").eq("campaign_id", id).eq("user_id", userId).maybeSingle(),
  ]);
  // Observers only look.
  if (!campaign || !me || me.role === "observer") notFound();

  return (
    <div className="space-y-6">
      <Link href={`/campaigns/${id}`} className="nav-link text-[0.95rem] text-muted hover:text-foreground">{t("← Back to")} {campaign.name}</Link>
      <div>
        <p className="eyebrow">{t("New character")}</p>
        <h1 className="text-[clamp(2.2rem,6vw,4rem)] font-bold leading-none">{t("Create your hero")}</h1>
        <p className="mt-2 text-muted">
          {t("Pick a class to fill in its hit die, saving throws and spellcasting. Everything can be changed later.")}
        </p>
      </div>
      <CharacterSheetForm campaignId={id} />
    </div>
  );
}

export default async function NewCharacterPage(props: PageProps<"/campaigns/[id]/characters/new">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <NewContent {...props} />
    </Suspense>
  );
}
