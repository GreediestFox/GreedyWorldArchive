import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { ListSwitch } from "@/components/list-switch";
import { nameCell, val, Wide } from "@/components/wiki-cells";
import { WikiTable } from "@/components/wiki-table";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { loadCampaign } from "@/lib/campaign";
import { listView } from "@/lib/list-view";
import { iconLinks, loadEntries } from "../data";
import { PlaceholdersForm } from "../placeholders-form";
import { QuickCreate } from "../quick-create";
import { RulesTable } from "../rules-table";
import { CHOICE_LABELS, KIND_FIELDS, KIND_SET, RULE_KINDS, type RuleEntry, type RuleKind } from "../types";
import { isView, RuleEntries, VIEW_COOKIE, type RuleView } from "../views";
import { ViewSwitch } from "../view-switch";

export const metadata: Metadata = { title: "Rules · Greedy World Archive" };

function many(v: string | string[] | undefined): string[] {
  return (Array.isArray(v) ? v : v ? [v] : []).map((s) => s.slice(0, 60)).filter(Boolean);
}

/** A folder's own values with few different values become filters (damage type, skill used, slot…). */
const FACET_MAX = 20;

function Box({ on, children, to, n, testId }: { on: boolean; children: React.ReactNode; to: string; n?: number; testId?: string }) {
  return (
    <Link href={to} className={`flex items-baseline gap-2 py-0.5 ${n === 0 && !on ? "opacity-45" : ""} ${on ? "font-bold text-accent" : "hover:text-accent"}`} aria-current={on ? "true" : undefined} data-testid={testId}>
      <span className={`inline-block size-3 shrink-0 border ${on ? "border-crimson bg-crimson" : "border-line/40"}`} aria-hidden />
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{children}</span>
      {n !== undefined && <em className="not-italic text-muted">{n}</em>}
    </Link>
  );
}

