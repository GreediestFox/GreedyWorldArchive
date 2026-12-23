import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getT } from "@/i18n/server";
import { CharacterRulesEditor } from "../character-rules-editor";
import { loadCharacter } from "../load";

export const metadata: Metadata = { title: "Skills & items · Greedy World Archive" };

/** Phone first: put points into skills, pick abilities and items, fill in own values. */
async function Rules({ params }: PageProps<"/campaigns/[id]/characters/[characterId]/rules">) {
  const t = await getT();
  const { id, characterId } = await params;
  const base = `/campaigns/${id}/characters/${characterId}`;
  const { character, canEdit, isGm, layout, rules } = await loadCharacter(id, characterId, `${base}/rules`);
  if (!canEdit) redirect(base);

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-24">
      <Link href={base} className="nav-link text-[0.95rem] text-muted hover:text-foreground">← {character.name}</Link>
      <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{t("Skills & items")}</h1>
      <CharacterRulesEditor c={character} layout={layout} entries={rules.entries} icons={rules.icons ?? {}} isGm={isGm} />
    </div>
  );
}

export default async function CharacterRulesPage(props: PageProps<"/campaigns/[id]/characters/[characterId]/rules">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading character…")}</p>}>
      <Rules {...props} />
    </Suspense>
  );
}
