import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { loadCampaign } from "@/lib/campaign";
import { CreatureEditor } from "../creature-editor";
import { getT } from "@/i18n/server";

async function NewCreature({ params }: PageProps<"/campaigns/[id]/bestiary/new">) {
  const t = await getT();
  const { id } = await params;
  const { campaign, isGm } = await loadCampaign(id, `/campaigns/${id}/bestiary/new`);
  if (!isGm) notFound();
  return (
    <div className="space-y-8">
      <section className="page-hero -mx-5 -mt-10 space-y-3 px-5 pb-6 pt-10">
        <Link href={`/campaigns/${id}/bestiary`} className="nav-link text-[0.95rem] text-muted hover:text-foreground">
          {t("← Bestiary of")} {campaign.name}
        </Link>
        <h1 className="text-[clamp(2rem,5vw,3.5rem)] font-bold leading-tight">{t("New creature")}</h1>
      </section>
      <CreatureEditor campaignId={id} />
    </div>
  );
}

export default async function NewCreaturePage(props: PageProps<"/campaigns/[id]/bestiary/new">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <NewCreature {...props} />
    </Suspense>
  );
}
