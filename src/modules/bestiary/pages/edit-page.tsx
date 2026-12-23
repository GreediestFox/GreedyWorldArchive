import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { sheetFields } from "@/modules/bestiary/statblock";
import { CreatureEditor } from "../creature-editor";
import { loadCreature } from "../data";
import { getT } from "@/i18n/server";

async function EditCreature({ params }: PageProps<"/campaigns/[id]/bestiary/[creatureId]/edit">) {
  const t = await getT();
  const { id, creatureId } = await params;
  const { isGm, creature, tokenUrl } = await loadCreature(id, creatureId, `/campaigns/${id}/bestiary/${creatureId}/edit`);
  if (!isGm) notFound();
  return (
    <div className="space-y-8">
      <section className="page-hero hero-bleed space-y-3 pb-6">
        <Link href={`/campaigns/${id}/bestiary/${creatureId}`} className="nav-link text-[0.95rem] text-muted hover:text-foreground">
          ← {creature.name}
        </Link>
        <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{t("Edit")} {creature.name}</h1>
      </section>
      <CreatureEditor
        campaignId={id}
        existing={{
          id: creature.id,
          sheet: sheetFields(creature),
          visible: creature.visible_to_players,
          tokenImagePath: creature.token_image_path,
          tokenImageUrl: tokenUrl,
          sourcePdfPath: creature.source_pdf_path,
        }}
      />
    </div>
  );
}

export default async function EditCreaturePage(props: PageProps<"/campaigns/[id]/bestiary/[creatureId]/edit">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <EditCreature {...props} />
    </Suspense>
  );
}
