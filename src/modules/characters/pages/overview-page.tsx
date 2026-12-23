import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { BodySummary } from "@/modules/damage/body-summary";
import { loadDcs } from "@/modules/damage/data";
import { loadCharacter } from "../load";
import { CharacterOverview } from "../sheet-blocks";

export const metadata: Metadata = { title: "Character · Greedy World Archive" };

/** The small character overview (phone first), with the ways into the full sheet. */
async function Overview({ params }: PageProps<"/campaigns/[id]/characters/[characterId]">) {
  const t = await getT();
  const { id, characterId } = await params;
  const base = `/campaigns/${id}/characters/${characterId}`;
  const { supabase } = await requireUser(base);
  const [{ character, canEdit, ownerName, tokenUrl, layout, templateName, rules }, dcs] = await Promise.all([
    loadCharacter(id, characterId, base),
    // EP01 damage system: shown once the GM uses it for this character or campaign (migration 0015).
    loadDcs(supabase, id, { characterId }),
  ]);
  const body = !dcs.missing && (dcs.configured || dcs.characters[0]?.tracked) ? dcs.characters[0] : null;

  return (
    <div className="space-y-4">
      <Link href={`/campaigns/${id}/characters`} className="nav-link text-[0.95rem] text-muted hover:text-foreground">← {t("Characters")}</Link>
      <CharacterOverview c={character} layout={layout} rules={rules} url={tokenUrl} />
      {body && (
        <section className="card mx-auto max-w-md space-y-2" data-testid="overview-body">
          <h2 className="font-sc text-[0.95rem] uppercase tracking-[0.08em] text-accent">{t("Health & armour")}</h2>
          <BodySummary c={body} />
        </section>
      )}
      <div className="mx-auto flex max-w-md flex-col gap-2">
        <p className="text-center text-sm text-muted">
          <span className="chip mr-2 text-accent">{templateName}</span>
          {t("played by")} {ownerName}
        </p>
        <Link href={`${base}/sheet`} className="btn">{t("Full sheet")}</Link>
        {rules.entries.some((e) => e.kind === "weapon" || e.kind === "armor" || e.kind === "item") && (
          <Link href={`${base}/inventory`} className="btn-ghost" data-testid="open-inventory">{t("Inventory & equipment")}</Link>
        )}
        {canEdit && <Link href={`${base}/rules`} className="btn-ghost">{t("Skills & items")}</Link>}
        <div className="grid grid-cols-2 gap-2">
          <Link href={`${base}/play`} className="btn-ghost">{t("Play sheet")}</Link>
          {canEdit && <Link href={`${base}/edit`} className="btn-ghost">{t("Edit sheet")}</Link>}
        </div>
      </div>
    </div>
  );
}

export default async function CharacterOverviewPage(props: PageProps<"/campaigns/[id]/characters/[characterId]">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading character…")}</p>}>
      <Overview {...props} />
    </Suspense>
  );
}
