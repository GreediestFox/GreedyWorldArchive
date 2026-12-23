import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { Inventory } from "../inventory";
import { loadCharacter } from "../load";

export const metadata: Metadata = { title: "Inventory · Greedy World Archive" };

/** Equipment on the body and the inventory boxes; the owner and the GM can change them. */
async function InventoryView({ params }: PageProps<"/campaigns/[id]/characters/[characterId]/inventory">) {
  const t = await getT();
  const { id, characterId } = await params;
  const base = `/campaigns/${id}/characters/${characterId}`;
  const { supabase } = await requireUser(`${base}/inventory`);
  const [{ character, canEdit, isGm, layout, rules }, { data: chars }] = await Promise.all([
    loadCharacter(id, characterId, `${base}/inventory`),
    // "Give to…": the other characters of the campaign, with their players' names.
    supabase.from("characters").select("id, name, owner_id").eq("campaign_id", id).neq("id", characterId).order("name"),
  ]);
  const ownerIds = [...new Set((canEdit ? chars ?? [] : []).map((x) => x.owner_id as string))];
  const { data: profiles } = ownerIds.length ? await supabase.from("profiles").select("id, display_name").in("id", ownerIds) : { data: [] };
  const nameOf = new Map((profiles ?? []).map((p) => [p.id as string, (p.display_name as string) || t("another player")]));
  const others = (canEdit ? chars ?? [] : []).map((x) => ({ id: x.id as string, name: x.name as string, player: nameOf.get(x.owner_id as string) ?? t("another player") }));
  return (
    <div className="mx-auto max-w-4xl space-y-4 pb-16">
      <Link href={base} className="nav-link text-[0.95rem] text-muted hover:text-foreground">← {character.name}</Link>
      <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{t("Inventory")}</h1>
      <Inventory c={character} layout={layout} entries={rules.entries} icons={rules.icons ?? {}} canEdit={canEdit} isGm={isGm} base={base} others={others} />
    </div>
  );
}

export default async function CharacterInventoryPage(props: PageProps<"/campaigns/[id]/characters/[characterId]/inventory">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading character…")}</p>}>
      <InventoryView {...props} />
    </Suspense>
  );
}
