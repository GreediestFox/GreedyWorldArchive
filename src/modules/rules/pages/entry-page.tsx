import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getT } from "@/i18n/server";
import { formulaRefs, parseFormula, refKey } from "@/lib/formula";
import { requireUser } from "@/lib/auth";
import { loadCampaign } from "@/lib/campaign";
import { ProgressionTrack } from "../bars";
import { iconLinks, loadEntries } from "../data";
import { CHOICE_LABELS, hasTag, RULE_KINDS, KIND_FIELDS, type RuleEntry } from "../types";
import { GEAR_KINDS, TAG_VALUE_KINDS } from "../engine";

export const metadata: Metadata = { title: "Rules entry · Greedy World Archive" };

function mentions(src: string, key: string): boolean {
  try {
    const { refs, has } = formulaRefs(parseFormula(src));
    return [...refs, ...has].some((r) => refKey(r) === key);
  } catch {
    return false;
  }
}

/** Which other entries use this one: in formulas, bonuses, unlocks or kind values. */
function usedBy(entry: RuleEntry, all: RuleEntry[]): RuleEntry[] {
  const keys = new Set([refKey(entry.ref || entry.name), refKey(entry.name)]);
  const hit = (src: string) => [...keys].some((k) => mentions(src, k));
  return all.filter((e) => {
    if (e.id === entry.id) return false;
    if ([e.formula, e.requires].some(hit)) return true;
    if (e.effects.some((x) => keys.has(refKey(x.target)) || hit(x.formula))) return true;
    // Tag bonuses: "every value with tag X" reaches attributes/skills, "equipped gear with tag X" reaches gear.
    if (e.effects.some((x) => x.on && hasTag(entry, x.tag) && (x.on === "gear" ? GEAR_KINDS.has(entry.kind) : TAG_VALUE_KINDS.has(entry.kind)))) return true;
    if (e.milestones.some((m) => m.unlock === entry.id || (m.effect && (keys.has(refKey(m.effect.target)) || hit(m.effect.formula))))) return true;
    return Object.values(e.data ?? {}).some((v) => typeof v === "string" && keys.has(refKey(v)));
  });
}

