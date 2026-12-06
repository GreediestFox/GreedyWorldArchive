import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/icons";
import { getT } from "@/i18n/server";
import { loadCampaign } from "@/lib/campaign";
import { modulesFor } from "@/modules";
import { MapsTile } from "@/modules/maps/maps-tile";

const TILE =
  "card card-hover flex aspect-square w-full flex-col items-center justify-center gap-2 p-3 text-center sm:aspect-[4/3]";
const HIGHLIGHT =
  "flex aspect-square w-full flex-col items-center justify-center gap-2 border border-crimson bg-crimson/85 p-3 text-on-accent text-center transition duration-300 hover:-translate-y-[3px] hover:bg-accent hover:shadow-[0_10px_36px_-12px_var(--glow)] sm:aspect-[4/3]";

// The campaign's home, laid out for a phone: a search box, then a tile per
// module (Characters, Maps, Campaign, Archive, Notebook, the table), then
// small links for the rest. Tiles come from src/modules/index.ts.
async function CampaignContent({ params }: PageProps<"/campaigns/[id]">) {
  const { id } = await params;
  const t = await getT();
  const ctx = await loadCampaign(id, `/campaigns/${id}`);
  const { campaign, role, isGm, isObserver, members, userId } = ctx;
  const mine = modulesFor(role);
  const tiles = mine.filter((m) => m.path && m.tile);
  const links = mine.filter((m) => m.path && !m.tile && !m.hidden);
  const party = members.filter((m) => m.role !== "observer");
  const myName = members.find((m) => m.user_id === userId)?.profiles?.display_name;
  const base = `/campaigns/${campaign.id}`;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="page-hero hero-bleed space-y-2 pb-2">
        <Link href="/campaigns" className="nav-link text-[0.95rem] text-muted hover:text-foreground">{t("← All campaigns")}</Link>
        <p className="eyebrow text-sm sm:text-base">
          {isGm ? t("Player side · you are the GM") : isObserver ? t("Observer · read only") : myName ? t("Welcome back, {name}", { name: myName }) : t("You are a player")}
        </p>
        <h1 className="text-[clamp(2.2rem,8vw,4rem)] font-bold leading-none">{campaign.name}</h1>
        {campaign.description && <p className="text-muted">{campaign.description}</p>}
      </section>

      <form role="search" action={`${base}/search`}>
        <label className="relative block">
          <span className="sr-only">{t("Search the campaign")}</span>
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          <input className="input pl-11" type="search" name="q" placeholder={t("Search characters, quests, lore…")} />
        </label>
      </form>

      <nav aria-label={t("Campaign modules")}>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {tiles.map((m) => {
            const label = t(m.linkLabel?.(isGm) ?? m.tile?.label ?? m.name);
            if (m.id === "maps") {
              return (
                <li key={m.id}>
                  <MapsTile campaignId={campaign.id} className={TILE} />
                </li>
              );
            }
            if (m.tile?.highlight) {
              return (
                <li key={m.id}>
                  <Link href={`${base}/${m.path}`} className={HIGHLIGHT}>
                    <Icon name={m.tile.icon} className="h-10 w-10 sm:h-12 sm:w-12" />
                    <span className="font-sc text-lg tracking-[0.12em]">{label}</span>
                  </Link>
                </li>
              );
            }
            return (
              <li key={m.id}>
                <Link href={`${base}/${m.path}`} className={TILE}>
                  <Icon name={m.tile!.icon} className="h-10 w-10 text-accent sm:h-12 sm:w-12" />
                  <span className="font-sc text-lg tracking-[0.12em]">{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex flex-wrap gap-2">
        {isGm && (
          <Link href={`/gm/${campaign.id}`} className="btn-ghost inline-flex items-center gap-2 border-accent text-accent">
            <Icon name="crown" className="h-4 w-4" /> {t("GM side")}
          </Link>
        )}
        {links.map((m) => (
          <Link key={m.id} href={`${base}/${m.path}`} className="btn-ghost">
            {t(m.linkLabel?.(isGm) ?? m.name)}
          </Link>
        ))}
      </div>

      <div className="space-y-1 border-t border-line/10 pt-4 text-sm">
        <p>
          <span className="text-muted">{t("Party:")}</span>{" "}
          {party.map((m) => `${m.profiles?.display_name || t("Unknown")}${m.role === "gm" ? ` (${t("GM")})` : ""}`).join(", ")}
        </p>
        {isObserver && (
          <p className="text-muted">{t("You can look at everything here, including what is hidden from players, but not change it.")}</p>
        )}
      </div>
    </div>
  );
}

export default async function CampaignPage(props: PageProps<"/campaigns/[id]">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading campaign…")}</p>}>
      <CampaignContent {...props} />
    </Suspense>
  );
}
