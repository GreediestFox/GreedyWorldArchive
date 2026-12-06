import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import type { Character } from "@/lib/types";
import { deleteCharacter } from "../../actions";
import { CharacterForm } from "../../forms";

async function CharacterContent({ params }: PageProps<"/campaigns/[id]/characters/[characterId]">) {
  const { id, characterId } = await params;
  const { supabase, userId } = await requireUser(`/campaigns/${id}/characters/${characterId}`);

  const [{ data: character }, { data: gmRow }] = await Promise.all([
    supabase.from("characters").select("*").eq("id", characterId).eq("campaign_id", id).maybeSingle<Character>(),
    supabase.from("campaign_members").select("role").eq("campaign_id", id).eq("user_id", userId).eq("role", "gm").maybeSingle(),
  ]);
  if (!character) notFound();

  const canEdit = character.owner_id === userId || Boolean(gmRow);

  return (
    <div className="space-y-6">
      <Link href={`/campaigns/${id}`} className="nav-link text-[0.95rem] text-muted hover:text-foreground">← Back to campaign</Link>
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="eyebrow">{[character.ancestry, character.class_name].filter(Boolean).join(" ") || "Adventurer"} · Level {character.level}</p>
          <h1 className="text-[clamp(2.2rem,6vw,4rem)] font-bold leading-none">{character.name}</h1>
        </div>
        {canEdit && (
          <form action={deleteCharacter.bind(null, id, character.id)}>
            <button className="btn-ghost btn-danger">Delete character</button>
          </form>
        )}
      </div>
      {!canEdit && <p className="text-sm text-muted">Only the player who owns this character (or the GM) can edit it.</p>}
      <div className="card">
        <CharacterForm campaignId={id} character={character} readOnly={!canEdit} />
      </div>
    </div>
  );
}

export default function CharacterPage(props: PageProps<"/campaigns/[id]/characters/[characterId]">) {
  return (
    <Suspense fallback={<p className="text-muted">Loading character…</p>}>
      <CharacterContent {...props} />
    </Suspense>
  );
}
