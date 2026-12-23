import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListSwitch } from "@/components/list-switch";
import { PageHeader } from "@/components/page-header";
import { iconCell, nameCell, textCell, val, Wide } from "@/components/wiki-cells";
import { WikiTable, type WikiCol, type WikiRow } from "@/components/wiki-table";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { loadCampaign } from "@/lib/campaign";
import { listView } from "@/lib/list-view";
import { refKey } from "@/lib/formula";
import { FIRE_MODE_LABELS, fireFlags, fireModes } from "@/modules/damage/ballistics";
import { rangeOf, weaponTiles, type WeaponDcs } from "@/modules/damage/dcs";
import { calibers, isBallistic, magazineSize } from "@/modules/rules/ammo";
import { iconLinks, loadEntries } from "@/modules/rules/data";
import { appliesOf } from "@/modules/rules/status";
import type { RuleEntry } from "@/modules/rules/types";
import { RuleEntries } from "@/modules/rules/views";
import { pickedClass, WEAPON_CLASSES, WEAPON_GROUPS, weaponClass, type WeaponClass } from "@/modules/rules/weapon-classes";

export const metadata: Metadata = { title: "Weapons · Greedy World Archive" };

type Section = { id: string; title: string; subs: { id: string; title: string; entries: RuleEntry[] }[] };

/**
 * Every weapon at a glance, laid out like a game wiki: a contents box, then a
 * table per weapon class. Everything comes from the rules database; throwable
 * items (a flashbang) are listed too.
 */
