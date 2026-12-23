"use client";

import { CONDITIONS, isConditionKey } from "@/modules/rules/condition";
import { ConditionTable } from "@/modules/rules/condition-ui";
import { useId, useState } from "react";
import { useT } from "@/i18n/client";
import { refKey } from "@/lib/formula";
import type { RuleEntry, RuleKind } from "@/modules/rules/types";
import {
  AMMO_EFFECTS, DEFAULT_IMPACT, diceStats, makeTiles, MAX_TILES, parseDice, rangeOf, weaponTiles, ZONE_INFO, ZONES,
  type AmmoDcs, type AmmoEffect, type ArmorDcs, type ArmorLayer, type DamageDcs, type MaterialDcs, type WeaponDcs, type WeaponPart, type Zone,
} from "./dcs";
import { calibers } from "@/modules/rules/ammo";
import { DEFAULT_RECOIL, fireFlags } from "./ballistics";

/** What each ammunition effect does in the hit calculator. */
export const AMMO_EFFECT_INFO: Record<AmmoEffect, { label: string; text: string }> = {
  bleeding: { label: "Bleeding", text: "A hit that does damage suggests an injury that bleeds one step more (at least moderate)." },
  fragmentation: { label: "Fragmentation", text: "The local injury check already triggers at half the zone's threshold." },
  incendiary: { label: "Incendiary", text: "After a hit: ignition check d100; 25 or less sets the target on fire (Thermal). Add a Thermal damage part for burn damage on impact." },
  armour_piercing: { label: "Armour-piercing", text: "Shown as a tag; its effect is the ammunition's higher P and P-flat." },
  subsonic: { label: "Subsonic", text: "Quiet: hearing or spotting the shooter is harder. No effect on damage." },
  payload: { label: "Special payload", text: "Its effect is written below and shown to the GM with every hit." },
};

const newId = () => Math.random().toString(36).slice(2, 10);
const numOr = (v: string) => (v === "" ? undefined : Number(v.replace(",", ".")));

/** Coverage presets from the DCS spec 3.2, by zone group. */
const COVERAGE_PRESETS: { label: string; zones: Zone[]; pct: number }[] = [
  { label: "Full helmet", zones: ["head"], pct: 100 },
  { label: "Partial helmet", zones: ["head"], pct: 80 },
  { label: "Full chest plate", zones: ["chest", "abdomen"], pct: 90 },
  { label: "Arm guards", zones: ["left_arm", "right_arm"], pct: 70 },
];

/**
 * GM side, in the rules entry editor: the EP01 DCS values of a damage type,
 * material, armour type or weapon type (rule_entries.dcs).
 */