async function EntryView({ params }: PageProps<"/campaigns/[id]/rules/[entryId]">) {
  const t = await getT();
  const { id, entryId } = await params;
  const base = `/campaigns/${id}/rules`;
  const { supabase } = await requireUser(`${base}/${entryId}`);
  const [{ campaign, isGm }, { entries: all }, { data: details }] = await Promise.all([
    loadCampaign(id, `${base}/${entryId}`),
    loadEntries(supabase, id),
    supabase.from("rule_entry_details").select("full_desc").eq("entry_id", entryId).maybeSingle<{ full_desc: string }>(),
  ]);
  const entry = all.find((e) => e.id === entryId);
  if (!entry) notFound();
  const users = usedBy(entry, all);
  const links = await iconLinks(supabase, [entry, ...users]);
  const icon = entry.icon_path ? links[entry.icon_path] : null;
  const kind = RULE_KINDS.find((k) => k.kind === entry.kind)!;
  const byRef = new Map(all.map((e) => [refKey(e.ref || e.name), e]));
  const entryLink = (name: string) => {
    const e = byRef.get(refKey(name));
    return e ? <Link href={`${base}/${e.id}`} className="text-accent hover:underline">{e.name}</Link> : name;
  };
  const opWord: Record<string, string> = { "+": "+", "-": "−", "*": "×", "=": "=" };

  const rows: [string, React.ReactNode][] = [
    [t("Kind"), t(kind.title)],
    [t("Reference"), <code key="r" className="font-mono text-[0.9rem] text-accent">[{entry.ref}]</code>],
  ];
  if (entry.formula) rows.push([entry.kind === "skill" ? t("Starting value") : t("Value"), <code key="f" className="font-mono text-[0.85rem]">{entry.formula}</code>]);
  if (entry.kind === "skill" && entry.max_value !== null) rows.push([t("Maximum"), entry.max_value]);
  for (const f of KIND_FIELDS[entry.kind]) {
    const v = entry.data[f.key];
    if (v === undefined || v === "") continue;
    rows.push([t(f.label), f.type === "ref" ? entryLink(String(v)) : f.type === "choice" ? t(CHOICE_LABELS[String(v)] ?? String(v)) : String(v)]);
  }
  if (entry.requires) rows.push([t("Only while"), <code key="q" className="font-mono text-[0.85rem]">{entry.requires}</code>]);

  return (
    <div className="space-y-6 pt-4">
      <nav className="font-sc tracking-wide text-muted">
        <Link href={`/campaigns/${id}`} className="text-accent hover:underline">{campaign.name}</Link>
        {" › "}
        <Link href={base} className="text-accent hover:underline">{t("Rules")}</Link>
        {" › "}
        <Link href={`${base}?kind=${entry.kind}`} className="text-accent hover:underline">{t(kind.plural)}</Link>
      </nav>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <aside className="order-first space-y-3 border border-line/15 border-t-[3px] border-t-crimson bg-panel p-4 lg:sticky lg:top-20 lg:order-last">
          <div className="rules-thumb relative mx-auto aspect-square max-w-72 border border-line/10">
            {icon ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={icon} alt="" className="absolute inset-0 size-full object-contain p-4" />
            ) : (
              <span className="absolute inset-0 grid place-items-center font-head text-7xl text-muted/60" aria-hidden>{entry.name.slice(0, 1)}</span>
            )}
          </div>
          <h2 className="text-center font-head text-3xl font-bold leading-tight">{entry.name}</h2>
          <table className="w-full border-collapse text-[0.95rem]">
            <tbody>
              {rows.map(([k, v]) => (
                <tr key={k} className="border-t border-line/10">
                  <th className="w-2/5 py-1.5 pr-2 text-left align-top font-sc font-normal tracking-wide text-muted">{k}</th>
                  <td className="py-1.5 [overflow-wrap:anywhere]">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {entry.tags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {entry.tags.map((tg) => (
                <Link key={tg} href={`${base}?tag=${encodeURIComponent(tg)}`} className="chip font-sc hover:border-crimson hover:bg-crimson hover:text-on-accent">{tg}</Link>
              ))}
            </div>
          )}
          {isGm && <Link href={`/gm/${id}/rules/${entry.id}`} className="btn w-full">{t("Edit")}</Link>}
        </aside>

        <div className="min-w-0 space-y-2">
          <h1 className="text-[clamp(2.4rem,6vw,3.8rem)] font-bold leading-none">{entry.name}</h1>
          {entry.short_desc && <p className="text-xl leading-relaxed">{entry.short_desc}</p>}
          {details?.full_desc ? (
            <div className="space-y-3 pt-2 text-[1.1rem] leading-[1.7] text-foreground/85">
              {isGm && !entry.full_public && <p className="chip text-[0.8rem] text-muted">{t("Only you see the full description")}</p>}
              {details.full_desc.split(/\n{2,}/).map((p, i) => <p key={i} className="whitespace-pre-wrap">{p}</p>)}
            </div>
          ) : null}

          {entry.effects.length > 0 && (
            <section>
              <h3 className="mb-2 mt-8 border-b border-line/10 pb-1 text-2xl font-bold">{t("Bonuses and penalties")} <i className="ml-1 rounded-full bg-crimson px-2 align-middle text-sm not-italic text-on-accent">{entry.effects.length}</i></h3>
              <table className="w-full border-collapse border border-line/10 bg-panel">
                <tbody>
                  {entry.effects.map((e) => (
                    <tr key={e.id} className="border-b border-line/10 last:border-0">
                      <td className="w-24 whitespace-nowrap px-3 py-2 font-mono text-accent">{opWord[e.op]} {e.formula}</td>
                      <td className="px-3 py-2">
                        {e.on === "values" ? t("Every attribute and skill with tag") : e.target ? entryLink(e.target) : null}
                        {e.on === "gear" && <> {t("of equipped gear with tag")}</>}
                        {e.on && e.tag && <> <Link href={`${base}?tag=${encodeURIComponent(e.tag)}`} className="chip font-sc hover:border-crimson">🏷 {e.tag}</Link></>}
                        {e.label && <span className="text-muted"> · {e.label}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {entry.milestones.length > 0 && (
            <section>
              <h3 className="mb-3 mt-8 border-b border-line/10 pb-1 text-2xl font-bold">{t("Progression")}</h3>
              <ProgressionTrack
                value={0}
                base={0}
                max={entry.max_value ?? Math.max(...entry.milestones.map((m) => m.at))}
                milestones={entry.milestones}
                unlockName={(uid) => all.find((e) => e.id === uid)?.name ?? null}
                reachedText={t("Reached")}
                replacedText={t("replaced")}
                nextText={t("Next")}
                self={[entry.name, entry.ref]}
                checkText={t("Check")}
              />
            </section>
          )}

          {users.length > 0 && (
            <section>
              <h3 className="mb-2 mt-8 border-b border-line/10 pb-1 text-2xl font-bold">{t("Used by")} <i className="ml-1 rounded-full bg-crimson px-2 align-middle text-sm not-italic text-on-accent">{users.length}</i></h3>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-x-4 gap-y-2">
                {users.map((u) => (
                  <li key={u.id}>
                    <Link href={`${base}/${u.id}`} className="flex items-center gap-2 hover:text-accent">
                      <span className="rules-thumb relative size-8 shrink-0 border border-line/10">
                        {u.icon_path && links[u.icon_path] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={links[u.icon_path]} alt="" className="absolute inset-0 size-full object-contain" />
                        ) : (
                          <span className="absolute inset-0 grid place-items-center font-head text-muted">{u.name.slice(0, 1)}</span>
                        )}
                      </span>
                      <span className="min-w-0 truncate">{u.name}</span>
                      <span className="ml-auto shrink-0 font-sc text-[0.8rem] text-muted">{t(RULE_KINDS.find((k) => k.kind === u.kind)!.title)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <p className="pt-8">
            <Link href={base} className="btn-ghost">{t("← All rules")}</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default async function EntryPage(props: PageProps<"/campaigns/[id]/rules/[entryId]">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <EntryView {...props} />
    </Suspense>
  );
}