async function Weapons({ params }: PageProps<"/campaigns/[id]/weapons">) {
  const t = await getT();
  const { id } = await params;
  const here = `/campaigns/${id}/weapons`;
  const rules = `/campaigns/${id}/rules`;
  const { supabase } = await requireUser(here);
  const [{ campaign, isGm, seesAll }, { entries: all, missing }] = await Promise.all([loadCampaign(id, here), loadEntries(supabase, id)]);
  const visible = seesAll ? all : all.filter((e) => !e.hidden);
  const byId = new Map(all.map((e) => [e.id, e]));
  const ammo = visible.filter((e) => e.kind === "ammo");

  const classOf = new Map<string, WeaponClass | null>();
  const listed = visible.filter((e) => {
    if (e.kind !== "weapon" && e.kind !== "item") return false;
    const f = fireFlags(e);
    const c = weaponClass(e, { gun: isBallistic(e), bolt: !!f.bolt, rapid: !!(f.burst || f.auto), tiles: weaponTiles(e.dcs as WeaponDcs).tiles.length || rangeOf(e.data.range) || 0 });
    classOf.set(e.id, c);
    return e.kind === "weapon" || c !== null;
  });
  const guessed = listed.filter((e) => !pickedClass(e)).length;
  const links = await iconLinks(supabase, listed);
  const view = await listView();
  const byName = (a: RuleEntry, b: RuleEntry) => a.name.localeCompare(b.name, "de");

  const cols: WikiCol[] = [
    { key: "name", label: t("Name"), kind: "name" },
    { key: "image", label: t("Picture"), kind: "widePic" },
    { key: "caliber", label: t("Cartridge") },
    { key: "modes", label: t("Fire modes") },
    { key: "magazine", label: t("Magazine") },
    { key: "damage", label: t("Damage") },
    { key: "range", label: t("Range") },
    { key: "effects", label: t("Effects"), wrap: true },
    { key: "weight", label: t("Weight") },
    { key: "desc", label: t("Description"), kind: "text" },
  ];
  const row = (e: RuleEntry): WikiRow => {
    const href = `${rules}/${e.id}`;
    const gun = isBallistic(e);
    const { tiles } = weaponTiles(e.dcs as WeaponDcs);
    const best = Math.max(...tiles);
    const worst = Math.min(...tiles);
    const range = tiles.length ? (tiles.length === 1 ? t("1 tile") : t("{n} tiles", { n: tiles.length })) : String(e.data.range ?? "");
    const hit = tiles.length ? t("Hit {p} %", { p: best === worst ? best : `${best}–${worst}` }) : "";
    const cartridges = e.kind === "weapon" ? calibers(e) : [];
    const ammoHref = (name: string) => {
      const fits = ammo.find((a) => calibers(a).some((c) => refKey(c) === refKey(name)));
      return fits ? `${rules}?kind=ammo&f_caliber=${encodeURIComponent(String(fits.data.caliber))}` : null;
    };
    const modes = gun ? fireModes(e).map((m) => t(m.bolt ? "Bolt" : FIRE_MODE_LABELS[m.mode])) : [];
    const effects = appliesOf(e).map((a) => byId.get(a.status)).filter((s): s is RuleEntry => !!s && (seesAll || !s.hidden)).map((s) => s.name);
    return {
      id: e.id,
      dim: e.hidden,
      cells: {
        name: nameCell(e.name, href, (
          <>
            {e.hidden && <span className="ml-1 text-[0.8rem] text-muted" title={t("Left off the players' list")}>⊘</span>}
            {isGm && <Link href={`/gm/${id}/rules/${e.id}`} className="ml-1.5 text-[0.85rem] text-muted hover:text-accent" aria-label={t("Edit {name}", { name: e.name })}>✎</Link>}
          </>
        )),
        image: iconCell(e.name, href, e.icon_path ? links[e.icon_path] : null, true),
        caliber: val(cartridges.join(" "), cartridges.map((name) => {
          const to = ammoHref(name);
          return <span key={name} className="block">{to ? <Link href={to} className="text-accent hover:underline">{name}</Link> : name}</span>;
        })),
        modes: val(modes.join(" "), (
          <span className="flex flex-wrap gap-x-2 lg:block lg:divide-y lg:divide-line/30">
            {modes.map((m) => <span key={m} className="lg:block lg:py-1">{m}</span>)}
          </span>
        )),
        magazine: val(gun ? magazineSize(e) || null : null),
        // A gun with a calibre takes its damage from the loaded ammunition.
        damage: val(gun ? "" : [e.data.damage, e.data.damage_type].filter(Boolean).join(" ")),
        range: val(tiles.length || rangeOf(e.data.range) || range, <>{range}{hit && <small className="ml-1.5 text-muted lg:ml-0 lg:block">{hit}</small>}</>),
        effects: val(effects.join(" "), effects.map((x) => <span key={x} className="block">{x}</span>)),
        weight: val(gun || e.data.weight === undefined || e.data.weight === "" ? null : Number(e.data.weight)),
        desc: textCell(e.short_desc),
      },
    };
  };

  const sections: Section[] = WEAPON_GROUPS.map((g) => ({
    id: g.id,
    title: t(g.title),
    subs: g.classes
      .map((c) => ({ id: c.replace("wc_", ""), title: t(WEAPON_CLASSES[c]), entries: listed.filter((e) => classOf.get(e.id) === c) }))
      .filter((s) => s.entries.length),
  }));
  sections.push({ id: "other", title: t("Other weapons"), subs: [{ id: "unsorted", title: "", entries: listed.filter((e) => !classOf.get(e.id)) }].filter((s) => s.entries.length) });
  const shown = sections.filter((s) => s.subs.length);
  // Melee has a single class: its heading would only repeat the section's.
  const named = (s: Section) => s.subs.filter((x) => x.title && x.title !== s.title);

  return (
    <div className="space-y-6">
      <PageHeader back={`/campaigns/${id}`} backLabel={campaign.name} eyebrow={t("Overview")} title={t("Weapons")}>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-muted">{t("Click a weapon for all its values, or a cartridge for its ammunition.")}</p>
          <Link href={`${rules}?kind=weapon`} className="btn-ghost text-sm">{isGm ? t("Add weapons and filter") : t("Filters and other views")}</Link>
        </div>
      </PageHeader>
      {missing && <p className="text-sm text-bad">{t("The database update 0012 has not been run yet.")}</p>}
      {isGm && guessed > 0 && (
        <p className="border border-line/15 bg-panel-2 px-3 py-2 text-sm text-muted" data-testid="guessed">
          {t("{n} without a weapon class: sorted by name for now. Pick “Weapon class” in the weapon's editor to place it yourself.", { n: guessed })}
        </p>
      )}
      {!shown.length && <p className="text-muted">{t("Nothing here yet.")}</p>}

      {shown.length > 0 && (
        <details open id="contents" className="w-fit min-w-60 max-w-full scroll-mt-20 border border-line/20 bg-panel-2 px-4 py-2" data-testid="contents">
          <summary className="cursor-pointer font-bold">{t("Contents")}</summary>
          <ol className="mt-1 space-y-0.5 pb-1">
            {shown.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="hover:text-accent hover:underline"><span className="text-muted">{i + 1}.</span> {s.title}</a>
                {named(s).length > 0 && (
                  <ol className="pl-5">
                    {named(s).map((x, j) => (
                      <li key={x.id}><a href={`#${s.id}-${x.id}`} className="hover:text-accent hover:underline"><span className="text-muted">{i + 1}.{j + 1}.</span> {x.title} <small className="text-muted">({x.entries.length})</small></a></li>
                    ))}
                  </ol>
                )}
              </li>
            ))}
          </ol>
        </details>
      )}

      <Wide className="space-y-10">
        {shown.length > 0 && <ListSwitch view={view} />}
        {shown.map((s) => (
          <section key={s.id} id={s.id} className="scroll-mt-20 space-y-5">
            <h2 className="flex items-baseline justify-between border-b border-line/20 pb-1 text-2xl font-normal">
              {s.title} <a href="#contents" className="text-base font-normal text-muted hover:text-accent" aria-label={t("Back to the contents")}>↑</a>
            </h2>
            {s.subs.map((x) => (
              <div key={x.id} id={`${s.id}-${x.id}`} className="scroll-mt-20 space-y-2">
                {named(s).includes(x) && <h3 className="text-xl font-bold">{x.title}</h3>}
                {view === "table" ? (
                  <WikiTable testId="weapon-table" cols={cols} rows={[...x.entries].sort(byName).map(row)} label={x.title || s.title} />
                ) : (
                  <RuleEntries view="cards" entries={x.entries} links={links} base={rules} kindLabel={() => ""} showKind={false} folder={null} t={t} />
                )}
              </div>
            ))}
          </section>
        ))}
      </Wide>
    </div>
  );
}

export default async function WeaponsPage(props: PageProps<"/campaigns/[id]/weapons">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <Weapons {...props} />
    </Suspense>
  );
}
