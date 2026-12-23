import Link from "next/link";
import { Suspense } from "react";
import type { Creature } from "@/modules/bestiary/statblock";
import { ListSwitch } from "@/components/list-switch";
import { Wide } from "@/components/wiki-cells";
import { listView } from "@/lib/list-view";
import { signedLinks } from "@/lib/signed-links";
import { loadCampaign } from "@/lib/campaign";
import { CreatureTable } from "../creature-table";
import { CreatureToken } from "../stat-block";
import { getT } from "@/i18n/server";

function one(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

async function Bestiary({ params, searchParams }: PageProps<"/campaigns/[id]/bestiary">) {
  const t = await getT();
  const { id } = await params;
  const sp = await searchParams;
  const q = one(sp.q).trim().slice(0, 100);
  const role = one(sp.role) === "npc" ? "npc" : one(sp.role) === "enemy" ? "enemy" : "all";
  const base = `/campaigns/${id}/bestiary`;
  const { supabase, campaign, isGm, isObserver, seesAll } = await loadCampaign(id, base);

  const view = await listView();
  const { data } = await supabase.from("creatures").select("*").eq("campaign_id", id).order("name").returns<Creature[]>();
  const all = data ?? [];
  const needle = q.toLowerCase();
  const shown = all.filter(
    (c) =>
      (role === "all" || c.role === role) &&
      (!needle || [c.name, c.creature_type, c.challenge, ...(c.tags ?? [])].join(" ").toLowerCase().includes(needle)),
  );

  const pictures = shown.map((c) => c.token_image_path).filter((p): p is string => !!p);
  const links = await signedLinks(supabase, pictures);

  const href = (r: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (r !== "all") p.set("role", r);
    return p.size ? `${base}?${p}` : base;
  };
  const count = (r: "enemy" | "npc") => all.filter((c) => c.role === r).length;

  return (
    <div className="space-y-8">
      <section className="page-hero hero-bleed space-y-3 pb-6">
        <Link href={`/campaigns/${id}`} className="nav-link text-[0.95rem] text-muted hover:text-foreground">
          ← {campaign.name}
        </Link>
        <p className="eyebrow">{t("Bestiary")}</p>
        <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{t("Enemies and NPCs")}</h1>
        <p className="text-muted">
          {isObserver
            ? t("Every sheet in the bestiary, shared or not. You are observing, so nothing can be changed here.")
            : isGm
            ? t("Stat blocks and tokens for everything your players might meet. Only you see them unless you share a sheet.")
            : t("The sheets your GM has shared with the party.")}
        </p>
        {isGm && (
          <div className="pt-1">
            <Link href={`${base}/new`} className="btn">{t("New creature or import a PDF")}</Link>
          </div>
        )}
      </section>

      <form className="flex flex-wrap items-end gap-3" action={base}>
        {role !== "all" && <input type="hidden" name="role" value={role} />}
        <div className="min-w-56 flex-1">
          <label htmlFor="bestiary-q" className="label">{t("Search")}</label>
          <input id="bestiary-q" name="q" defaultValue={q} className="input" placeholder={t("Name, type, CR or tag")} />
        </div>
        <button className="btn-ghost">{t("Search")}</button>
        <nav className="flex gap-1" aria-label={t("Show")}>
          {([["all", t("All ({n})", { n: all.length })], ["enemy", t("Enemies ({n})", { n: count("enemy") })], ["npc", t("NPCs ({n})", { n: count("npc") })]] as const).map(([r, label]) => (
            <Link key={r} href={href(r)} className={`btn-ghost ${role === r ? "bg-crimson text-on-accent" : ""}`} aria-current={role === r ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </nav>
      </form>

      {shown.length > 0 && <ListSwitch view={view} />}
      {shown.length === 0 ? (
        <p className="text-muted">{all.length ? t("Nothing matches.") : isGm ? t("No creatures yet. Create one or import a PDF.") : t("Nothing shared yet.")}</p>
      ) : view === "table" ? (
        <Wide><CreatureTable rows={shown} campaignId={id} links={links} seesAll={seesAll} label={t("Enemies and NPCs")} showRole={role === "all"} /></Wide>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((c) => (
            <li key={c.id}>
              <Link href={`${base}/${c.id}`} className="card flex items-center gap-4">
                <CreatureToken sheet={c} imageUrl={c.token_image_path ? links.get(c.token_image_path) : null} size={56} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-head text-xl font-bold">{c.name}</span>
                  <span className="block truncate text-sm text-muted">
                    {[t(c.size), c.creature_type].filter(Boolean).join(" ") || (c.role === "npc" ? t("NPC") : t("Enemy"))}
                  </span>
                  <span className="mt-1 flex flex-wrap gap-1.5 text-[0.8rem]">
                    <span className="chip text-muted">{t("AC")} {c.armor_class}</span>
                    <span className="chip text-muted">{t("HP")} {c.hp_max}</span>
                    {c.challenge && <span className="chip text-muted">{t("CR")} {c.challenge.split(" ")[0]}</span>}
                    <span className={`chip ${c.role === "npc" ? "text-[#4fb3d9]" : "text-accent"}`}>{c.role === "npc" ? t("NPC") : t("Enemy")}</span>
                    {seesAll && c.visible_to_players && <span className="chip border-good/40 text-good">{t("Shared")}</span>}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function BestiaryPage(props: PageProps<"/campaigns/[id]/bestiary">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Opening the bestiary…")}</p>}>
      <Bestiary {...props} />
    </Suspense>
  );
}
