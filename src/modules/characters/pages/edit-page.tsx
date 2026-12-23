import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import type { Character } from "@/lib/types";
import { CharacterSheetForm } from "../sheet-form";
import { getT } from "@/i18n/server";

async function EditContent({ params }: PageProps<"/campaigns/[id]/characters/[characterId]/edit">) {
  const t = await getT();
  const { id, characterId } = await params;
  const { supabase, userId } = await requireUser(`/campaigns/${id}/characters/${characterId}/edit`);

  const [{ data: character }, { data: gmRow }] = await Promise.all([
    supabase.from("characters").select("*").eq("id", characterId).eq("campaign_id", id).maybeSingle<Character>(),
    supabase.from("campaign_members").select("role").eq("campaign_id", id).eq("user_id", userId).eq("role", "gm").maybeSingle(),
  ]);
  if (!character) notFound();
  const canEdit = character.owner_id === userId || Boolean(gmRow);

  return (
    <div className="space-y-6">
      <Link href={`/campaigns/${id}/characters/${characterId}`} className="nav-link text-[0.95rem] text-muted hover:text-foreground">
        {t("← Back to the sheet")}
      </Link>
      <div>
        <p className="eyebrow">{t("Edit sheet")}</p>
        <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{character.name}</h1>
      </div>
      {canEdit ? (
        <CharacterSheetForm key={character.updated_at} campaignId={id} character={character} />
      ) : (
        <p className="text-muted">{t("Only the player who owns this character (or the GM) can edit it.")}</p>
      )}
    </div>
  );
}

export default async function EditCharacterPage(props: PageProps<"/campaigns/[id]/characters/[characterId]/edit">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading character…")}</p>}>
      <EditContent {...props} />
    </Suspense>
  );
}
