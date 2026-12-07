import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import type { Character } from "@/lib/types";
import { CharacterSheet } from "../sheet";
import { getT } from "@/i18n/server";

async function CharacterContent({ params }: PageProps<"/campaigns/[id]/characters/[characterId]/play">) {
  const t = await getT();
  const { id, characterId } = await params;
  const { supabase, userId } = await requireUser(`/campaigns/${id}/characters/${characterId}/play`);

  const { data: character } = await supabase
    .from("characters").select("*").eq("id", characterId).eq("campaign_id", id).maybeSingle<Character>();
  if (!character) notFound();

  const [{ data: gmRow }, { data: owner }, signed] = await Promise.all([
    supabase.from("campaign_members").select("role").eq("campaign_id", id).eq("user_id", userId).eq("role", "gm").maybeSingle(),
    supabase.from("profiles").select("display_name").eq("id", character.owner_id).maybeSingle(),
    character.token_image_path
      ? supabase.storage.from(STORAGE_BUCKET).createSignedUrl(character.token_image_path, 60 * 60)
      : Promise.resolve({ data: null }),
  ]);

  const canEdit = character.owner_id === userId || Boolean(gmRow);
  const ownerName = character.owner_id === userId ? t("you") : owner?.display_name || t("another player");

  return (
    <div className="space-y-6">
      <Link href={`/campaigns/${id}/characters/${characterId}`} className="nav-link text-[0.95rem] text-muted hover:text-foreground">← {character.name}</Link>
      <CharacterSheet
        key={character.id}
        initial={character}
        canEdit={canEdit}
        ownerName={ownerName}
        tokenUrl={signed.data?.signedUrl ?? null}
      />
    </div>
  );
}

export default async function CharacterPage(props: PageProps<"/campaigns/[id]/characters/[characterId]/play">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading character…")}</p>}>
      <CharacterContent {...props} />
    </Suspense>
  );
}
