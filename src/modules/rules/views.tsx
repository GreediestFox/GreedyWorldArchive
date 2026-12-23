import Link from "next/link";
import { RuleCard } from "./rule-card";
import { CHOICE_LABELS, KIND_FIELDS, type RuleEntry, type RuleKind } from "./types";

// The five ways the rules book can show its entries. The GM picks one with
// the view buttons; it is kept per browser in the gwa-rules-view cookie.

export const RULE_VIEWS = ["cards", "pics", "small", "text", "list"] as const;
export type RuleView = (typeof RULE_VIEWS)[number];
export const VIEW_COOKIE = "gwa-rules-view";

export const isView = (v: unknown): v is RuleView => RULE_VIEWS.includes(v as RuleView);

type Props = {
  view: RuleView;
  entries: RuleEntry[];
  links: Record<string, string>;
  base: string;
  kindLabel: (k: RuleKind) => string;
  /** Show the kind on each entry (off inside one folder). */
  showKind: boolean;
  /** The folder's kind: its own values become columns in the list. */
  folder: RuleKind | null;
  t: (s: string, v?: Record<string, string | number>) => string;
};

const iconOf = (e: RuleEntry, links: Record<string, string>) => (e.icon_path ? links[e.icon_path] ?? null : null);

/** The entry's own values in one short line: "Schaden 2W6 · Ballistisch · Gewicht 3". */
export function keyValues(e: RuleEntry, t: Props["t"]): string {
  const out: string[] = [];
  if ((e.kind === "skill" || e.kind === "attribute") && e.max_value !== null) out.push(`${t("Maximum")} ${e.max_value}`);
  for (const f of KIND_FIELDS[e.kind]) {
    const v = e.data[f.key];
    if (v === undefined || v === "") continue;
    out.push(f.type === "ref" ? String(v) : `${t(f.label)} ${f.type === "choice" ? t(CHOICE_LABELS[String(v)] ?? String(v)) : v}`);
  }
  return out.join(" · ");
}

function Thumb({ e, url, className }: { e: RuleEntry; url: string | null; className: string }) {
  return (
    <span className={`rules-thumb relative block shrink-0 border border-line/10 ${className}`}>
      {url ? (
        // Signed URL, changes every hour.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading="lazy" className="absolute inset-0 size-full object-contain p-0.5" />
      ) : (
        <span className="absolute inset-0 grid place-items-center font-head text-muted/70" aria-hidden>{e.name.slice(0, 1)}</span>
      )}
    </span>
  );
}

