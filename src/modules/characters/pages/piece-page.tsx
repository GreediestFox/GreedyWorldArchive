import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getT } from "@/i18n/server";
import { normalizeGear } from "@/modules/rules/gear";
import { loadCharacter } from "../load";
import { PieceEditor } from "../piece-editor";

export const metadata: Metadata = { title: "Equipment · Greedy World Archive" };

/** One piece of gear: weapon mods for the owner and the GM, the piece's own values for the GM. */
async function PieceView({ params }: PageProps<"/campaigns/[id]/characters/[characterId]/inventory/[uid]">) {
  const t = await getT();
  const { id, characterId, uid } = await params;
  const base = `/campaigns/${id}/characters/${characterId}`;
  const { character, canEdit, isGm, layout, rules } = await loadCharacter(id, characterId, `${base}/inventory/${uid}`);
  const piece = normalizeGear(character.rule_owned ?? [], rules.entries).find((o) => o.uid === uid);
  const entry = piece ? rules.entries.find((e) => e.id === piece.entryId) : undefined;
  // Players only get the weapon page (mods); armour and clothing are changed by the GM.
  if (!entry || (entry.kind !== "weapon" && !isGm)) redirect(`${base}/inventory`);
  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-16">
      <Link href={`${base}/inventory`} className="nav-link text-[0.95rem] text-muted hover:text-foreground">← {t("Inventory")} · {character.name}</Link>
      <PieceEditor c={character} layout={layout} entries={rules.entries} icons={rules.icons ?? {}} uid={uid} canEdit={canEdit} isGm={isGm} base={base} />
    </div>
  );
}

export default async function PiecePage(props: PageProps<"/campaigns/[id]/characters/[characterId]/inventory/[uid]">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading character…")}</p>}>
      <PieceView {...props} />
    </Suspense>
  );
}
