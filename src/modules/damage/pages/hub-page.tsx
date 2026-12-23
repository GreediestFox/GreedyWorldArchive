import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListSwitch } from "@/components/list-switch";
import { nameCell, val } from "@/components/wiki-cells";
import { WikiTable } from "@/components/wiki-table";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { loadCampaign } from "@/lib/campaign";
import { listView } from "@/lib/list-view";
import { deleteHit } from "../actions";
import { BodySummary } from "../body-summary";
import { loadDcs } from "../data";
import { DcsDefaultsForm } from "../defaults-form";
import { DcsSettingsForm } from "../settings-form";

export const metadata: Metadata = { title: "Damage & armor · Greedy World Archive" };

/** GM side: the party's condition, the latest hits, settings and the EP01 defaults. */
async function Hub({ params }: PageProps<"/campaigns/[id]/damage">) {
  const t = await getT();
  const { id } = await params;
  const base = `/campaigns/${id}/damage`;
  const { supabase } = await requireUser(base);
  const [{ campaign, isGm, isObserver }, { characters, settings, hits, missing, cat }] = await Promise.all([
    loadCampaign(id, base),
    loadDcs(supabase, id, { hits: 20 }),
  ]);
  if (!isGm && !isObserver) notFound();
  const view = await listView();
  const when = (d: string) => new Date(d).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" });
  const steps = (h: (typeof hits)[number]) => (
    <ol className="mt-2 space-y-0.5 font-mono text-[0.8rem]">
      {(Array.isArray(h.detail?.steps) ? (h.detail.steps as { title: string; calc?: string; result?: string }[]) : []).map((s, i) => (
        <li key={i}><span className="font-sans">{t(s.title)}</span>{s.calc ? `: ${s.calc}` : ""}{s.result ? ` = ${t(s.result)}` : ""}</li>
      ))}
    </ol>
  );
  const remove = (hitId: string) => (
    <form action={deleteHit.bind(null, id, hitId)}>
      <button className="btn-ghost btn-danger px-3 py-1 text-sm">{t("Delete from the log")}</button>
    </form>
  );

  return (
    <div className="space-y-8">
      <section className="page-hero hero-bleed space-y-3 pb-6">
        <Link href={isGm ? `/gm/${id}` : `/campaigns/${id}`} className="nav-link text-[0.95rem] text-muted hover:text-foreground">← {campaign.name}</Link>
        <p className="eyebrow">{isGm ? t("GM side · EP01 Damage Calculation System") : t("Observer · read only")}</p>
        <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{t("Damage & armor")}</h1>
        <div className="flex flex-wrap gap-2">
          {isGm && <Link href={`${base}/hit`} className="btn">{t("Register a hit")}</Link>}
          <Link href={`${base}/formulas`} className="btn-ghost">{t("Formula sheet")}</Link>
          <Link href={`${base}/balance`} className="btn-ghost">{t("Balance tester")}</Link>
          <Link href={`/campaigns/${id}/rules?tag=EP01`} className="btn-ghost">{t("Armour and weapons in the rules")}</Link>
        </div>
      </section>
      {missing && <p className="border border-crimson/60 p-3 text-bad">{t("The database update 0015 has not been run yet.")}</p>}

      <section className="space-y-4">
        <h2 className="section-title">{t("The party")}</h2>
        {characters.length + hits.length > 0 && <ListSwitch view={view} />}
        {!characters.length && <p className="text-muted">{t("No characters yet.")}</p>}
        {view === "table" ? characters.length > 0 && (
          <WikiTable
            label={t("The party")}
            cols={[
              { key: "name", label: t("Name"), kind: "name" },
              { key: "hp", label: t("Condition"), kind: "text" },
              { key: "hit", label: t("Actions"), fixed: true },
            ]}
            rows={characters.map((c) => ({
              id: c.id,
              cells: {
                name: nameCell(c.name, `${base}/${c.id}`),
                hp: val(c.hp, <BodySummary c={c} />),
                hit: isGm ? val(1, <Link href={`${base}/hit?target=${c.id}`} className="btn-ghost px-3 py-1 text-sm">{t("Hit →")}</Link>) : undefined,
              },
            }))}
          />
        ) : <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {characters.map((c) => (
            <li key={c.id} className="card space-y-2" data-testid="party-card">
              <div className="flex items-baseline justify-between gap-2">
                <Link href={`${base}/${c.id}`} className="font-head text-2xl font-bold hover:text-accent">{c.name}</Link>
                {isGm && <Link href={`${base}/hit?target=${c.id}`} className="text-sm text-accent hover:underline">{t("Hit →")}</Link>}
              </div>
              <BodySummary c={c} />
            </li>
          ))}
        </ul>}
      </section>

      <section className="space-y-4">
        <h2 className="section-title">{t("Hit log")}</h2>
        {!hits.length && <p className="text-muted">{t("No hits registered yet.")}</p>}
        {view === "table" ? hits.length > 0 && (
          <WikiTable
            label={t("Hit log")}
            cols={[
              { key: "date", label: t("Date"), kind: "name" },
              { key: "hit", label: t("Hit"), kind: "text" },
              { key: "actions", label: t("Actions"), fixed: true },
            ]}
            rows={hits.map((h) => ({
              id: h.id,
              cells: {
                date: val(h.created_at, <span className="text-muted">{when(h.created_at)}</span>),
                hit: val(h.summary, <details><summary className="cursor-pointer" data-no-i18n>{h.summary}</summary>{steps(h)}</details>),
                actions: isGm ? val(1, remove(h.id)) : undefined,
              },
            }))}
          />
        ) : <ul className="space-y-2">
          {hits.map((h) => (
            <li key={h.id} className="card">
              <details>
                <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-3">
                  <span className="text-sm text-muted">{when(h.created_at)}</span>
                  <span data-no-i18n>{h.summary}</span>
                </summary>
                {steps(h)}
                {isGm && <div className="mt-2">{remove(h.id)}</div>}
              </details>
            </li>
          ))}
        </ul>}
        {isGm && <p className="text-[0.85rem] text-muted">{t("Deleting a log entry doesn't undo the hit; change HP and condition on the character's page.")}</p>}
      </section>

      {isGm && (
        <section className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="card space-y-3">
            <h2 className="text-2xl font-bold">{t("Settings")}</h2>
            <p className="text-sm text-muted">{t("Where the EP01 documents leave a rule open or disagree, pick the version this campaign uses. The defaults follow the Formula Sheet.")}</p>
            <DcsSettingsForm campaignId={id} settings={settings} />
          </div>
          <div className="card space-y-3">
            <h2 className="text-2xl font-bold">{t("EP01 defaults")}</h2>
            <p className="text-sm">{t("{types} damage types, {mats} materials, {armor} armour types, {weapons} weapon types in the rules now.", { types: cat.types.length, mats: new Set([...cat.materials.values()].map((m) => m.name)).size, armor: cat.armor.length, weapons: cat.weapons.length })}</p>
            <DcsDefaultsForm campaignId={id} />
          </div>
        </section>
      )}
    </div>
  );
}

export default async function DamageHubPage(props: PageProps<"/campaigns/[id]/damage">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <Hub {...props} />
    </Suspense>
  );
}
