"use client";

import { useId, useMemo, useState } from "react";
import { useT } from "@/i18n/client";
import { ammoFits, isBallistic } from "@/modules/rules/ammo";
import type { RuleEntry } from "@/modules/rules/types";
import { simulate, type SimOut } from "./ballistics";
import { catalog, fmt, weaponProfile, type DcsSettings } from "./dcs";

/**
 * GM side (EP01 ballistics 14): many simulated single shots of one weapon,
 * with every ammunition it can load, against the armour picked here. Each
 * shot: hit chance by range and dodge, hit zone, coverage, the damage roll
 * and the campaign's DCS rules. Nothing is saved.
 */
export function BalanceTester({ settings, entries }: { settings: DcsSettings; entries: RuleEntry[] }) {
  const t = useT();
  const uid = useId();
  const cat = useMemo(() => catalog(entries), [entries]);
  const guns = cat.weapons.filter((w) => isBallistic(w));
  const [weaponId, setWeaponId] = useState(guns[0]?.id ?? cat.weapons[0]?.id ?? "");
  const weapon = cat.weapons.find((w) => w.id === weaponId) ?? null;
  const fitting = weapon && isBallistic(weapon) ? cat.ammo.filter((a) => ammoFits(weapon, a)) : [];
  const [armor, setArmor] = useState<Record<string, number>>({});
  const [distance, setDistance] = useState("");
  const [dodge, setDodge] = useState("0");
  const [bonus, setBonus] = useState("0");
  const [chance, setChance] = useState("90");
  const [hp, setHp] = useState(String(settings.hp));
  const [trials, setTrials] = useState("10000");
  const [rows, setRows] = useState<{ name: string; out: SimOut }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const zones = weapon ? weaponProfile(weapon, cat).zones : [];

  function run() {
    if (!weapon) return;
    setBusy(true);
    // Let the button show "Running…" before the work starts.
    setTimeout(() => {
      const base = {
        cat, settings, weapon,
        armor: cat.armor.filter((a) => armor[a.id] !== undefined).map((a) => ({ entry: a, con: armor[a.id]! })),
        distance: distance === "" ? null : Number(distance.replace(",", ".")),
        zoneChance: Number(chance) || 0, dodge: Number(dodge) || 0, bonus: Number(bonus) || 0,
        hpMax: Math.max(1, Number(hp) || settings.hp), trials: Number(trials) || 10000,
      };
      const list = isBallistic(weapon)
        ? fitting.map((a) => ({ name: a.name, out: simulate({ ...base, ammo: a }) }))
        : [{ name: weapon.name, out: simulate({ ...base, ammo: null }) }];
      setRows(list);
      setBusy(false);
    }, 20);
  }

  const best = rows?.length ? Math.max(...rows.map((r) => r.out.perShot)) : 0;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]" data-testid="balance-tester">
      <section className="card min-w-0 space-y-3">
        <div>
          <label className="label" htmlFor={`${uid}-w`}>{t("Weapon")}</label>
          <select id={`${uid}-w`} className="input" value={weaponId} onChange={(e) => { setWeaponId(e.target.value); setRows(null); }} data-testid="bal-weapon">
            {guns.length > 0 && <optgroup label={t("Guns")}>{guns.map((w) => <option key={w.id} value={w.id}>{w.name} ({String(w.data?.caliber ?? "")})</option>)}</optgroup>}
            <optgroup label={t("Other weapons")}>{cat.weapons.filter((w) => !isBallistic(w)).map((w) => <option key={w.id} value={w.id}>{w.name} ({String(w.data?.damage ?? "?")})</option>)}</optgroup>
          </select>
          {weapon && isBallistic(weapon) && (
            <p className="mt-1 text-sm text-muted">{fitting.length ? t("Compares every ammunition it can load: {list}.", { list: fitting.map((a) => a.name).join(", ") }) : t("No ammunition with this calibre in the rules yet.")}</p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label" htmlFor={`${uid}-d`}>{t("Distance to the target")}</label><input id={`${uid}-d`} type="number" min={0} className="input" value={distance} placeholder={zones.length ? fmt(zones[0]!.to) : "—"} onChange={(e) => setDistance(e.target.value)} data-testid="bal-distance" /></div>
          {zones.length ? (
            <div><p className="label">{t("Zone hit chance")}</p><p className="text-sm text-muted" data-no-i18n>{zones.map((z) => `≤${fmt(z.to)}: ${z.chance}%`).join(" · ")}</p></div>
          ) : (
            <div><label className="label" htmlFor={`${uid}-c`}>{t("Zone hit chance %")}</label><input id={`${uid}-c`} type="number" className="input" value={chance} onChange={(e) => setChance(e.target.value)} /></div>
          )}
          <div><label className="label" htmlFor={`${uid}-dg`}>{t("Dodge % of the target")}</label><input id={`${uid}-dg`} type="number" className="input" value={dodge} onChange={(e) => setDodge(e.target.value)} /></div>
          <div><label className="label" htmlFor={`${uid}-b`}>{t("Hit chance bonus %")}</label><input id={`${uid}-b`} type="number" className="input" value={bonus} onChange={(e) => setBonus(e.target.value)} /></div>
          <div><label className="label" htmlFor={`${uid}-hp`}>{t("Max HP")}</label><input id={`${uid}-hp`} type="number" className="input" value={hp} onChange={(e) => setHp(e.target.value)} /></div>
          <div><label className="label" htmlFor={`${uid}-n`}>{t("Shots")}</label><input id={`${uid}-n`} type="number" min={100} max={100000} step={1000} className="input" value={trials} onChange={(e) => setTrials(e.target.value)} /></div>
        </div>
        <div>
          <p className="label">{t("Armour of the target (condition 0–100)")}</p>
          <ul className="max-h-64 space-y-1 overflow-auto text-sm">
            {cat.armor.map((a) => (
              <li key={a.id} className="flex items-center gap-2">
                <input type="checkbox" className="size-4 accent-[var(--crimson)]" checked={armor[a.id] !== undefined} onChange={(e) => setArmor((m) => { const x = { ...m }; if (e.target.checked) x[a.id] = 100; else delete x[a.id]; return x; })} aria-label={a.name} data-testid="bal-armor" />
                <span className="flex-1">{a.name}</span>
                {armor[a.id] !== undefined && <input aria-label={t("Condition")} type="number" className="input w-20 py-1" value={armor[a.id]} onChange={(e) => setArmor((m) => ({ ...m, [a.id]: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }))} />}
              </li>
            ))}
            {!cat.armor.length && <li className="text-muted">{t("No armour types in the rules yet.")}</li>}
          </ul>
          <p className="mt-1 text-[0.8rem] text-muted">{t("No armour ticked = an unarmoured target.")}</p>
        </div>
        <button type="button" className="btn w-full" onClick={run} disabled={busy || !weapon || (isBallistic(weapon) && !fitting.length)} data-testid="bal-run">{busy ? t("Running…") : t("Run the simulation")}</button>
      </section>

      <section className="card min-w-0 space-y-4" data-testid="bal-results">
        <h2 className="text-2xl font-bold">{t("Results")}</h2>
        {!rows && <p className="text-muted">{t("Pick the weapon and the target, then run the simulation.")}</p>}
        {rows && rows.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[44rem] text-sm">
                <thead>
                  <tr className="border-b border-line/20 text-left font-sc text-muted">
                    <th className="py-1 pr-3">{t("Ammunition")}</th>
                    <th className="pr-3">{t("Dice")}</th>
                    <th className="pr-3">{t("Hit %")}</th>
                    <th className="pr-3">{t("Raw / hit")}</th>
                    <th className="pr-3">{t("Final / hit")}</th>
                    <th className="pr-3">{t("Per shot")}</th>
                    <th className="pr-3">{t("0 damage")}</th>
                    <th className="pr-3" data-no-i18n>≥25% HP</th>
                    <th className="pr-3" data-no-i18n>≥50% HP</th>
                    <th className="pr-3" data-no-i18n>≥75% HP</th>
                    <th>{t("CON loss / hit")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.name} className="border-b border-line/10" data-testid="bal-row">
                      <td className="py-1 pr-3 font-bold">{r.name}</td>
                      <td className="pr-3 font-mono" data-no-i18n>{r.out.dice}</td>
                      <td className="pr-3" data-no-i18n>{fmt(r.out.hitPct)}</td>
                      <td className="pr-3" data-no-i18n>{fmt(r.out.avgRaw)}</td>
                      <td className="pr-3 font-bold" data-no-i18n>{fmt(r.out.avgFinal)}</td>
                      <td className={`pr-3 ${r.out.perShot === best ? "font-bold text-accent" : ""}`} data-no-i18n>{fmt(r.out.perShot)}</td>
                      <td className="pr-3" data-no-i18n>{fmt(r.out.zeroPct)} %</td>
                      <td className="pr-3" data-no-i18n>{fmt(r.out.p25)} %</td>
                      <td className="pr-3" data-no-i18n>{fmt(r.out.p50)} %</td>
                      <td className="pr-3" data-no-i18n>{fmt(r.out.p75)} %</td>
                      <td data-no-i18n>{fmt(r.out.avgWear)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[0.85rem] text-muted">{t("Per hit = averaged over the shots that hit. Per shot = expected damage of one shot, misses counted as 0. The ≥ columns: share of hits taking that much of the max HP in one go.")}</p>
            <div className="grid gap-4 md:grid-cols-2">
              {rows.map((r) => {
                const top = Math.max(1, ...r.out.histogram.map((h) => h.n));
                return (
                  <figure key={r.name} className="space-y-1" data-testid="bal-histogram">
                    <figcaption className="font-sc text-sm text-muted">{t("Final damage per hit")}: {r.name}</figcaption>
                    <ol className="space-y-0.5">
                      {r.out.histogram.map((h) => (
                        <li key={h.from} className="grid grid-cols-[4rem_minmax(0,1fr)_3.5rem] items-center gap-2 text-[0.8rem]" data-no-i18n>
                          <span className="text-right text-muted">{h.from === h.to ? h.from : `${h.from}–${h.to}`}</span>
                          <span className="h-3 bg-shade/60"><span className="block h-full bg-crimson" style={{ width: `${(h.n / top) * 100}%` }} /></span>
                          <span className="text-muted">{r.out.hits ? fmt(Math.round((h.n / r.out.hits) * 1000) / 10) : 0} %</span>
                        </li>
                      ))}
                    </ol>
                  </figure>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
