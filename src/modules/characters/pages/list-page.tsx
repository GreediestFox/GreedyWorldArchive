import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListSwitch } from "@/components/list-switch";
import { PageHeader } from "@/components/page-header";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { loadCampaign } from "@/lib/campaign";
import { listView } from "@/lib/list-view";
import type { Character } from "@/lib/types";
import { signedUrls } from "@/modules/library/signed-urls";
import { CharacterCard } from "../character-card";
import { CharacterTable } from "../character-table";

export const metadata: Metadata = { title: "Characters · Greedy World Archive" };

const SORTS = {
  "name": { label: "Name: A–Z", cmp: (a: Character, b: Character) => a.name.localeCompare(b.name) },
  "name-desc": { label: "Name: Z–A", cmp: (a: Character, b: Character) => b.name.localeCompare(a.name) },
  "level": { label: "Level", cmp: (a: Character, b: Character) => b.level - a.level || a.name.localeCompare(b.name) },
  "recent": { label: "Last changed", cmp: (a: Character, b: Character) => b.updated_at.localeCompare(a.updated_at) },
} as const;
type SortKey = keyof typeof SORTS;

async function Characters({ params, searchParams }: PageProps<"/campaigns/[id]/characters">) {
  const t = await getT();
  const { id } = await params;
  const sp = await searchParams;
  const sort: SortKey = typeof sp.sort === "string" && sp.sort in SORTS ? (sp.sort as SortKey) : "name";
  const { supabase } = await requireUser(`/campaigns/${id}/characters`);
  const [{ userId, campaign, isObserver, nameOf }, { data }] = await Promise.all([
    loadCampaign(id, `/campaigns/${id}/characters`),
    supabase.from("characters").select("*").eq("campaign_id", id).returns<Character[]>(),
  ]);
  const all = [...(data ?? [])].sort(SORTS[sort].cmp);
  const urls = await signedUrls(supabase, all.map((c) => c.token_image_path).filter((p): p is string => Boolean(p)));
  const mine = all.filter((c) => c.owner_id === userId);
  const others = all.filter((c) => c.owner_id !== userId);
  const view = await listView();
  const card = (c: Character, playedBy?: string) => (
    <li key={c.id}>
      <CharacterCard
        c={c}
        href={`/campaigns/${id}/characters/${c.id}`}
        playedBy={playedBy}
        url={c.token_image_path ? urls.get(c.token_image_path) ?? null : null}
      />
    </li>
  );

  return (
    <div className="space-y-6">
      <PageHeader back={`/campaigns/${id}`} backLabel={campaign.name} eyebrow={t("Your heroes")} title={t("Characters")}>
        <nav className="flex flex-wrap items-center gap-1.5 text-sm" aria-label={t("Sort")}>
          <span className="text-muted">{t("Sort:")}</span>
          {(Object.keys(SORTS) as SortKey[]).map((k) => (
            <Link
              key={k}
              href={k === "name" ? `/campaigns/${id}/characters` : `/campaigns/${id}/characters?sort=${k}`}
              className={`chip ${k === sort ? "border-accent text-accent" : "text-muted hover:text-foreground"}`}
              aria-current={k === sort ? "true" : undefined}
              scroll={false}
            >
              {t(SORTS[k].label)}
            </Link>
          ))}
        </nav>
      </PageHeader>

      {all.length > 0 && <ListSwitch view={view} />}

      {!isObserver && (
        <section className="space-y-3">
          <h2 className="section-title">{t("My characters")}</h2>
          {mine.length === 0 ? (
            <p className="text-muted">{t("You have no character in this campaign yet.")}</p>
          ) : view === "table" ? (
            <CharacterTable key={sort} characters={mine} campaignId={id} urls={urls} label={t("My characters")} />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">{mine.map((c) => card(c))}</ul>
          )}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="section-title">{isObserver ? t("The party") : t("The rest of the party")}</h2>
        {others.length === 0 ? (
          <p className="text-muted">{t("No other characters yet.")}</p>
        ) : view === "table" ? (
          <CharacterTable key={sort} characters={others} campaignId={id} urls={urls} playedBy={(c) => nameOf(c.owner_id)} label={t("The party")} />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">{others.map((c) => card(c, nameOf(c.owner_id)))}</ul>
        )}
      </section>

      {!isObserver && (
        <div className="sticky bottom-3 z-10 pt-2">
          <Link
            href={`/campaigns/${id}/characters/new`}
            className="btn w-full uppercase shadow-[0_6px_24px_var(--glow)] md:mx-auto md:flex md:max-w-md"
            data-testid="create-character"
          >
            {t("Create new character")}
          </Link>
        </div>
      )}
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
