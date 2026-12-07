import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getT } from "@/i18n/server";
import { loadCharacter } from "../load";
import { PrintButton } from "../print-button";
import { FullSheet } from "../sheet-blocks";

export const metadata: Metadata = { title: "Character sheet · Greedy World Archive" };

/** The full desktop sheet. "PDF" prints it; the browser saves the print as a PDF. */
async function Sheet({ params }: PageProps<"/campaigns/[id]/characters/[characterId]/sheet">) {
  const t = await getT();
  const { id, characterId } = await params;
  const base = `/campaigns/${id}/characters/${characterId}`;
  const { character, canEdit, ownerName, tokenUrl, layout, templateName, rules } = await loadCharacter(id, characterId, `${base}/sheet`);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3" data-no-print>
        <Link href={base} className="nav-link text-[0.95rem] text-muted hover:text-foreground">← {character.name}</Link>
        <div className="flex flex-wrap gap-2">
          <Link href={`${base}/play`} className="btn-ghost">{t("Play sheet")}</Link>
          {canEdit && <Link href={`${base}/rules`} className="btn-ghost">{t("Skills & items")}</Link>}
          {canEdit && <Link href={`${base}/edit`} className="btn-ghost">{t("Edit sheet")}</Link>}
          <PrintButton label={t("Download PDF")} />
        </div>
      </div>
      <FullSheet c={character} layout={layout} rules={rules} url={tokenUrl} templateName={templateName} ownerName={ownerName} />
    </div>
  );
}

export default async function FullSheetPage(props: PageProps<"/campaigns/[id]/characters/[characterId]/sheet">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading character…")}</p>}>
      <Sheet {...props} />
    </Suspense>
  );
}