export function RuleEntries({ view, entries, links, base, kindLabel, showKind, folder, t }: Props) {
  const href = (e: RuleEntry) => `${base}/${e.id}`;
  const dim = (e: RuleEntry) => (e.hidden ? "opacity-60" : "");

  if (view === "cards") {
    return (
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] sm:gap-4" data-view="cards">
        {entries.map((e) => (
          <li key={e.id} className="min-w-0">
            <RuleCard entry={e} iconUrl={iconOf(e, links)} kindLabel={showKind ? kindLabel(e.kind) : ""} href={href(e)} dim={e.hidden} />
          </li>
        ))}
      </ul>
    );
  }

  if (view === "pics") {
    // Pictures only: the name shows on hover and for screen readers.
    return (
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2 sm:grid-cols-[repeat(auto-fill,minmax(7rem,1fr))]" data-view="pics">
        {entries.map((e) => (
          <li key={e.id} className={`min-w-0 ${dim(e)}`}>
            <Link href={href(e)} title={e.name} className="group relative block border border-line/10 bg-panel transition hover:-translate-y-0.5 hover:border-crimson" data-testid="rule-card">
              <Thumb e={e} url={iconOf(e, links)} className="aspect-square w-full border-0 text-4xl" />
              <span className="sr-only">{e.name}</span>
              <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-shade/85 px-1.5 py-0.5 text-center font-sc text-[0.8rem] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">{e.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  if (view === "small") {
    // Small pictures with the name beside: many entries at a glance.
    return (
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-1.5" data-view="small">
        {entries.map((e) => (
          <li key={e.id} className={`min-w-0 ${dim(e)}`}>
            <Link href={href(e)} className="flex items-center gap-2 border border-line/10 bg-panel p-1.5 pr-2 transition hover:border-crimson hover:text-accent" data-testid="rule-card">
              <Thumb e={e} url={iconOf(e, links)} className="size-10 text-xl" />
              <span className="min-w-0 flex-1">
                <b className="block truncate font-head leading-tight">{e.name}</b>
                {showKind && <small className="block truncate font-sc text-[0.75rem] text-muted">{kindLabel(e.kind)}</small>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  if (view === "text") {
    // Bigger text: name, description and values to read, the picture small.
    return (
      <ul className="grid gap-3 md:grid-cols-2" data-view="text">
        {entries.map((e) => {
          const vals = keyValues(e, t);
          return (
            <li key={e.id} className={`min-w-0 ${dim(e)}`}>
              <Link href={href(e)} className="flex h-full gap-3 border border-line/10 border-l-[3px] border-l-crimson bg-panel p-3 transition hover:border-crimson" data-testid="rule-card">
                <Thumb e={e} url={iconOf(e, links)} className="size-16 text-3xl" />
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <b className="font-head text-2xl leading-tight [overflow-wrap:anywhere]">{e.name}</b>
                    {showKind && <small className="font-sc text-[0.8rem] tracking-wide text-accent">{kindLabel(e.kind)}</small>}
                  </span>
                  {e.short_desc && <span className="block text-[1.1rem] leading-snug text-foreground/90">{e.short_desc}</span>}
                  {vals && <span className="block font-sc text-[0.9rem] text-muted">{vals}</span>}
                  {e.tags.length > 0 && <span className="block text-[0.85rem] text-muted">🏷 {e.tags.join(", ")}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    );
  }

  // Plain list: a table of names, with the folder's own values as columns.
  const cols = folder ? KIND_FIELDS[folder] : [];
  const maxCol = folder === "skill" || folder === "attribute";
  return (
    <div className="overflow-x-auto border border-line/10 bg-panel" data-view="list">
      <table className="w-full border-collapse text-[0.95rem]">
        <thead>
          <tr className="border-b border-line/15 text-left font-sc text-[0.85rem] tracking-wide text-muted">
            <th className="px-3 py-1.5 font-normal">{t("Name")}</th>
            {showKind && <th className="px-3 py-1.5 font-normal">{t("Kind")}</th>}
            {maxCol && <th className="px-3 py-1.5 font-normal">{t("Maximum")}</th>}
            {cols.map((c) => <th key={c.key} className="px-3 py-1.5 font-normal">{t(c.label)}</th>)}
            <th className="px-3 py-1.5 font-normal">{t("Tags")}</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.id} className={`border-b border-line/10 last:border-0 hover:bg-shade/20 ${dim(e)}`}>
              <td className="px-3 py-1">
                <Link href={href(e)} className="flex items-center gap-2 hover:text-accent" data-testid="rule-card">
                  <Thumb e={e} url={iconOf(e, links)} className="size-6 text-sm" />
                  <span className="font-head text-[1.05rem]">{e.name}</span>
                  {e.hidden && <span className="text-[0.75rem] text-muted">⊘</span>}
                </Link>
              </td>
              {showKind && <td className="px-3 py-1 font-sc text-muted">{kindLabel(e.kind)}</td>}
              {maxCol && <td className="px-3 py-1">{e.max_value ?? ""}</td>}
              {cols.map((c) => {
                const v = e.data[c.key];
                return <td key={c.key} className="px-3 py-1">{v === undefined ? "" : c.type === "choice" ? t(CHOICE_LABELS[String(v)] ?? String(v)) : String(v)}</td>;
              })}
              <td className="px-3 py-1 text-muted">{e.tags.join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