function H({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-1 font-sc text-[0.85rem] uppercase text-accent">{children}</h3>;
}

/**
 * The rules database, laid out like the recipe book of the wulpische Lande
 * site. The start page shows one folder per kind (weapons, armour, skills…);
 * a folder shows only its own entries, with filters, sorting, grouping and
 * five views (cards, pictures only, small pictures, bigger text, name list).
 */
async function RulesList({ params, searchParams }: PageProps<"/campaigns/[id]/rules">) {
  const t = await getT();
  const { id } = await params;
  const sp = await searchParams;
  const base = `/campaigns/${id}/rules`;
  const q = (many(sp.q)[0] ?? "").trim().slice(0, 100);
  const kindIn = many(sp.kind)[0];
  const kind = kindIn && KIND_SET.has(kindIn as RuleKind) ? (kindIn as RuleKind) : null;
  const allKinds = kindIn === "all";
  const tags = many(sp.tag);
  const vis = many(sp.vis)[0] ?? "";
  const pic = many(sp.pic)[0] ?? "";
  const bonus = many(sp.bonus)[0] === "1";
  const dir = many(sp.dir)[0] === "desc" ? "desc" : "asc";
  const group = many(sp.group)[0] ?? "";
  const facets: Record<string, string> = {};
  for (const [k, v] of Object.entries(sp)) if (k.startsWith("f_") && kind && KIND_FIELDS[kind].some((f) => `f_${f.key}` === k)) facets[k.slice(2)] = many(v)[0] ?? "";
  const cookieView = (await cookies()).get(VIEW_COOKIE)?.value;
  const view: RuleView = isView(cookieView) ? cookieView : "cards";

  // Tables by default; "tiles" keeps the five older views.
  const list = await listView();

  const { supabase } = await requireUser(base);
  const [{ campaign, isGm, seesAll }, { entries: all, missing }] = await Promise.all([loadCampaign(id, base), loadEntries(supabase, id)]);
  const visible = seesAll ? all : all.filter((e) => !e.hidden);
  const kindLabel = (k: RuleKind) => t(RULE_KINDS.find((x) => x.kind === k)!.title);
  const kindPlural = (k: RuleKind) => t(RULE_KINDS.find((x) => x.kind === k)!.plural);
  // Players open the weapons as the wiki-style overview; the folder with its filters is linked there.
  const folderHref = (k: RuleKind) => (k === "weapon" && !isGm ? `/campaigns/${id}/weapons` : `${base}?kind=${k}`);
  const allTags = [...new Set(visible.flatMap((e) => e.tags))].sort((a, b) => a.localeCompare(b, "de"));
  const refOptions: Partial<Record<RuleKind, string[]>> = {};
  for (const e of all) (refOptions[e.kind] ??= []).push(e.ref || e.name);

  const gmPanel = isGm && (
    <div className="border border-line/10 bg-panel-2 p-4">
      <h2 className="mb-2 font-sc text-lg text-muted">
        {kind ? t("New in {folder}", { folder: kindPlural(kind) }) : t("New entry")}
      </h2>
      <QuickCreate campaignId={id} kind={kind ?? "skill"} refOptions={refOptions} allTags={allTags} folderTag={tags} />
      {!kind && <div className="mt-4"><PlaceholdersForm campaignId={id} /></div>}
    </div>
  );

  const searchForm = (
    <form action={base} className="mx-auto flex max-w-xl gap-2">
      {(kind || allKinds) && <input type="hidden" name="kind" value={kind ?? "all"} />}
      {tags.map((tg) => <input key={tg} type="hidden" name="tag" value={tg} />)}
      <label htmlFor="rules-q" className="sr-only">{t("Search")}</label>
      <input id="rules-q" name="q" defaultValue={q} className="input py-3 text-lg" placeholder={kind ? t("Search in {folder}…", { folder: kindPlural(kind) }) : t("Search skills, abilities, items…")} />
      <button className="btn shrink-0 px-5">{t("Search")}</button>
    </form>
  );

  const hero = (
    <section className="page-hero hero-bleed space-y-4 pb-8 text-center">
      <Link href={`/campaigns/${id}`} className="nav-link block text-left text-[0.95rem] text-muted hover:text-foreground">← {campaign.name}</Link>
      <p className="eyebrow">{kind || allKinds ? <Link href={base} className="hover:underline">{t("Book of skills and things")}</Link> : t("Rules")}</p>
      <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{kind ? kindPlural(kind) : allKinds ? t("All entries") : t("Book of skills and things")}</h1>
      {searchForm}
      {kind === "weapon" && <Link href={`/campaigns/${id}/weapons`} className="btn-ghost inline-block">{t("Weapons overview")}</Link>}
    </section>
  );

  // Folder tabs: the other folders stay one click away.
  const folderTabs = (
    <nav className="flex flex-wrap gap-1.5" aria-label={t("Folders")} data-testid="folder-tabs">
      <Link href={base} className="chip font-sc hover:border-crimson">📁 {t("Folders")}</Link>
      <Link href={`${base}?kind=all`} className={`chip font-sc ${allKinds ? "border-crimson bg-crimson text-on-accent" : "hover:border-crimson"}`}>{t("All")}</Link>
      {RULE_KINDS.map((k) => {
        const n = visible.filter((e) => e.kind === k.kind).length;
        return (
          <Link key={k.kind} href={folderHref(k.kind)} className={`chip gap-1 font-sc ${kind === k.kind ? "border-crimson bg-crimson text-on-accent" : n ? "hover:border-crimson" : "opacity-50 hover:border-crimson"}`} aria-current={kind === k.kind ? "page" : undefined}>
            {t(k.plural)} <small className="opacity-70">{n}</small>
          </Link>
        );
      })}
    </nav>
  );

  // --- start page: one folder per kind ---------------------------------
  if (!kind && !allKinds && !q && !tags.length) {
    const links = await iconLinks(supabase, RULE_KINDS.flatMap((k) => visible.filter((e) => e.kind === k.kind && e.icon_path).slice(0, 4)));
    return (
      <div className="space-y-6">
        {hero}
        {missing && <p className="text-sm text-bad">{t("The database update 0012 has not been run yet.")}</p>}
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="min-w-0 space-y-4">
          <ListSwitch view={list} />
          {list === "table" ? (
            <WikiTable
              testId="folders"
              label={t("Folders")}
              cols={[
                { key: "name", label: t("Folder"), kind: "name" },
                { key: "image", label: t("Picture"), kind: "pic" },
                { key: "n", label: t("Entries") },
                { key: "desc", label: t("Description"), kind: "text" },
              ]}
              rows={[
                ...RULE_KINDS.map((k) => {
                  const inside = visible.filter((e) => e.kind === k.kind);
                  const pics = inside.filter((e) => e.icon_path && links[e.icon_path]).slice(0, 4);
                  return {
                    id: k.kind,
                    dim: !inside.length,
                    cells: {
                      name: nameCell(t(k.plural), folderHref(k.kind)),
                      image: {
                        v: pics.length ? 1 : null,
                        show: (
                          <Link href={folderHref(k.kind)} tabIndex={-1} aria-hidden className={`mx-auto grid size-28 gap-1 ${pics.length > 1 ? "grid-cols-2 grid-rows-2" : ""}`}>
                            {pics.map((e) => (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img key={e.id} src={links[e.icon_path!]} alt="" loading="lazy" className="size-full min-h-0 object-contain" />
                            ))}
                          </Link>
                        ),
                      },
                      n: val(inside.length),
                      desc: val(t(k.hint)),
                    },
                  };
                }),
                { id: "all", cells: { name: nameCell(t("All entries"), `${base}?kind=all`), n: val(visible.length) } },
              ]}
            />
          ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-4 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))]" data-testid="folders">
            {RULE_KINDS.map((k) => {
              const list = visible.filter((e) => e.kind === k.kind);
              const pics = list.filter((e) => e.icon_path && links[e.icon_path]).slice(0, 4);
              return (
                <li key={k.kind}>
                  <Link href={folderHref(k.kind)} className={`group block border border-line/10 border-t-[3px] border-t-crimson bg-panel transition hover:-translate-y-[3px] hover:border-crimson hover:shadow-[0_10px_30px_-14px_var(--glow)] ${list.length ? "" : "opacity-60"}`} data-testid={`folder-${k.kind}`}>
                    <span className="rules-thumb grid aspect-[4/3] grid-cols-2 grid-rows-2 gap-1 p-2">
                      {pics.length ? (
                        pics.map((e) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={e.id} src={links[e.icon_path!]} alt="" loading="lazy" className={`size-full object-contain ${pics.length === 1 ? "col-span-2 row-span-2" : ""}`} />
                        ))
                      ) : (
                        <span className="col-span-2 row-span-2 grid place-items-center font-head text-6xl text-muted/50" aria-hidden>{t(k.plural).slice(0, 1)}</span>
                      )}
                    </span>
                    <span className="flex items-baseline gap-2 px-3 pb-1 pt-2">
                      <b className="min-w-0 flex-1 font-head text-2xl leading-tight">📁 {t(k.plural)}</b>
                      <em className="font-sc not-italic text-muted">{list.length}</em>
                    </span>
                    <small className="line-clamp-2 hidden px-3 pb-3 text-[0.85rem] text-muted sm:block">{t(k.hint)}</small>
                  </Link>
                </li>
              );
            })}
            <li>
              <Link href={`${base}?kind=all`} className="grid h-full min-h-40 place-items-center border border-dashed border-line/30 bg-panel/50 p-4 text-center font-head text-2xl transition hover:border-crimson hover:text-accent" data-testid="folder-all">
                <span>{t("All entries")}<small className="block font-sc text-base text-muted">{visible.length}</small></span>
              </Link>
            </li>
          </ul>
          )}
          </div>
          <aside className="space-y-6 lg:sticky lg:top-20">{gmPanel}</aside>
        </div>
      </div>
    );
  }

  // --- a folder (or all, or a search) -----------------------------------
  const needle = q.toLocaleLowerCase("de");
  const matchText = (e: RuleEntry) => !needle || [e.name, e.ref, e.short_desc, ...e.tags, ...Object.values(e.data).map(String)].join(" ").toLocaleLowerCase("de").includes(needle);
  const byText = visible.filter(matchText);
  const byKind = byText.filter((e) => !kind || e.kind === kind);
  const passOthers = (e: RuleEntry, skip?: string) =>
    (skip === "vis" || !vis || (vis === "hidden" ? e.hidden : !e.hidden)) &&
    (skip === "pic" || !pic || (pic === "yes" ? !!e.icon_path : !e.icon_path)) &&
    (skip === "bonus" || !bonus || e.effects.length > 0) &&
    Object.entries(facets).every(([k, v]) => skip === `f_${k}` || !v || String(e.data[k] ?? "") === v);
  const filtered = byKind.filter((e) => tags.every((tg) => e.tags.includes(tg)) && passOthers(e));

  // Sorting: name, newest, last changed, and the folder's numbers.
  const numFields = kind ? KIND_FIELDS[kind].filter((f) => f.type === "number") : [];
  const sortOpts: { key: string; label: string }[] = [
    { key: "name", label: t("Name") },
    ...(kind ? [] : [{ key: "kind", label: t("Kind") }]),
    ...(kind === "skill" || kind === "attribute" ? [{ key: "max", label: t("Maximum") }] : []),
    ...numFields.map((f) => ({ key: `d_${f.key}`, label: t(f.label) })),
    { key: "new", label: t("Newest") },
    { key: "changed", label: t("Last changed") },
  ];
  const sortIn = many(sp.sort)[0] ?? "name";
  const sort = sortOpts.some((o) => o.key === sortIn) ? sortIn : "name";
  const num = (v: unknown) => (v === undefined || v === null || v === "" ? -Infinity : Number(v));
  const cmp = (a: RuleEntry, b: RuleEntry): number => {
    if (sort === "kind") return a.kind.localeCompare(b.kind);
    if (sort === "max") return num(a.max_value) - num(b.max_value);
    if (sort.startsWith("d_")) return num(a.data[sort.slice(2)]) - num(b.data[sort.slice(2)]);
    if (sort === "new") return a.created_at.localeCompare(b.created_at);
    if (sort === "changed") return a.updated_at.localeCompare(b.updated_at);
    return 0;
  };
  const byName = (a: RuleEntry, b: RuleEntry) => a.name.localeCompare(b.name, "de");
  const shown = [...filtered].sort((a, b) => (dir === "desc" ? -1 : 1) * (cmp(a, b) || byName(a, b)));
  const links = await iconLinks(supabase, shown);

  // Facets: the folder's own values with a short list of different values.
  const facetFields = kind
    ? KIND_FIELDS[kind]
        .filter((f) => f.type !== "number")
        .map((f) => ({ f, values: [...new Set(byKind.map((e) => String(e.data[f.key] ?? "")).filter(Boolean))].sort((a, b) => a.localeCompare(b, "de")) }))
        // Free text (damage dice, range) only when entries share values; picks always.
        .filter((x) => x.values.length > 0 && x.values.length <= FACET_MAX && (x.f.type !== "text" || x.values.length <= Math.max(1, byKind.length / 2)))
    : [];

  // Grouping: by tag, by kind, or by one of the folder's values.
  const groupOpts: { key: string; label: string }[] = [
    { key: "", label: t("None") },
    { key: "tag", label: t("Tags") },
    ...(kind ? [] : [{ key: "kind", label: t("Kind") }]),
    ...facetFields.map(({ f }) => ({ key: `f_${f.key}`, label: t(f.label) })),
  ];
  const groupBy = groupOpts.some((o) => o.key === group) ? group : "";
  let groups: { title: string; entries: RuleEntry[] }[] = [{ title: "", entries: shown }];
  if (groupBy === "tag") {
    const tagsHere = [...new Set(shown.flatMap((e) => e.tags))].sort((a, b) => a.localeCompare(b, "de"));
    groups = [...tagsHere.map((tg) => ({ title: `🏷 ${tg}`, entries: shown.filter((e) => e.tags.includes(tg)) })), { title: t("Without tag"), entries: shown.filter((e) => !e.tags.length) }];
  } else if (groupBy === "kind") {
    groups = RULE_KINDS.map((k) => ({ title: t(k.plural), entries: shown.filter((e) => e.kind === k.kind) }));
  } else if (groupBy.startsWith("f_")) {
    const key = groupBy.slice(2);
    const vals = [...new Set(shown.map((e) => String(e.data[key] ?? "")))].sort((a, b) => (a ? b ? a.localeCompare(b, "de") : -1 : 1));
    const fld = kind ? KIND_FIELDS[kind].find((f) => f.key === key) : undefined;
    groups = vals.map((v) => ({ title: v ? (fld?.type === "choice" ? t(CHOICE_LABELS[v] ?? v) : v) : "—", entries: shown.filter((e) => String(e.data[key] ?? "") === v) }));
  }
  groups = groups.filter((g) => g.entries.length);

  type Href = { tags?: string[]; sort?: string; dir?: string; group?: string; vis?: string; pic?: string; bonus?: boolean; facets?: Record<string, string> };
  const href = (p: Href) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    u.set("kind", kind ?? "all");
    for (const tg of p.tags ?? tags) u.append("tag", tg);
    const s = p.sort ?? sort;
    if (s !== "name") u.set("sort", s);
    if ((p.dir ?? dir) === "desc") u.set("dir", "desc");
    const g = p.group ?? groupBy;
    if (g) u.set("group", g);
    const vv = p.vis ?? vis;
    if (vv) u.set("vis", vv);
    const pp = p.pic ?? pic;
    if (pp) u.set("pic", pp);
    if (p.bonus ?? bonus) u.set("bonus", "1");
    for (const [k, v] of Object.entries(p.facets ?? facets)) if (v) u.set(`f_${k}`, v);
    return `${base}?${u}`;
  };
  const anyFilter = tags.length > 0 || !!vis || !!pic || bonus || Object.values(facets).some(Boolean);

  const base2 = byKind.filter((e) => tags.every((tg) => e.tags.includes(tg)));
  const tagsHere = [...new Set(byKind.flatMap((e) => e.tags))].sort((a, b) => a.localeCompare(b, "de"));

  const filters = (
    <div className="space-y-5" data-testid="filters">
      {!kind && (
        <div>
          <H>{t("Folders")}</H>
          {RULE_KINDS.map((k) => (
            <Box key={k.kind} on={false} to={`${base}?kind=${k.kind}${q ? `&q=${encodeURIComponent(q)}` : ""}`} n={byText.filter((e) => e.kind === k.kind).length}>📁 {t(k.plural)}</Box>
          ))}
        </div>
      )}
      {facetFields.map(({ f, values }) => (
        <div key={f.key} data-testid={`facet-${f.key}`}>
          <H>{t(f.label)}</H>
          {values.map((v) => {
            const on = facets[f.key] === v;
            const n = base2.filter((e) => passOthers(e, `f_${f.key}`) && String(e.data[f.key] ?? "") === v).length;
            return <Box key={v} on={on} n={n} to={href({ facets: { ...facets, [f.key]: on ? "" : v } })}>{f.type === "choice" ? t(CHOICE_LABELS[v] ?? v) : v}</Box>;
          })}
        </div>
      ))}
      {tagsHere.length > 0 && (
        <div>
          <H>
            {t("Tags")}
            {tags.length > 0 && <i className="ml-1.5 rounded-full bg-crimson px-1.5 text-[0.75rem] not-italic text-on-accent">{tags.length}</i>}
          </H>
          {tagsHere.map((tg) => {
            const on = tags.includes(tg);
            const n = byKind.filter((e) => passOthers(e) && e.tags.includes(tg) && tags.every((x) => x === tg || e.tags.includes(x))).length;
            return <Box key={tg} on={on} n={n} to={href({ tags: on ? tags.filter((x) => x !== tg) : [...tags, tg] })}>{tg}</Box>;
          })}
        </div>
      )}
      <div>
        <H>{t("Picture")}</H>
        <Box on={pic === "yes"} to={href({ pic: pic === "yes" ? "" : "yes" })} n={base2.filter((e) => passOthers(e, "pic") && !!e.icon_path).length}>{t("With picture")}</Box>
        <Box on={pic === "no"} to={href({ pic: pic === "no" ? "" : "no" })} n={base2.filter((e) => passOthers(e, "pic") && !e.icon_path).length}>{t("Without picture")}</Box>
      </div>
      <div>
        <H>{t("Effects")}</H>
        <Box on={bonus} to={href({ bonus: !bonus })} n={base2.filter((e) => passOthers(e, "bonus") && e.effects.length > 0).length} testId="filter-bonus">{t("With bonuses or penalties")}</Box>
      </div>
      {seesAll && (
        <div>
          <H>{t("Players see it")}</H>
          <Box on={vis === "shown"} to={href({ vis: vis === "shown" ? "" : "shown" })} n={base2.filter((e) => passOthers(e, "vis") && !e.hidden).length}>{t("On the players' list")}</Box>
          <Box on={vis === "hidden"} to={href({ vis: vis === "hidden" ? "" : "hidden" })} n={base2.filter((e) => passOthers(e, "vis") && e.hidden).length}>{t("Left off the players' list")}</Box>
        </div>
      )}
    </div>
  );

  const table = list === "table";
  // The tables need the whole width, so what stands beside the tiles folds away above them.
  const Frame = table ? Wide : "div";

  return (
    <div className="space-y-6">
      {hero}
      {missing && <p className="text-sm text-bad">{t("The database update 0012 has not been run yet.")}</p>}
      {folderTabs}

      <Frame className={table ? "" : "grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_17rem]"}>
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line/10 pb-2" data-testid="toolbar">
            <p className="mr-auto font-sc text-muted">{t("{n} entries", { n: shown.length })}</p>
            <ListSwitch view={list} />
            <div className="flex flex-wrap items-center gap-1 font-sc text-sm text-muted" data-testid="sort">
              {t("Sort")}
              {sortOpts.map((o) => (
                <Link key={o.key} href={href({ sort: o.key })} className={`chip ${sort === o.key ? "border-crimson text-accent" : ""}`}>{o.label}</Link>
              ))}
              <Link href={href({ dir: dir === "asc" ? "desc" : "asc" })} className="chip" title={dir === "asc" ? t("Ascending") : t("Descending")} aria-label={dir === "asc" ? t("Ascending") : t("Descending")} data-testid="sort-dir">{dir === "asc" ? "↑" : "↓"}</Link>
            </div>
            {groupOpts.length > 1 && (
              <div className="flex flex-wrap items-center gap-1 font-sc text-sm text-muted" data-testid="group">
                {t("Group")}
                {groupOpts.map((o) => (
                  <Link key={o.key || "none"} href={href({ group: o.key })} className={`chip ${groupBy === o.key ? "border-crimson text-accent" : ""}`}>{o.label}</Link>
                ))}
              </div>
            )}
            {!table && <ViewSwitch view={view} />}
          </div>
          {anyFilter && (
            <div className="flex flex-wrap items-center gap-1.5">
              {tags.map((tg) => (
                <Link key={tg} href={href({ tags: tags.filter((x) => x !== tg) })} className="border border-crimson bg-crimson/20 px-2 font-sc text-sm hover:bg-crimson hover:text-on-accent">{tg} ×</Link>
              ))}
              {Object.entries(facets).filter(([, v]) => v).map(([k, v]) => (
                <Link key={k} href={href({ facets: { ...facets, [k]: "" } })} className="border border-crimson bg-crimson/20 px-2 font-sc text-sm hover:bg-crimson hover:text-on-accent">{v} ×</Link>
              ))}
              <Link href={href({ tags: [], vis: "", pic: "", bonus: false, facets: {} })} className="text-sm text-accent underline">{t("Clear")}</Link>
            </div>
          )}
          {table && gmPanel && (
            <details data-testid="new-entry">
              <summary className="btn-ghost cursor-pointer">{kind ? t("New in {folder}", { folder: kindPlural(kind) }) : t("New entry")}</summary>
              <div className="mt-3 max-w-xl">{gmPanel}</div>
            </details>
          )}
          <details className={table ? "" : "lg:hidden"}>
            <summary className="btn-ghost cursor-pointer">{t("Filter")}</summary>
            <div className={`mt-3 border border-line/10 bg-panel-2 p-4 ${table ? "sm:columns-2 lg:columns-4 [&>div>div]:break-inside-avoid" : ""}`}>{filters}</div>
          </details>
          {shown.length === 0 ? (
            <p className="text-muted">{all.length ? t("Nothing matches.") : isGm ? t("No entries yet. Make the first one.") : t("Nothing here yet.")}</p>
          ) : (
            groups.map((g) => (
              <section key={g.title || "all"} className="space-y-2">
                {g.title && (
                  <h2 className="flex items-baseline gap-2 border-b border-line/10 pb-1 pt-2 font-head text-2xl">
                    {g.title} <small className="font-sc text-base text-muted">{g.entries.length}</small>
                  </h2>
                )}
                {table ? (
                  <RulesTable key={`${sort}-${dir}`} entries={g.entries} links={links} campaignId={id} folder={kind} isGm={isGm} label={g.title || (kind ? kindPlural(kind) : t("All entries"))} />
                ) : (
                <RuleEntries view={view} entries={g.entries} links={links} base={base} kindLabel={kindLabel} showKind={!kind} folder={kind} t={t} />
                )}
              </section>
            ))
          )}
        </div>

        {!table && <aside className="space-y-6 lg:sticky lg:top-20">
          {gmPanel}
          <div className="hidden max-h-[calc(100vh-8rem)] overflow-auto border border-line/10 bg-panel-2 p-4 lg:block">
            <h2 className="mb-3 font-sc text-lg text-muted">{t("Browse")}</h2>
            {filters}
          </div>
        </aside>}
      </Frame>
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