export function DcsFields({
  kind,
  name,
  value,
  data,
  others,
  onChange,
}: {
  kind: RuleKind;
  name: string;
  value: Record<string, unknown>;
  data: Record<string, string | number>;
  others: RuleEntry[];
  onChange: (v: Record<string, unknown>) => void;
}) {
  const t = useT();
  const uid = useId();
  const types = others.filter((o) => o.kind === "damage");
  const materials = others.filter((o) => o.kind === "material");
  const noTypes = types.length === 0 && (
    <p className="text-sm text-muted">{t("Add damage types first (or the EP01 defaults on the Damage & armor page): resistances are set per damage type.")}</p>
  );

  if (kind === "damage") {
    const d = value as DamageDcs;
    return (
      <section className="card space-y-3" data-testid="dcs-fields">
        <h2 className="text-2xl font-bold">{t("Damage calculation (EP01)")}</h2>
        <div className="max-w-xs">
          <label className="label" htmlFor={`${uid}-imp`}>{t("Impact factor I")}</label>
          <input id={`${uid}-imp`} type="number" step="0.1" className="input" value={d.impact ?? ""} placeholder={String(DEFAULT_IMPACT[refKey(name)] ?? 1)}
            onChange={(e) => onChange({ ...d, impact: numOr(e.target.value) })} />
          <p className="mt-1 text-[0.85rem] text-muted">{t("How much armour wear this type causes (only used with durability wear). Slashing 0.5, Piercing 0.7, Bludgeoning 1.2, Ballistic 0.8, Explosive 1.5, Thermal 0.6, Energy 0.8, Chemical 0.5.")}</p>
        </div>
      </section>
    );
  }

  if (kind === "material") {
    const d = value as MaterialDcs;
    const res = d.res ?? {};
    return (
      <section className="card space-y-3" data-testid="dcs-fields">
        <h2 className="text-2xl font-bold">{t("Damage calculation (EP01)")}</h2>
        <div className="max-w-xs">
          <label className="label" htmlFor={`${uid}-dur`}>{t("Durability DUR")}</label>
          <input id={`${uid}-dur`} type="number" className="input" value={d.durability ?? ""} placeholder="100" onChange={(e) => onChange({ ...d, durability: numOr(e.target.value) })} />
          <p className="mt-1 text-[0.85rem] text-muted">{t("Fabric 40, Leather 60, Chainmail 80, Ceramic 100, Steel 120, Composite 140, High-performance alloy 180.")}</p>
        </div>
        <h3 className="font-sc text-[0.95rem] uppercase text-accent">{t("Resistance per damage type (%)")}</h3>
        {noTypes}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {types.map((ty) => {
            const k = ty.ref || ty.name;
            return (
              <div key={ty.id}>
                <label className="label" htmlFor={`${uid}-r-${ty.id}`}>{ty.name}</label>
                <input id={`${uid}-r-${ty.id}`} type="number" className="input" value={res[k] ?? ""} placeholder="0"
                  onChange={(e) => onChange({ ...d, res: { ...res, [k]: numOr(e.target.value) as number } })} />
              </div>
            );
          })}
        </div>
        <p className="text-[0.85rem] text-muted">{t("Positive values resist, negative values make it worse. Recommended limits +80% and −50%.")}</p>
      </section>
    );
  }

  if (kind === "armor") {
    const d = value as ArmorDcs;
    const layers = d.layers ?? [];
    const cov = d.coverage ?? {};
    const setLayer = (i: number, patch: Partial<ArmorLayer>) => onChange({ ...d, layers: layers.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
    const plain = Number(data.armor) || 0;
    return (
      <section className="card space-y-4" data-testid="dcs-fields">
        <h2 className="text-2xl font-bold">{t("Damage calculation (EP01)")}</h2>

        <div className="space-y-2">
          <h3 className="font-sc text-[0.95rem] uppercase text-accent">{t("Layers")}</h3>
          <p className="text-[0.85rem] text-muted">
            {t("Every layer has its own material, armour rating (AR) and condition. The AR of the layers is added; their resistance is averaged, weighted by AR.")}
            {!layers.length && plain > 0 && <> {t("Without layers the armor value ({n}) counts as one layer without a material.", { n: plain })}</>}
          </p>
          {layers.map((l, i) => (
            <details key={l.id} className="border border-line/15 p-3" open={i === layers.length - 1 && !l.material} data-testid="dcs-layer">
              <summary className="flex cursor-pointer flex-wrap items-center gap-2">
                <span className="font-head text-lg font-bold">{l.name || t("Layer {n}", { n: i + 1 })}</span>
                <span className="chip">{l.material || "—"}</span>
                <span className="chip text-accent" data-no-i18n>AR {l.ar}</span>
              </summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="label" htmlFor={`${uid}-ln-${l.id}`}>{t("Name")}</label>
                  <input id={`${uid}-ln-${l.id}`} className="input" value={l.name} maxLength={80} placeholder={t("e.g. Outer layer")} onChange={(e) => setLayer(i, { name: e.target.value })} />
                </div>
                <div>
                  <label className="label" htmlFor={`${uid}-lm-${l.id}`}>{t("Material")}</label>
                  <select id={`${uid}-lm-${l.id}`} className="input" value={l.material} onChange={(e) => setLayer(i, { material: e.target.value })}>
                    <option value="">—</option>
                    {materials.map((m) => <option key={m.id} value={m.ref || m.name}>{m.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor={`${uid}-la-${l.id}`}>{t("Base AR")}</label>
                  <input id={`${uid}-la-${l.id}`} type="number" className="input" value={l.ar} onChange={(e) => setLayer(i, { ar: Number(e.target.value) || 0 })} />
                </div>
                <div>
                  <label className="label" htmlFor={`${uid}-ld-${l.id}`}>{t("Durability")}</label>
                  <input id={`${uid}-ld-${l.id}`} type="number" className="input" value={l.durability ?? ""} placeholder={t("material")} onChange={(e) => setLayer(i, { durability: numOr(e.target.value) })} />
                </div>
              </div>
              {types.length > 0 && (
                <div className="mt-3 space-y-1">
                  <p className="text-[0.85rem] text-muted">{t("Optional, per damage type: a different AR, or a resistance (%) instead of the material's.")}</p>
                  <div className="grid gap-x-3 gap-y-1 text-sm sm:grid-cols-2">
                    {types.map((ty) => {
                      const k = ty.ref || ty.name;
                      return (
                        <div key={ty.id} className="grid grid-cols-[minmax(0,1fr)_5rem_5rem] items-center gap-2">
                          <span className="truncate">{ty.name}</span>
                          <input aria-label={`${ty.name} AR`} type="number" className="input py-1" placeholder={`AR ${l.ar}`} value={l.arBy?.[k] ?? ""}
                            onChange={(e) => setLayer(i, { arBy: { ...l.arBy, [k]: numOr(e.target.value) as number } })} />
                          <input aria-label={`${ty.name} RES %`} type="number" className="input py-1" placeholder={"RES %"} value={l.resBy?.[k] ?? ""}
                            onChange={(e) => setLayer(i, { resBy: { ...l.resBy, [k]: numOr(e.target.value) as number } })} />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="mt-3 flex gap-2">
                <button type="button" className="btn-ghost px-3 py-1 text-sm" disabled={i === 0} onClick={() => { const x = [...layers]; [x[i - 1], x[i]] = [x[i]!, x[i - 1]!]; onChange({ ...d, layers: x }); }}>↑ {t("Outer")}</button>
                <button type="button" className="btn-ghost btn-danger px-3 py-1 text-sm" onClick={() => onChange({ ...d, layers: layers.filter((_, j) => j !== i) })}>{t("Remove layer")}</button>
              </div>
            </details>
          ))}
          <button type="button" className="btn-ghost" data-testid="dcs-add-layer"
            onClick={() => onChange({ ...d, layers: [...layers, { id: newId(), name: "", material: "", ar: layers.length ? 0 : plain }] })}>
            {t("+ Layer")}
          </button>
        </div>

        <div className="space-y-2">
          <h3 className="font-sc text-[0.95rem] uppercase text-accent">{t("Coverage per hit zone (%)")}</h3>
          <p className="text-[0.85rem] text-muted">{t("How much of each zone the armour protects. On a hit the GM rolls d100: at or under the coverage the armour counts, above it the hit finds a gap.")}</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {ZONES.map((z) => (
              <div key={z}>
                <label className="label" htmlFor={`${uid}-c-${z}`}>{t(ZONE_INFO[z].label)}</label>
                <input id={`${uid}-c-${z}`} type="number" min={0} max={100} className="input" value={cov[z] ?? ""} placeholder="0"
                  onChange={(e) => onChange({ ...d, coverage: { ...cov, [z]: numOr(e.target.value) } })} />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {COVERAGE_PRESETS.map((p) => (
              <button key={p.label} type="button" className="chip hover:border-accent" onClick={() => onChange({ ...d, coverage: { ...cov, ...Object.fromEntries(p.zones.map((z) => [z, p.pct])) } })}>
                {t(p.label)} {p.pct}%
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor={`${uid}-ev`}>{t("Evade modifier")}</label>
            <input id={`${uid}-ev`} type="number" className="input" value={d.evade ?? ""} placeholder="0" onChange={(e) => onChange({ ...d, evade: numOr(e.target.value) })} />
          </div>
          <div>
            <label className="label" htmlFor={`${uid}-rad`}>{t("Radiation protection %")}</label>
            <input id={`${uid}-rad`} type="number" className="input" value={d.rad ?? ""} placeholder="0" onChange={(e) => onChange({ ...d, rad: numOr(e.target.value) })} />
          </div>
          <div>
            <label className="label" htmlFor={`${uid}-chem`}>{t("Chemical protection %")}</label>
            <input id={`${uid}-chem`} type="number" className="input" value={d.chem ?? ""} placeholder="0" onChange={(e) => onChange({ ...d, chem: numOr(e.target.value) })} />
          </div>
        </div>
      </section>
    );
  }

  if (kind === "ammo") {
    const d = value as AmmoDcs;
    const dice = parseDice(String(data.damage ?? ""));
    const st = dice ? diceStats(dice) : null;
    const bands = d.bands ?? [];
    const fx = d.effects ?? [];
    return (
      <section className="card space-y-4" data-testid="dcs-fields">
        <h2 className="text-2xl font-bold">{t("Ammunition profile (EP01 ballistics)")}</h2>
        <p className="text-[0.85rem] text-muted">{t("Guns with the same calibre can load it. Every bullet that hits rolls this damage on its own; the gun only decides whether it hits.")}</p>
        {st ? (
          <p className="text-sm text-muted">{t("Damage {dice}: minimum {min}, average {avg}, maximum {max}.", { dice: String(data.damage), min: st.min, avg: st.avg, max: st.max })}</p>
        ) : (
          <p className="text-sm text-bad">{t("Set the damage dice above (e.g. 3d8).")}</p>
        )}
        {!calibers({ data }).length && <p className="text-sm text-bad">{t("Set a calibre above, or no gun can load it.")}</p>}
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor={`${uid}-p`}>{t("Penetration %")}</label>
            <input id={`${uid}-p`} type="number" min={0} max={100} className="input" value={d.pen ?? ""} placeholder="0" onChange={(e) => onChange({ ...d, pen: numOr(e.target.value) })} data-testid="ammo-pen" />
          </div>
          <div>
            <label className="label" htmlFor={`${uid}-pf`}>{t("Flat penetration")}</label>
            <input id={`${uid}-pf`} type="number" className="input" value={d.penFlat ?? ""} placeholder="0" onChange={(e) => onChange({ ...d, penFlat: numOr(e.target.value) })} data-testid="ammo-pen-flat" />
          </div>
          <div>
            <label className="label" htmlFor={`${uid}-im`}>{t("Impact factor")}</label>
            <input id={`${uid}-im`} type="number" step="0.1" className="input" value={d.impact ?? ""} placeholder={t("damage type")} onChange={(e) => onChange({ ...d, impact: numOr(e.target.value) })} />
          </div>
        </div>
        <div className="space-y-2">
          <h3 className="font-sc text-[0.95rem] uppercase text-accent">{t("Effects")}</h3>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {AMMO_EFFECTS.map((k) => (
              <label key={k} className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1 size-4 accent-[var(--crimson)]" checked={fx.includes(k)} data-testid={`ammo-fx-${k}`}
                  onChange={(e) => onChange({ ...d, effects: e.target.checked ? [...fx, k] : fx.filter((x) => x !== k) })} />
                <span><b>{t(AMMO_EFFECT_INFO[k].label)}</b><span className="block text-[0.8rem] text-muted">{t(AMMO_EFFECT_INFO[k].text)}</span></span>
              </label>
            ))}
          </div>
          {fx.includes("payload") && (
            <div>
              <label className="label" htmlFor={`${uid}-pl`}>{t("What the payload does")}</label>
              <input id={`${uid}-pl`} className="input" maxLength={300} value={d.payload ?? ""} onChange={(e) => onChange({ ...d, payload: e.target.value })} />
            </div>
          )}
        </div>
        <PartsEditor parts={d.parts ?? []} types={types} noTypes={noTypes} hint={t("Incendiary rounds can be part Thermal. Each part is worked out against its own resistance. Leave empty to use the ammunition's one damage type.")} onChange={(parts) => onChange({ ...d, parts })} />
        <div className="space-y-2" data-testid="ammo-bands">
          <h3 className="font-sc text-[0.95rem] uppercase text-accent">{t("Damage by distance (optional)")}</h3>
          <p className="text-[0.85rem] text-muted">{t("For ammunition that changes with distance, like buckshot: 4d8 up to tile 1, 3d8 up to tile 2, 1d8 further. Beyond the last band its dice count. Empty = the damage above at every distance.")}</p>
          {bands.map((b, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted">{t("up to tile")}</span>
              <input aria-label={t("Up to tile")} type="number" className="input w-24 py-1" value={b.to} onChange={(e) => onChange({ ...d, bands: bands.map((x, j) => (j === i ? { ...x, to: Number(e.target.value.replace(",", ".")) || 0 } : x)) })} />
              <input aria-label={t("Damage dice")} className="input w-24 py-1" value={b.dice} onChange={(e) => onChange({ ...d, bands: bands.map((x, j) => (j === i ? { ...x, dice: e.target.value } : x)) })} />
              <button type="button" className="btn-ghost btn-danger px-2 py-0.5 text-sm" onClick={() => onChange({ ...d, bands: bands.filter((_, j) => j !== i) })} aria-label={t("Remove")}>✕</button>
            </div>
          ))}
          <button type="button" className="btn-ghost text-sm" onClick={() => onChange({ ...d, bands: [...bands, { to: (bands.at(-1)?.to ?? 0) + 1, dice: String(data.damage ?? "1d8") }] })}>{t("+ Band")}</button>
        </div>
      </section>
    );
  }

  if (kind === "weapon") {
    const d = value as WeaponDcs;
    const parts = d.parts ?? [];
    const dice = parseDice(String(data.damage ?? ""));
    const st = dice ? diceStats(dice) : null;
    const gun = calibers({ data }).length > 0;
    const modes = d.modes ?? {};
    const setModes = (p: Partial<NonNullable<WeaponDcs["modes"]>>) => onChange({ ...d, modes: { ...modes, ...p } });
    // Older guns had rounds per mode: shown as the matching boxes until one is changed.
    const fire = d.fire ?? fireFlags({ id: "", kind: "weapon", name: "", ref: "", data, dcs: { modes } });
    return (
      <section className="card space-y-4" data-testid="dcs-fields">
        <h2 className="text-2xl font-bold">{t("Damage calculation (EP01)")}</h2>
        {gun && (
          <div className="space-y-3 border border-crimson/40 p-3" data-testid="gun-fields">
            <h3 className="font-sc text-[0.95rem] uppercase text-accent">{t("Gun (EP01 ballistics)")}</h3>
            <p className="text-[0.85rem] text-muted">{t("This weapon has a calibre, so it is a gun: damage, damage type and penetration come from the ammunition loaded in it. Its own Damage and Penetration below are not used.")}</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="flex flex-wrap gap-x-4 gap-y-1 sm:col-span-3" data-testid="fire-flags">
                <span className="label w-full">{t("Fire modes")}</span>
                {([["semi", "Semi"], ["bolt", "Bolt"], ["burst", "Burst"], ["auto", "Automatic"]] as const).map(([k, label]) => (
                  <label key={k} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" className="size-4 accent-[var(--crimson)]" checked={!!fire[k]} onChange={(e) => onChange({ ...d, fire: { ...fire, [k]: e.target.checked || undefined } })} data-testid={`fire-${k}`} />
                    {t(label)}
                  </label>
                ))}
                <p className="w-full text-[0.8rem] text-muted">{t("Semi: one shot, one round. Bolt: after a shot it needs Repetieren (1 action). Burst: several rounds, less hit chance, more damage. Automatic: needs a full magazine and empties it. The numbers are in the damage settings; tags with these names work too.")}</p>
              </div>
              <div>
                <label className="label" htmlFor={`${uid}-sup`}>{t("Suppressive fire: rounds (0 = none)")}</label>
                <input id={`${uid}-sup`} type="number" min={0} className="input" value={modes.suppress ?? ""} placeholder="0" onChange={(e) => setModes({ suppress: numOr(e.target.value) })} />
              </div>
              <div>
                <label className="label" htmlFor={`${uid}-rec`}>{t("Recoil (not used in the hit calculator for now)")}</label>
                <input id={`${uid}-rec`} type="number" min={0} className="input" value={d.recoil ?? ""} placeholder={String(DEFAULT_RECOIL)} onChange={(e) => onChange({ ...d, recoil: numOr(e.target.value) })} data-testid="gun-recoil" />
              </div>
              <div>
                <label className="label" htmlFor={`${uid}-cond`}>{t("Best condition it can be found in")}</label>
                <select id={`${uid}-cond`} className="input" value={d.maxCond ?? ""} onChange={(e) => onChange({ ...d, maxCond: isConditionKey(e.target.value) ? e.target.value : undefined })} data-testid="gun-condition">
                  <option value="">{t("No limit")}</option>
                  {CONDITIONS.map((c) => <option key={c.key} value={c.key}>{t(c.label)}</option>)}
                </select>
              </div>
            </div>
            <p className="text-[0.8rem] text-muted">{t("The gun's durability decides its condition, and that its Treffsicherheit and jam chance. New pieces start at the best condition picked here, and repairs stop there. Without a durability number a picked condition counts out of 100.")}</p>
            {!d.maxCond && !(Number(String(data.durability ?? "").replace(",", ".")) > 0) && (
              <p className="text-[0.8rem] text-bad" data-testid="gun-no-durability">{t("This gun has no durability yet, so it doesn't use the condition scale: it jams at {n} %. Set a durability above or pick a condition.", { n: 100 - (d.reliability ?? 100) })}</p>
            )}
            <ConditionTable />
          </div>
        )}
        {st && !gun && (
          <p className="text-sm text-muted">
            {t("Damage {dice}: minimum {min}, average {avg}, maximum {max}.", { dice: String(data.damage), min: st.min, avg: st.avg, max: st.max })}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-5">
          <div>
            <label className="label" htmlFor={`${uid}-p`}>{t("Penetration %")}</label>
            <input id={`${uid}-p`} type="number" min={0} max={100} className="input" value={d.pen ?? ""} placeholder="0" onChange={(e) => onChange({ ...d, pen: numOr(e.target.value) })} />
          </div>
          <div>
            <label className="label" htmlFor={`${uid}-pf`}>{t("Flat penetration")}</label>
            <input id={`${uid}-pf`} type="number" className="input" value={d.penFlat ?? ""} placeholder="0" onChange={(e) => onChange({ ...d, penFlat: numOr(e.target.value) })} />
          </div>
          <div>
            <label className="label" htmlFor={`${uid}-acc`}>{t("Accuracy")}</label>
            <input id={`${uid}-acc`} type="number" className="input" value={d.accuracy ?? ""} placeholder="0" onChange={(e) => onChange({ ...d, accuracy: numOr(e.target.value) })} />
          </div>
          <div>
            <label className="label" htmlFor={`${uid}-cr`}>{t("Critical multiplier")}</label>
            <input id={`${uid}-cr`} type="number" step="0.1" className="input" value={d.crit ?? ""} placeholder="1" onChange={(e) => onChange({ ...d, crit: numOr(e.target.value) })} />
          </div>
          <div>
            <label className="label" htmlFor={`${uid}-im`}>{t("Impact factor")}</label>
            <input id={`${uid}-im`} type="number" step="0.1" className="input" value={d.impact ?? ""} placeholder={t("damage type")} onChange={(e) => onChange({ ...d, impact: numOr(e.target.value) })} />
          </div>
        </div>
        {!gun && <PartsEditor parts={parts} types={types} noTypes={noTypes} hint={t("A grenade can be 60% explosive and 40% ballistic. Each part is worked out against its own resistance; flat penetration is split by share. Leave empty to use the weapon's one damage type.")} onChange={(p) => onChange({ ...d, parts: p.length ? p : undefined })} />}
        <RangeTilesEditor d={d} range={rangeOf(data.range)} onChange={(tiles) => onChange({ ...d, tiles: tiles.length ? tiles : undefined, zones: undefined })} />
      </section>
    );
  }
  return null;
}

/** Mixed damage: shares per damage type (weapons and ammunition). */
function PartsEditor({ parts, types, noTypes, hint, onChange }: { parts: WeaponPart[]; types: RuleEntry[]; noTypes: React.ReactNode; hint: string; onChange: (p: WeaponPart[]) => void }) {
  const t = useT();
  return (
    <div className="space-y-2">
      <h3 className="font-sc text-[0.95rem] uppercase text-accent">{t("Mixed damage (optional)")}</h3>
      <p className="text-[0.85rem] text-muted">{hint}</p>
      {noTypes}
      {parts.map((p, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <select aria-label={t("Damage type")} className="input w-48" value={p.type} onChange={(e) => onChange(parts.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)))}>
            <option value="">—</option>
            {types.map((ty) => <option key={ty.id} value={ty.ref || ty.name}>{ty.name}</option>)}
          </select>
          <input aria-label={t("Share %")} type="number" className="input w-24" value={p.share} onChange={(e) => onChange(parts.map((x, j) => (j === i ? { ...x, share: Number(e.target.value) || 0 } : x)))} />
          <span className="text-muted">%</span>
          <button type="button" className="btn-ghost btn-danger px-3 py-1 text-sm" onClick={() => onChange(parts.filter((_, j) => j !== i))}>{t("Remove")}</button>
        </div>
      ))}
      <button type="button" className="btn-ghost" onClick={() => onChange([...parts, { type: "", share: parts.length ? 0 : 100 }])}>{t("+ Damage part")}</button>
    </div>
  );
}

/**
 * A weapon's range in tiles: the GM types the range (e.g. 3) and gets one hit %
 * per tile (90, 75, 50), each one can be changed. Beyond the last tile the
 * weapon can't hit. Used by the hit calculator when the campaign attacks by range.
 */
function RangeTilesEditor({ d, range, onChange }: { d: WeaponDcs; range: number | null; onChange: (tiles: number[]) => void }) {
  const t = useT();
  const uid = useId();
  const { tiles, legacy } = weaponTiles(d);
  const [near, setNear] = useState(String(tiles[0] ?? 90));
  const [far, setFar] = useState(String(tiles.length > 1 ? tiles.at(-1) : 50));
  const [count, setCount] = useState(String(tiles.length || (range ? Math.min(MAX_TILES, Math.round(range)) : "")));
  const fill = (n: number, nr = near, fr = far) => onChange(n > 0 ? makeTiles(n, Number(nr) || 0, Number(fr) || 0) : []);
  const set = (i: number, v: number) => onChange(tiles.map((x, j) => (j === i ? v : x)));
  return (
    <div className="space-y-2" data-testid="range-zones">
      <h3 className="font-sc text-[0.95rem] uppercase text-accent">{t("Range in tiles")}</h3>
      <p className="text-[0.85rem] text-muted">{t("Type the range in tiles: every tile gets its own hit chance, tile 1 is right next to the attacker. Beyond the last tile the weapon can't hit. The target's dodge % lowers the chance of the tile it stands on. Only used when the campaign attacks by range (DCS settings).")}</p>
      {legacy && <p className="text-sm text-warn" data-testid="range-legacy">{t("This weapon still has the old zones by distance. Each zone counts as one tile for now; change a tile or set the range to switch it to tiles.")}</p>}
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label className="label" htmlFor={`${uid}-n`}>{t("Range (tiles)")}</label>
          <input id={`${uid}-n`} type="number" min={0} max={MAX_TILES} className="input w-24" value={count} data-testid="range-tiles-count"
            onChange={(e) => { setCount(e.target.value); const n = Math.min(MAX_TILES, Math.max(0, Math.round(Number(e.target.value) || 0))); if (e.target.value !== "") fill(n); }} />
        </div>
        <div><label className="label" htmlFor={`${uid}-near`}>{t("Tile 1 %")}</label><input id={`${uid}-near`} type="number" className="input w-20" value={near} onChange={(e) => setNear(e.target.value)} /></div>
        <div><label className="label" htmlFor={`${uid}-far`}>{t("Last tile %")}</label><input id={`${uid}-far`} type="number" className="input w-20" value={far} onChange={(e) => setFar(e.target.value)} /></div>
        <button type="button" className="btn-ghost" data-testid="range-zones-fill" onClick={() => fill(Math.round(Number(count) || 0))}>{tiles.length ? t("Fill again") : t("Make tiles")}</button>
      </div>
      {tiles.length > 0 && (
        <ol className="flex flex-wrap gap-2">
          {tiles.map((c, i) => (
            <li key={i} className="w-20 border border-border p-1.5 text-center text-sm" data-testid="range-zone">
              <span className="block text-[0.75rem] text-muted">{t("Tile {n}", { n: i + 1 })}</span>
              <input aria-label={t("Hit chance on tile {n} %", { n: i + 1 })} type="number" min={0} max={100} className="input px-1 py-0.5 text-center" value={c} onChange={(e) => set(i, Number(e.target.value) || 0)} />
              <span className="mt-1 block h-1.5 border border-border" aria-hidden><span className="block h-full bg-crimson" style={{ width: `${Math.min(100, Math.max(0, c))}%` }} /></span>
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost text-sm" disabled={tiles.length >= MAX_TILES} onClick={() => { onChange([...tiles, Math.max(0, (tiles.at(-1) ?? 100) - 10)]); setCount(String(tiles.length + 1)); }}>{t("+ Tile")}</button>
        {tiles.length > 0 && <button type="button" className="btn-ghost btn-danger text-sm" onClick={() => { onChange(tiles.slice(0, -1)); setCount(String(tiles.length - 1)); }}>{t("− Last tile")}</button>}
      </div>
    </div>
  );
}
