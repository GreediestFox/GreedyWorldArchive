import Link from "next/link";
import { Suspense } from "react";
import { getT } from "@/i18n/server";
import { loadCampaign } from "@/lib/campaign";
import { modulesFor } from "@/modules";

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

// The campaign's home: a header with a button per module page, then each
// module's own section (its "panel"). The modules are listed in src/modules/index.ts.
async function CampaignContent({ params }: PageProps<"/campaigns/[id]">) {
  const { id } = await params;
  const t = await getT();
  const ctx = await loadCampaign(id, `/campaigns/${id}`);
  const { campaign, role, isGm, isObserver, members } = ctx;
  const mine = modulesFor(role);
  const links = mine.filter((m) => m.path);
  const panels = mine.filter((m) => m.Panel);
  const party = members.filter((m) => m.role !== "observer");

  return (
    <div className="space-y-10">
      <section className="page-hero -mx-5 -mt-10 space-y-3 px-5 pb-6 pt-10">
        <Link href="/campaigns" className="nav-link text-[0.95rem] text-muted hover:text-foreground">{t("← All campaigns")}</Link>
        <p className="eyebrow">
          {isGm ? t("Player side · you are the GM") : isObserver ? t("Observer · read only") : t("You are a player")}
        </p>
        <h1 className="text-[clamp(2.5rem,6vw,4.5rem)] font-bold leading-none">{campaign.name}</h1>
        {campaign.description && <p className="text-muted">{campaign.description}</p>}
        <nav className="flex flex-wrap gap-3 pt-1" aria-label={t("Campaign modules")}>
          {isGm && (
            <Link href={`/gm/${campaign.id}`} className="btn-ghost border-accent text-accent">
              {t("GM side")}
            </Link>
          )}
          {links.map((m) => (
            <Link key={m.id} href={`/campaigns/${campaign.id}/${m.path}`} className={m.primary ? "btn" : "btn-ghost"}>
              {t(m.linkLabel?.(isGm) ?? m.name)}
            </Link>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <span>
            {t("Party:")}{" "}
            {party.map((m) => `${m.profiles?.display_name || t("Unknown")}${m.role === "gm" ? ` (${t("GM")})` : ""}`).join(", ")}
          </span>
          {isGm && (
            <span className="text-muted">
              {t("Invite codes and members are on the")}{" "}
              <Link href={`/gm/${campaign.id}`} className="text-accent underline">{t("GM side")}</Link>.
            </span>
          )}
          {isObserver && (
            <span className="text-muted">{t("You can look at everything here, including what is hidden from players, but not change it.")}</span>
          )}
        </div>
      </section>

      {panels.map((m, i) => {
        const Panel = m.Panel!;
        return (
          <Suspense key={m.id} fallback={<p className="text-sm text-muted">{t("Loading {name}…", { name: t(m.name) === m.name ? m.name.toLowerCase() : t(m.name) })}</p>}>
            <Panel ctx={ctx} number={ROMAN[i] ?? String(i + 1)} />
          </Suspense>
        );
      })}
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
