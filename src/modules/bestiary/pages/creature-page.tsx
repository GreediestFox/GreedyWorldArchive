import Link from "next/link";
import { Suspense } from "react";
import { setCreatureVisibility, deleteCreature, duplicateCreature } from "../actions";
import { loadCreature } from "../data";
import { CreatureToken, StatBlock } from "../stat-block";
import { getT } from "@/i18n/server";

const SIZE_LABEL: Record<string, string> = { "0.5": "½ square", "1": "1 square", "2": "2×2 squares", "3": "3×3 squares", "4": "4×4 squares" };

async function CreatureView({ params }: PageProps<"/campaigns/[id]/bestiary/[creatureId]">) {
  const t = await getT();
  const { id, creatureId } = await params;
  const base = `/campaigns/${id}/bestiary`;
  const { campaign, isGm, creature: c, tokenUrl, sourceUrl } = await loadCreature(id, creatureId, `${base}/${creatureId}`);

  return (
    <div className="space-y-8">
      <section className="page-hero -mx-5 -mt-10 space-y-3 px-5 pb-6 pt-10">
        <Link href={base} className="nav-link text-[0.95rem] text-muted hover:text-foreground">
          {t("← Bestiary of")} {campaign.name}
        </Link>
        <p className="eyebrow">{c.role === "npc" ? t("NPC") : t("Enemy")}</p>
        <h1 className="text-[clamp(2rem,5vw,3.5rem)] font-bold leading-tight">{c.name}</h1>
        {c.tags?.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {c.tags.map((t) => (
              <Link key={t} href={`${base}?q=${encodeURIComponent(t)}`} className="chip text-muted hover:border-crimson">{t}</Link>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <StatBlock sheet={c} />
          {c.description && (
            <section className="card whitespace-pre-wrap border-l-[3px] border-l-crimson">{c.description}</section>
          )}
        </div>

        <aside className="space-y-6">
          <section className="card space-y-3">
            <h2 className="text-2xl font-bold">{t("Token")}</h2>
            <div className="flex items-center gap-4">
              <CreatureToken sheet={c} imageUrl={tokenUrl} size={88} />
              <div className="text-sm text-muted">
                <p className="font-sc text-foreground">{c.token_label || c.name}</p>
                <p>{SIZE_LABEL[String(c.token_size)] ?? `${c.token_size} squares`} {t("on the grid")}</p>
              </div>
            </div>
            <p className="text-sm text-muted">{t("This is how it will look when you place it on a battlemap.")}</p>
          </section>

          {isGm && (
            <section className="card space-y-2">
              <p className={c.visible_to_players ? "text-sm text-[#5fd37a]" : "text-sm text-muted"}>
                {c.visible_to_players ? t("Players can read this sheet.") : t("Only GMs can see this sheet.")}
              </p>
              <Link href={`${base}/${c.id}/edit`} className="btn w-full">{t("Edit")}</Link>
              <form action={setCreatureVisibility.bind(null, id, c.id, !c.visible_to_players)}>
                <button className="btn-ghost w-full">{c.visible_to_players ? t("Hide from players") : t("Share with players")}</button>
              </form>
              <form action={duplicateCreature.bind(null, id, c.id)}>
                <button className="btn-ghost w-full">{t("Duplicate (for a variant)")}</button>
              </form>
              {sourceUrl && (
                <a href={sourceUrl} target="_blank" rel="noreferrer" className="btn-ghost w-full">{t("Open the source PDF")}</a>
              )}
              <form action={deleteCreature.bind(null, id, c.id)} className="border-t border-white/10 pt-3">
                <button className="btn-ghost btn-danger w-full">{t("Delete")}</button>
              </form>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

export default async function CreaturePage(props: PageProps<"/campaigns/[id]/bestiary/[creatureId]">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Opening the sheet…")}</p>}>
      <CreatureView {...props} />
    </Suspense>
  );
}
