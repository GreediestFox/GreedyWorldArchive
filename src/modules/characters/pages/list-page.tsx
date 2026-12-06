import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { getT } from "@/i18n/server";
import { loadCampaign } from "@/lib/campaign";
import type { Character } from "@/lib/types";

export const metadata: Metadata = { title: "Characters · Greedy World Archive" };

/** Card for one character: name, class line, HP and AC. Also used by the campaign overview. */
export async function CharacterCard({ c, href, playedBy }: { c: Character; href: string; playedBy?: string }) {
  const t = await getT();
  return (
    <Link href={href} className="card block hover:border-accent">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-head text-xl font-bold">{c.name}</span>
        <span className="chip shrink-0 text-accent">{t("Level")} {c.level}</span>
      </div>
      <div className="text-sm text-muted">{[c.ancestry, c.class_name && t(c.class_name)].filter(Boolean).join(" ")}</div>
      <div className="mt-1 text-sm text-muted">
        {t("HP")} {c.hp_current}/{c.hp_max}
        {c.hp_temp > 0 ? ` (+${c.hp_temp})` : ""} {t("· AC")} {c.armor_class}
        {playedBy && <> {t("· played by")} {playedBy}</>}
      </div>
      {c.conditions?.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          {c.conditions.map((x) => (
            <span key={x} className="chip text-accent">{t(x)}</span>
          ))}
        </div>
      )}
    </Link>
  );
}

async function Characters({ params }: PageProps<"/campaigns/[id]/characters">) {
  const t = await getT();
  const { id } = await params;
  const { supabase, userId, campaign, isObserver, nameOf } = await loadCampaign(id, `/campaigns/${id}/characters`);
  const { data } = await supabase.from("characters").select("*").eq("campaign_id", id).order("name").returns<Character[]>();
  const all = data ?? [];
  const mine = all.filter((c) => c.owner_id === userId);
  const others = all.filter((c) => c.owner_id !== userId);

  return (
    <div className="space-y-8">
      <PageHeader back={`/campaigns/${id}`} backLabel={campaign.name} eyebrow={t("Your heroes")} title={t("Characters")} />

      {!isObserver && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="section-title">{t("My characters")}</h2>
            <Link href={`/campaigns/${id}/characters/new`} className="btn">{t("Create a character")}</Link>
          </div>
          {mine.length === 0 ? (
            <p className="text-muted">{t("You have no character in this campaign yet.")}</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {mine.map((c) => (
                <li key={c.id}><CharacterCard c={c} href={`/campaigns/${id}/characters/${c.id}`} /></li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="section-title">{isObserver ? t("The party") : t("The rest of the party")}</h2>
        {others.length === 0 ? (
          <p className="text-muted">{t("No other characters yet.")}</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((c) => (
              <li key={c.id}><CharacterCard c={c} href={`/campaigns/${id}/characters/${c.id}`} playedBy={nameOf(c.owner_id)} /></li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default async function CharactersPage(props: PageProps<"/campaigns/[id]/characters">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading characters…")}</p>}>
      <Characters {...props} />
    </Suspense>
  );
}
