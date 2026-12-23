import Link from "next/link";
import { Suspense } from "react";
import { ListSwitch } from "@/components/list-switch";
import { nameCell, photoCell, tagsCell, textCell, val, Wide } from "@/components/wiki-cells";
import { WikiTable } from "@/components/wiki-table";
import { VisibilityBadge } from "@/components/visibility-badge";
import { listView } from "@/lib/list-view";
import { UploadForm } from "@/modules/library/upload-form";
import { formatSize, previewOf } from "@/modules/library/files";
import { signedLinks } from "@/lib/signed-links";
import { FILE_KINDS, isFileKind, kindLabel, type CampaignFile, type FileKind } from "@/lib/types";
import { requireUser } from "@/lib/auth";
import { loadCampaign } from "@/lib/campaign";
import { getLang, getT } from "@/i18n/server";

type Filters = {
  q: string;
  kind: FileKind | "all";
  tag: string;
  show: "all" | "shared" | "hidden";
  sort: "new" | "old" | "title";
};

function one(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

function readFilters(sp: Record<string, string | string[] | undefined>): Filters {
  const kind = one(sp.kind);
  const show = one(sp.show);
  const sort = one(sp.sort);
  return {
    q: one(sp.q).trim().slice(0, 100),
    kind: isFileKind(kind) ? kind : "all",
    tag: one(sp.tag).trim(),
    show: show === "shared" || show === "hidden" ? show : "all",
    sort: sort === "old" || sort === "title" ? sort : "new",
  };
}

/** Builds a library link that keeps the current filters except the ones changed. */
function hrefWith(base: string, f: Filters, change: Partial<Filters>) {
  const next = { ...f, ...change };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.kind !== "all") params.set("kind", next.kind);
  if (next.tag) params.set("tag", next.tag);
  if (next.show !== "all") params.set("show", next.show);
  if (next.sort !== "new") params.set("sort", next.sort);
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

function matches(file: CampaignFile, f: Filters) {
  if (f.kind !== "all" && file.kind !== f.kind) return false;
  if (f.tag && !file.tags.some((t) => t.toLowerCase() === f.tag.toLowerCase())) return false;
  if (f.show === "shared" && !file.visible_to_players) return false;
  if (f.show === "hidden" && file.visible_to_players) return false;
  if (f.q) {
    const needle = f.q.toLowerCase();
    const hay = [file.title, file.description, ...file.tags].join(" ").toLowerCase();
    if (!hay.includes(needle)) return false;
  }
  return true;
}

const GLYPH: Record<string, string> = { text: "¶", pdf: "PDF", none: "?" };

async function Library({ params, searchParams }: PageProps<"/campaigns/[id]/library">) {
  const t = await getT();
  const { id } = await params;
  const base = `/campaigns/${id}/library`;
  const f = readFilters(await searchParams);
  const { supabase } = await requireUser(base);

  // A campaign's library is small enough to load whole and filter here;
  // Row Level Security already hides what players may not see.
  const [{ userId, campaign, isGm, isObserver, seesAll, nameOf }, { data, error }] = await Promise.all([
    loadCampaign(id, base),
    supabase.from("files").select("*").eq("campaign_id", id).returns<CampaignFile[]>(),
  ]);
  const all = (data ?? []).map((file) => ({ ...file, tags: file.tags ?? [], description: file.description ?? "" }));

  const shown = all.filter((file) => matches(file, f));
  shown.sort((a, b) =>
    f.sort === "title"
      ? a.title.localeCompare(b.title)
      : f.sort === "old"
        ? a.created_at.localeCompare(b.created_at)
        : b.created_at.localeCompare(a.created_at),
  );

  // Counts for the type tabs follow every filter except the type itself.
  const countFor = (kind: FileKind | "all") => all.filter((file) => matches(file, { ...f, kind })).length;

  // Every tag in the campaign, most used first.
  const tagCounts = new Map<string, { label: string; n: number }>();
  for (const file of all) {
    for (const t of file.tags) {
      const key = t.toLowerCase();
      const entry = tagCounts.get(key) ?? { label: t, n: 0 };
      entry.n += 1;
      tagCounts.set(key, entry);
    }
  }
  const tags = [...tagCounts.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));

  // Private bucket: short-lived signed links for the thumbnails on screen.
  const images = shown.filter((file) => previewOf(file.mime_type) === "image");
  const signed = await signedLinks(supabase, images.map((file) => file.storage_path));

  const view = await listView();
  const when = new Intl.DateTimeFormat((await getLang()) === "de" ? "de-DE" : "en-GB", { dateStyle: "medium" });
  const filtered = f.q || f.tag || f.kind !== "all" || f.show !== "all";

  return (
    <div className="space-y-8">
      <section className="page-hero hero-bleed space-y-3 pb-6">
        <Link href={`/campaigns/${id}`} className="nav-link text-[0.95rem] text-muted hover:text-foreground">
          ← {campaign.name}
        </Link>
        <p className="eyebrow">{t("The archive")}</p>
        <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{t("Library")}</h1>
        <p className="text-muted">
          {isObserver
            ? t("Everything in this campaign's archive, shared or not. You are observing, so nothing can be changed here.")
            : isGm
            ? t("Regional maps, battlemaps and lore for this campaign. Players only see what you share.")
            : t("Maps, battlemaps and lore your GM has shared, and the handouts the party uploaded.")}
        </p>
      </section>

      {!isObserver && (
      <details className="group" open={all.length === 0}>
        <summary className="btn-ghost cursor-pointer list-none">
          <span className="group-open:hidden">{t("+ Upload files")}</span>
          <span className="hidden group-open:inline">{t("− Close upload")}</span>
        </summary>
        <div className="mt-4">
          <UploadForm
            campaignId={id}
            isGm={isGm}
            defaultKind={f.kind !== "all" ? f.kind : undefined}
          />
        </div>
      </details>
      )}

      {error && <p className="text-bad">{t("Could not load files:")} {error.message}</p>}

      <nav className="flex flex-wrap gap-2" aria-label={t("File type")}>
        {([{ value: "all", label: "All" }, ...FILE_KINDS] as { value: FileKind | "all"; label: string }[]).map((k) => (
          <Link
            key={k.value}
            href={hrefWith(base, f, { kind: k.value })}
            className={`btn-ghost ${f.kind === k.value ? "!bg-crimson text-on-accent" : ""}`}
            aria-current={f.kind === k.value ? "page" : undefined}
          >
            {t(k.label)} <span className="ml-2 text-muted">{countFor(k.value)}</span>
          </Link>
        ))}
      </nav>

      <form action={base} className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
        {f.kind !== "all" && <input type="hidden" name="kind" value={f.kind} />}
        {f.tag && <input type="hidden" name="tag" value={f.tag} />}
        <div>
          <label className="label" htmlFor="q">{t("Search titles, notes and tags")}</label>
          <input className="input" id="q" name="q" defaultValue={f.q} placeholder={t("Northreach, tavern, dragon…")} />
        </div>
        {seesAll && (
          <div>
            <label className="label" htmlFor="show">{t("Visibility")}</label>
            <select className="input" id="show" name="show" defaultValue={f.show}>
              <option value="all">{t("All files")}</option>
              <option value="shared">{t("Shared with players")}</option>
              <option value="hidden">{t("GM only")}</option>
            </select>
          </div>
        )}
        <div>
          <label className="label" htmlFor="sort">{t("Order")}</label>
          <select className="input" id="sort" name="sort" defaultValue={f.sort}>
            <option value="new">{t("Newest first")}</option>
            <option value="old">{t("Oldest first")}</option>
            <option value="title">{t("By title")}</option>
          </select>
        </div>
        <button className="btn">{t("Search")}</button>
      </form>

      {tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="label mb-0 mr-1">{t("Tags")}</span>
          {tags.map((t) => {
            const active = f.tag.toLowerCase() === t.label.toLowerCase();
            return (
              <Link
                key={t.label}
                href={hrefWith(base, f, { tag: active ? "" : t.label })}
                className={`chip transition hover:border-crimson ${active ? "border-crimson bg-crimson text-on-accent" : "text-muted"}`}
              >
                {t.label} · {t.n}
              </Link>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-muted">
        <span>
          {shown.length} {t("of")} {all.length} {all.length === 1 ? t("file") : t("files")}
        </span>
        {filtered && (
          <Link href={base} className="nav-link text-accent">{t("Clear filters")}</Link>
        )}
      </div>

      {shown.length > 0 && <ListSwitch view={view} />}
      {shown.length === 0 ? (
        <p className="text-muted">{all.length === 0 ? t("The library is empty. Upload your first map or lore file above.") : t("Nothing matches these filters.")}</p>
      ) : view === "table" ? (
        <Wide>
          <WikiTable
            key={f.sort}
            label={t("Library")}
            cols={[
              { key: "title", label: t("Title"), kind: "name" },
              { key: "image", label: t("Picture"), kind: "widePic" },
              { key: "kind", label: t("Kind"), wrap: true },
              { key: "desc", label: t("Description"), kind: "text" },
              { key: "tags", label: t("Tags"), wrap: true },
              { key: "date", label: t("Uploaded"), wrap: true },
              { key: "visible", label: t("Visibility") },
            ]}
            rows={shown.map((file) => {
              const kind = previewOf(file.mime_type);
              const href = `${base}/${file.id}`;
              return {
                id: file.id,
                cells: {
                  title: nameCell(file.title, href),
                  image: photoCell(href, kind === "image" ? signed.get(file.storage_path) : null, GLYPH[kind] ?? "?"),
                  kind: val(t(kindLabel(file.kind)), <>{t(kindLabel(file.kind))}<small className="ml-1.5 whitespace-nowrap text-muted lg:ml-0 lg:block">{formatSize(file.size_bytes)}</small></>),
                  desc: textCell(file.description),
                  tags: tagsCell(file.tags),
                  date: val(file.created_at, <>{when.format(new Date(file.created_at))}<small className="ml-1.5 text-muted lg:ml-0 lg:block">{nameOf(file.uploaded_by)}</small></>),
                  visible: seesAll ? val(file.visible_to_players ? 0 : 1, <VisibilityBadge visible={file.visible_to_players} />) : undefined,
                },
              };
            })}
          />
        </Wide>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((file) => {
            const kind = previewOf(file.mime_type);
            const url = signed.get(file.storage_path);
            return (
              <li key={file.id}>
                <Link href={`${base}/${file.id}`} className="card block space-y-3 p-3">
                  {kind === "image" && url ? (
                    // Signed URLs change every hour, so next/image caching would not help.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt="" loading="lazy" className="aspect-video w-full bg-shade/40 object-cover" />
                  ) : (
                    <div className="flex aspect-video w-full items-center justify-center border border-line/10 bg-shade/40 font-head text-5xl text-crimson">
                      {GLYPH[kind] ?? "?"}
                    </div>
                  )}
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-head text-lg font-bold leading-tight">{file.title}</span>
                      <span className="chip shrink-0 text-muted">{t(kindLabel(file.kind))}</span>
                    </div>
                    {file.description && <p className="line-clamp-2 text-sm text-muted">{file.description}</p>}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      {seesAll && (
                        <span className={`chip ${file.visible_to_players ? "border-good/40 text-good" : ""}`}>
                          {file.visible_to_players ? t("Shared") : t("GM only")}
                        </span>
                      )}
                      {file.tags.map((t) => (
                        <span key={t} className="chip">{t}</span>
                      ))}
                      <span className="ml-auto">
                        {formatSize(file.size_bytes)}
                        {file.uploaded_by !== userId && ` · ${nameOf(file.uploaded_by)}`}
                      </span>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default async function LibraryPage(props: PageProps<"/campaigns/[id]/library">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Opening the library…")}</p>}>
      <Library {...props} />
    </Suspense>
  );
}
