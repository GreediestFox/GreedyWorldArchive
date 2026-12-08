import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getT } from "@/i18n/server";
import { loadCampaign } from "@/lib/campaign";
import { iconLinks, loadEntries } from "../data";
import { NewEntryForm } from "../new-entry-form";
import { PlaceholdersForm } from "../placeholders-form";
import { RuleCard } from "../rule-card";
import { KIND_SET, RULE_KINDS, type RuleKind } from "../types";

export const metadata: Metadata = { title: "Rules · Greedy World Archive" };

function many(v: string | string[] | undefined): string[] {
  return (Array.isArray(v) ? v : v ? [v] : []).map((s) => s.slice(0, 60)).filter(Boolean);
}

/**
 * The rules database, laid out like the recipe book of the wulpische Lande
 * site: big search, kind chips, a grid of square cards and tag filters.
 */
async function RulesList({ params, searchParams }: PageProps<"/campaigns/[id]/rules">) {
  const t = await getT();
  const { id } = await params;
  const sp = await searchParams;
  const base = `/campaigns/${id}/rules`;
  const q = (many(sp.q)[0] ?? "").trim().slice(0, 100);
  const kindIn = many(sp.kind)[0] as RuleKind | undefined;
  const kind = kindIn && KIND_SET.has(kindIn) ? kindIn : null;
  const tags = many(sp.tag);
  const sort = many(sp.sort)[0] === "kind" ? "kind" : "name";
  const { supabase, campaign, isGm, seesAll } = await loadCampaign(id, base);
  const { entries: all, missing } = await loadEntries(supabase, id);

  const visible = seesAll ? all : all.filter((e) => !e.hidden);
  const needle = q.toLocaleLowerCase("de");
  const matchText = (e: (typeof all)[number]) =>
    !needle || [e.name, e.ref, e.short_desc, ...e.tags].join(" ").toLocaleLowerCase("de").includes(needle);
  const byText = visible.filter(matchText);
  const byKind = byText.filter((e) => !kind || e.kind === kind);
  const shown = byKind
    .filter((e) => tags.every((tg) => e.tags.includes(tg)))
    .sort((a, b) => (sort === "kind" ? a.kind.localeCompare(b.kind) : 0) || a.name.localeCompare(b.name, "de"));
  const links = await iconLinks(supabase, shown);

  const allTags = [...new Set(visible.flatMap((e) => e.tags))].sort((a, b) => a.localeCompare(b, "de"));
  const tagCount = (tg: string) => byKind.filter((e) => e.tags.includes(tg) && tags.every((x) => x === tg || e.tags.includes(x))).length;

  const href = (p: { kind?: RuleKind | null; tags?: string[]; sort?: string }) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    const k = p.kind === undefined ? kind : p.kind;
    if (k) u.set("kind", k);
    for (const tg of p.tags ?? tags) u.append("tag", tg);
    const s = p.sort ?? sort;
    if (s !== "name") u.set("sort", s);
    return u.size ? `${base}?${u}` : base;
  };
  const kindLabel = (k: RuleKind) => t(RULE_KINDS.find((x) => x.kind === k)!.title);

  const filters = (
    <>
      <div className="mb-5">
        <h3 className="mb-1 font-sc text-[0.85rem] uppercase tracking-[0.1em] text-accent">{t("Kind")}</h3>
        {RULE_KINDS.map((k) => {
          const n = byText.filter((e) => e.kind === k.kind).length;
          const on = kind === k.kind;
          return (
            <Link key={k.kind} href={href({ kind: on ? null : k.kind })} className={`flex items-baseline gap-2 py-0.5 ${n ? "" : "opacity-45"} ${on ? "font-bold text-accent" : "hover:text-accent"}`} aria-current={on ? "true" : undefined}>
              <span className={`inline-block size-3 border ${on ? "border-crimson bg-crimson" : "border-line/40"}`} aria-hidden />
              <span className="min-w-0 flex-1">{t(k.plural)}</span>
              <em className="not-italic text-muted">{n}</em>
            </Link>
          );
        })}
      </div>
      {allTags.length > 0 && (
        <div>
          <h3 className="mb-1 font-sc text-[0.85rem] uppercase tracking-[0.1em] text-accent">
            {t("Tags")}
            {tags.length > 0 && <i className="ml-1.5 rounded-full bg-crimson px-1.5 text-[0.75rem] not-italic text-on-accent">{tags.length}</i>}
          </h3>
          {allTags.map((tg) => {
            const on = tags.includes(tg);
            const n = tagCount(tg);
            return (
              <Link key={tg} href={href({ tags: on ? tags.filter((x) => x !== tg) : [...tags, tg] })} className={`flex items-baseline gap-2 py-0.5 ${n || on ? "" : "opacity-45"} ${on ? "font-bold text-accent" : "hover:text-accent"}`} aria-current={on ? "true" : undefined}>
                <span className={`inline-block size-3 border ${on ? "border-crimson bg-crimson" : "border-line/40"}`} aria-hidden />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{tg}</span>
                <em className="not-italic text-muted">{n}</em>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );

  return (
    <div className="space-y-6">
      <section className="page-hero hero-bleed space-y-4 pb-8 text-center">
        <Link href={`/campaigns/${id}`} className="nav-link block text-left text-[0.95rem] text-muted hover:text-foreground">← {campaign.name}</Link>
        <p className="eyebrow">{t("Rules")}</p>
        <h1 className="text-[clamp(2.5rem,6vw,4.5rem)] font-bold leading-none">{t("Book of skills and things")}</h1>
        <form action={base} className="mx-auto flex max-w-xl gap-2">
          {kind && <input type="hidden" name="kind" value={kind} />}
          {tags.map((tg) => <input key={tg} type="hidden" name="tag" value={tg} />)}
          <label htmlFor="rules-q" className="sr-only">{t("Search")}</label>
          <input id="rules-q" name="q" defaultValue={q} className="input py-3 text-lg" placeholder={t("Search skills, abilities, items…")} />
          <button className="btn shrink-0 px-5">{t("Search")}</button>
        </form>
      </section>

      {missing && <p className="text-sm text-bad">{t("The database update 0012 has not been run yet.")}</p>}

      <nav className="flex flex-wrap gap-1.5" aria-label={t("Kind")}>
        <Link href={href({ kind: null })} className={`chip font-sc ${!kind ? "border-crimson bg-crimson text-on-accent" : "hover:border-crimson"}`}>{t("All")}</Link>
        {RULE_KINDS.map((k) => (
          <Link key={k.kind} href={href({ kind: kind === k.kind ? null : k.kind })} className={`chip font-sc ${kind === k.kind ? "border-crimson bg-crimson text-on-accent" : "hover:border-crimson"}`}>
            {t(k.plural)}
          </Link>
        ))}
      </nav>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/10 pb-2">
            <p className="font-sc text-muted">{t("{n} entries", { n: shown.length })}</p>
            <div className="flex items-center gap-2 font-sc text-sm text-muted">
              {t("Sort")}
              <Link href={href({ sort: "name" })} className={`chip ${sort === "name" ? "border-crimson text-accent" : ""}`}>{t("Name")}</Link>
              <Link href={href({ sort: "kind" })} className={`chip ${sort === "kind" ? "border-crimson text-accent" : ""}`}>{t("Kind")}</Link>
            </div>
          </div>
          {tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {tags.map((tg) => (
                <Link key={tg} href={href({ tags: tags.filter((x) => x !== tg) })} className="border border-crimson bg-crimson/20 px-2 font-sc text-sm hover:bg-crimson hover:text-on-accent">{tg} ×</Link>
              ))}
              <Link href={href({ tags: [] })} className="text-sm text-accent underline">{t("Clear")}</Link>
            </div>
          )}
          <details className="lg:hidden">
            <summary className="btn-ghost cursor-pointer">{t("Filter")}</summary>
            <div className="mt-3 border border-line/10 bg-panel-2 p-4">{filters}</div>
          </details>
          {shown.length === 0 ? (
            <p className="text-muted">{all.length ? t("Nothing matches.") : isGm ? t("No entries yet. Make the first one.") : t("Nothing here yet.")}</p>
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] sm:gap-4">
              {shown.map((e) => (
                <li key={e.id} className="min-w-0">
                  <RuleCard entry={e} iconUrl={e.icon_path ? links[e.icon_path] ?? null : null} kindLabel={kindLabel(e.kind)} href={`${base}/${e.id}`} dim={e.hidden} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside className="hidden space-y-6 lg:block lg:sticky lg:top-20">
          {isGm && (
            <div className="border border-line/10 bg-panel-2 p-4">
              <h2 className="mb-2 font-sc text-lg tracking-wider text-muted">{t("New entry")}</h2>
              <NewEntryForm campaignId={id} kind={kind ?? "skill"} />
              <div className="mt-4"><PlaceholdersForm campaignId={id} /></div>
            </div>
          )}
          <div className="max-h-[calc(100vh-8rem)] overflow-auto border border-line/10 bg-panel-2 p-4">
            <h2 className="mb-3 font-sc text-lg tracking-wider text-muted">{t("Browse")}</h2>
            {filters}
          </div>
        </aside>
        {isGm && (
          <div className="border border-line/10 bg-panel-2 p-4 lg:hidden">
            <h2 className="mb-2 font-sc text-lg tracking-wider text-muted">{t("New entry")}</h2>
            <NewEntryForm campaignId={id} kind={kind ?? "skill"} />
            <div className="mt-4"><PlaceholdersForm campaignId={id} /></div>
          </div>
        )}
      </div>
    </div>
  );
}

export default async function RulesPage(props: PageProps<"/campaigns/[id]/rules">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <RulesList {...props} />
    </Suspense>
  );
}
