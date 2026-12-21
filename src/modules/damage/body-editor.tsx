"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { RuleEntry } from "@/modules/rules/types";
import { saveCharacterDcs } from "./actions";
import {
  armorLayers, bleedRate, BLEEDING, catalog, conditionFactor, fmt, hpBand, INFECTION, SEVERITIES, trackStage, ZONE_INFO, ZONES,
  type ArmorDcs, type CharacterDcs, type DcsSettings, type Injury, type TrackKey, type Zone,
} from "./dcs";

const newId = () => Math.random().toString(36).slice(2, 10);

/**
 * GM side: one character's body. HP, the separate tracks (blood loss,
 * radiation, chemical exposure, fatigue, infection), armour condition per
 * zone and layer with repairs, and the injury record per zone.
 */
export function BodyEditor({
  campaignId,
  characterId,
  settings,
  entries,
  armor,
  initial,
  hpFormula = null,
  mindMax = null,
  bleedStatus = null,
}: {
  campaignId: string;
  characterId: string;
  settings: DcsSettings;
  entries: RuleEntry[];
  /** The armour entries the character has. */
  armor: RuleEntry[];
  initial: CharacterDcs;
  /** Max HP from the sheet value "Lebenspunkte max", if there is one. */
  hpFormula?: number | null;
  /** Max mind from the sheet value "Verstand max"; null = no mind bar. */
  mindMax?: number | null;
  /** Damage per round of the character's bleeding status (Blutung), if they have it. */
  bleedStatus?: number | null;
}) {
  const t = useT();
  const uid = useId();
  const router = useRouter();
  const cat = useMemo(() => catalog(entries), [entries]);
  const [s, setS] = useState<CharacterDcs>(initial);
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string } | null>(null);
  const [saving, startSaving] = useTransition();
  const [rounds, setRounds] = useState("1");
  const [radRate, setRadRate] = useState("");
  const [radTime, setRadTime] = useState("");
  const set = (patch: Partial<CharacterDcs>) => { setS((x) => ({ ...x, ...patch })); setMsg(null); };
  const setTrack = (k: keyof CharacterDcs["tracks"], v: number) => set({ tracks: { ...s.tracks, [k]: Math.max(0, v) } });

  const autoMax = hpFormula ?? settings.hp;
  const max = s.hp_max ?? autoMax;
  const hp = Math.min(max, s.hp ?? max);
  const mind = mindMax === null ? 0 : Math.min(mindMax, s.tracks.mind ?? mindMax);
  const band = hpBand(hp, max);
  const rate = bleedStatus ?? bleedRate(s);
  const wornRad = armor.filter((a) => s.armor[a.id]?.equipped !== false).reduce((m, a) => Math.max(m, Number((a.dcs as ArmorDcs)?.rad) || 0), 0);
  const [radProt, setRadProt] = useState(String(wornRad));
  const radGain = (Number(radRate) || 0) * (Number(radTime) || 0) * (1 - Math.min(100, Number(radProt) || 0) / 100);

  const conOf = (id: string, z: Zone, lid: string) => s.armor[id]?.con[z]?.[lid] ?? 100;
  const setCon = (id: string, z: Zone, lid: string, v: number) => {
    const a = s.armor[id] ?? { equipped: true, con: {} };
    set({ armor: { ...s.armor, [id]: { ...a, con: { ...a.con, [z]: { ...(a.con[z] ?? {}), [lid]: Math.min(100, Math.max(0, Math.round(v))) } } } } });
  };
  const setInj = (i: number, patch: Partial<Injury>) => set({ injuries: s.injuries.map((x, j) => (j === i ? { ...x, ...patch } : x)) });

  function save() {
    startSaving(async () => {
      const r = await saveCharacterDcs(campaignId, characterId, s);
      if (r.error) return setMsg({ error: r.error });
      setMsg({ ok: true });
      router.refresh();
    });
  }

  const track = (k: TrackKey & keyof CharacterDcs["tracks"], step: number, maxV?: number) => (
    <div className="space-y-1">
      <label className="label" htmlFor={`${uid}-${k}`}>{t(TRACKS_LABEL[k])}</label>
      <div className="flex gap-1">
        <button type="button" className="btn-ghost px-3" onClick={() => setTrack(k, s.tracks[k] - step)} aria-label="−">−</button>
        <input id={`${uid}-${k}`} type="number" className="input min-w-0 text-center" value={s.tracks[k]} onChange={(e) => setTrack(k, Math.min(maxV ?? 99999, Number(e.target.value) || 0))} />
        <button type="button" className="btn-ghost px-3" onClick={() => setTrack(k, Math.min(maxV ?? 99999, s.tracks[k] + step))} aria-label="+">+</button>
      </div>
      {trackStage(k, s.tracks[k]) && <p className="text-[0.85rem] text-muted">{t(trackStage(k, s.tracks[k]))}</p>}
    </div>
  );

  return (
    <div className="space-y-6" data-testid="body-editor">
      {/* HP */}
      <section className="card space-y-3">
        <h2 className="text-2xl font-bold">{t("Hit points")}</h2>
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="label" htmlFor={`${uid}-hp`}>{t("HP now")}</label>
            <input id={`${uid}-hp`} type="number" className="input w-28 font-head text-2xl" value={hp} onChange={(e) => set({ hp: Math.max(0, Number(e.target.value) || 0) })} data-testid="body-hp" />
          </div>
          <div>
            <label className="label" htmlFor={`${uid}-max`}>{t("Max HP")}</label>
            <input id={`${uid}-max`} type="number" className="input w-28" value={s.hp_max ?? ""} placeholder={String(autoMax)} onChange={(e) => set({ hp_max: e.target.value === "" ? null : Math.max(1, Number(e.target.value) || 1) })} />
          </div>
          <button type="button" className="btn-ghost" onClick={() => set({ hp: null })}>{t("Full HP")}</button>
          <div className="min-w-48 flex-1">
            <div className="h-3 border border-line/20 bg-panel-2"><div className="h-full bg-crimson" style={{ width: `${Math.min(100, (hp / max) * 100)}%` }} /></div>
            <p className="mt-1 text-sm"><b>{t(band.state)}</b> · <span className="text-muted">{t(band.effect)}</span></p>
          </div>
        </div>
        {hpFormula !== null && <p className="text-[0.85rem] text-muted">{t("Max HP comes from [Lebenspunkte max] on the sheet ({n}). A number typed here wins.", { n: hpFormula })}</p>}
        <p className="text-[0.85rem] text-muted">{t("Average human 50, trained 50–55, elite 55–65, heavily augmented 65–80. Healing HP doesn't remove injuries.")}</p>
      </section>

      {/* Mind */}
      {mindMax !== null && (
        <section className="card space-y-3" data-testid="body-mind">
          <h2 className="text-2xl font-bold">{t("Mind")}</h2>
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className="label" htmlFor={`${uid}-mind`}>{t("Mind now")}</label>
              <input id={`${uid}-mind`} type="number" className="input w-28 font-head text-2xl" value={mind} onChange={(e) => setTrack("mind", Math.min(mindMax, Number(e.target.value) || 0))} data-testid="body-mind-now" />
            </div>
            <p className="pb-2 text-muted" data-no-i18n>/ {mindMax}</p>
            <button type="button" className="btn-ghost" onClick={() => set({ tracks: { ...s.tracks, mind: null } })}>{t("Full mind")}</button>
            <div className="min-w-48 flex-1">
              <div className="h-3 border border-line/20 bg-panel-2"><div className="h-full bg-accent" style={{ width: `${Math.min(100, (mind / Math.max(1, mindMax)) * 100)}%` }} /></div>
            </div>
          </div>
          <p className="text-[0.85rem] text-muted">{t("Max mind comes from [Verstand max] on the sheet.")}</p>
        </section>
      )}

      {/* Tracks */}
      <section className="card space-y-4">
        <h2 className="text-2xl font-bold">{t("Tracks")}</h2>
        <p className="text-[0.85rem] text-muted">{t("Kept apart from HP: none of these go away with ordinary rest.")}</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {track("blood", 1)}
          {track("rad", 1)}
          {track("chem", 1)}
          {track("fatigue", 1, 5)}
          <div className="space-y-1">
            <label className="label" htmlFor={`${uid}-inf`}>{t("Infection")}</label>
            <select id={`${uid}-inf`} className="input" value={s.tracks.infection} onChange={(e) => setTrack("infection", Number(e.target.value))}>
              {INFECTION.map((x, i) => <option key={x} value={i}>{t(x)}</option>)}
            </select>
          </div>
        </div>
        <div className="grid gap-4 border-t border-line/10 pt-3 lg:grid-cols-2">
          <div className="space-y-2">
            <h3 className="font-sc text-[0.95rem] uppercase tracking-[0.08em] text-accent">{t("Bleeding")}</h3>
            <p className="text-sm">{bleedStatus !== null
              ? t("Bleeding now: {n} BP per round (status Blutung; Next round in a battle adds it by itself).", { n: rate })
              : t("Bleeding now: {n} BP per round (all active injuries added).", { n: rate })}</p>
            <div className="flex flex-wrap items-end gap-2">
              <div><label className="label" htmlFor={`${uid}-rounds`}>{t("Rounds")}</label><input id={`${uid}-rounds`} type="number" className="input w-24" value={rounds} onChange={(e) => setRounds(e.target.value)} /></div>
              <button type="button" className="btn-ghost" disabled={!rate} onClick={() => setTrack("blood", s.tracks.blood + rate * (Number(rounds) || 0))} data-testid="bleed-rounds">
                {t("Add {rate} × {n} = {sum} BP", { rate, n: Number(rounds) || 0, sum: rate * (Number(rounds) || 0) })}
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <h3 className="font-sc text-[0.95rem] uppercase tracking-[0.08em] text-accent">{t("Radiation exposure")}</h3>
            <div className="flex flex-wrap items-end gap-2">
              <div><label className="label" htmlFor={`${uid}-rr`}>{t("RP per minute")}</label><input id={`${uid}-rr`} type="number" className="input w-24" value={radRate} onChange={(e) => setRadRate(e.target.value)} /></div>
              <div><label className="label" htmlFor={`${uid}-rt`}>{t("Minutes")}</label><input id={`${uid}-rt`} type="number" className="input w-24" value={radTime} onChange={(e) => setRadTime(e.target.value)} /></div>
              <div><label className="label" htmlFor={`${uid}-rp`}>{t("Protection %")}</label><input id={`${uid}-rp`} type="number" className="input w-24" value={radProt} onChange={(e) => setRadProt(e.target.value)} /></div>
              <button type="button" className="btn-ghost" disabled={!radGain} onClick={() => setTrack("rad", s.tracks.rad + Math.round(radGain))}>
                {t("Add {n} RP", { n: fmt(radGain, 1) })}
              </button>
            </div>
            <p data-no-i18n className="font-mono text-[0.85rem] text-muted">{fmt(Number(radRate) || 0)} × {fmt(Number(radTime) || 0)} × (1 − {fmt((Number(radProt) || 0) / 100)}) = {fmt(radGain, 2)} RP</p>
          </div>
        </div>
      </section>

      {/* Armour */}
      <section className="card space-y-4">
        <h2 className="text-2xl font-bold">{t("Armour condition")}</h2>
        {!armor.length && <p className="text-muted">{t("The character has no armour. Add armour types on Skills & items.")}</p>}
        {armor.map((a) => {
          const d = (a.dcs ?? {}) as ArmorDcs;
          const zones = ZONES.filter((z) => (Number(d.coverage?.[z]) || 0) > 0);
          const equipped = s.armor[a.id]?.equipped !== false;
          const layers = armorLayers(a, cat, () => 100);
          return (
            <div key={a.id} className="space-y-2 border border-line/15 p-3" data-testid="body-armor">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="font-head text-xl font-bold">{a.name}</h3>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4 accent-[var(--crimson)]" checked={equipped}
                    onChange={(e) => set({ armor: { ...s.armor, [a.id]: { con: s.armor[a.id]?.con ?? {}, equipped: e.target.checked } } })} />
                  {t("Worn")}
                </label>
                <button type="button" className="btn-ghost px-3 py-1 text-sm" onClick={() => set({ armor: { ...s.armor, [a.id]: { equipped, con: {} } } })}>{t("Repair all to 100")}</button>
              </div>
              {!zones.length && <p className="text-sm text-muted">{t("No coverage set: open the armour type in the rules and set its coverage per zone.")}</p>}
              {zones.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-muted">
                        <th className="py-1 pr-3 font-normal">{t("Zone")}</th>
                        <th className="py-1 pr-3 font-normal">{t("Coverage")}</th>
                        {layers.map((l) => <th key={l.id} className="py-1 pr-3 font-normal">{l.name || t("Condition")} <span className="text-[0.8rem]" data-no-i18n>(AR {fmt(l.ar["*"] ?? 0)})</span></th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {zones.map((z) => (
                        <tr key={z} className="border-t border-line/10">
                          <td className="py-1 pr-3">{t(ZONE_INFO[z].label)}</td>
                          <td className="py-1 pr-3">{d.coverage?.[z]}%</td>
                          {layers.map((l) => {
                            const c = conOf(a.id, z, l.id);
                            return (
                              <td key={l.id} className="py-1 pr-3">
                                <div className="flex items-center gap-1">
                                  <input aria-label={`${t(ZONE_INFO[z].label)} ${l.name} CON`} type="number" min={0} max={100} className={`input w-20 py-1 ${c < 40 ? "text-bad" : ""}`} value={c} onChange={(e) => setCon(a.id, z, l.id, Number(e.target.value) || 0)} />
                                  <span className="text-[0.8rem] text-muted">×{fmt(conditionFactor(c, settings.curve), 2)}</span>
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
        <p className="text-[0.85rem] text-muted">{t("Every zone keeps its own condition: a hit on the chest doesn't wear the abdomen section of the same vest. Field repairs restore part of it, workshop repairs most or all.")}</p>
      </section>

      {/* Injuries */}
      <section className="card space-y-3">
        <h2 className="text-2xl font-bold">{t("Injuries")}</h2>
        {!s.injuries.length && <p className="text-muted">{t("No injuries.")}</p>}
        {s.injuries.map((i, n) => (
          <div key={i.id} className={`grid gap-2 border border-line/15 p-3 sm:grid-cols-6 ${i.status === "healed" ? "opacity-60" : ""}`} data-testid="injury-row">
            <div>
              <label className="label" htmlFor={`${uid}-iz-${i.id}`}>{t("Zone")}</label>
              <select id={`${uid}-iz-${i.id}`} className="input" value={i.zone} onChange={(e) => setInj(n, { zone: e.target.value as Injury["zone"] })}>
                {ZONES.map((z) => <option key={z} value={z}>{t(ZONE_INFO[z].label)}</option>)}
                <option value="body">{t("Whole body")}</option>
              </select>
            </div>
            <div className="sm:col-span-2"><label className="label" htmlFor={`${uid}-it-${i.id}`}>{t("Injury")}</label><input id={`${uid}-it-${i.id}`} className="input" value={i.type} onChange={(e) => setInj(n, { type: e.target.value })} /></div>
            <div>
              <label className="label" htmlFor={`${uid}-is-${i.id}`}>{t("Severity")}</label>
              <select id={`${uid}-is-${i.id}`} className="input" value={i.severity} onChange={(e) => setInj(n, { severity: e.target.value })}>
                {!SEVERITIES.includes(i.severity as never) && <option value={i.severity}>{i.severity || "—"}</option>}
                {SEVERITIES.map((x) => <option key={x} value={x}>{t(x)}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor={`${uid}-ib-${i.id}`}>{t("Bleeding")}</label>
              <select id={`${uid}-ib-${i.id}`} className="input" value={i.bleed} onChange={(e) => setInj(n, { bleed: Number(e.target.value) })}>
                {!BLEEDING.some((b) => b.rate === i.bleed) && <option value={i.bleed} data-no-i18n>{i.bleed} BP</option>}
                {BLEEDING.map((b) => <option key={b.key} value={b.rate}>{t(b.label)}{b.rate ? ` (${b.rate})` : ""}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor={`${uid}-ist-${i.id}`}>{t("Status")}</label>
              <select id={`${uid}-ist-${i.id}`} className="input" value={i.status} onChange={(e) => setInj(n, { status: e.target.value })}>
                {["active", "treated", "healed", "permanent"].map((x) => <option key={x} value={x}>{t(STATUS_LABEL[x]!)}</option>)}
              </select>
            </div>
            <div className="sm:col-span-3"><label className="label" htmlFor={`${uid}-ie-${i.id}`}>{t("Functional effect")}</label><input id={`${uid}-ie-${i.id}`} className="input" value={i.effect} onChange={(e) => setInj(n, { effect: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor={`${uid}-in-${i.id}`}>{t("Notes")}</label><input id={`${uid}-in-${i.id}`} className="input" value={i.note} onChange={(e) => setInj(n, { note: e.target.value })} /></div>
            <div className="flex items-end"><button type="button" className="btn-ghost btn-danger w-full" onClick={() => set({ injuries: s.injuries.filter((_, j) => j !== n) })}>{t("Remove")}</button></div>
          </div>
        ))}
        <button type="button" className="btn-ghost" onClick={() => set({ injuries: [...s.injuries, { id: newId(), zone: "chest", type: "", severity: "Minor", bleed: 0, effect: "", status: "active", note: "", at: new Date().toISOString() }] })}>
          {t("+ Injury")}
        </button>
        <p className="text-[0.85rem] text-muted">{t("Several injuries in one zone: use the most severe penalty and add only smaller side effects (a cut on a broken arm still bleeds).")}</p>
      </section>

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 border border-line/20 bg-panel/95 p-3 backdrop-blur">
        <button type="button" className="btn" onClick={save} disabled={saving} data-testid="body-save">{saving ? t("Saving…") : t("Save")}</button>
        {msg?.error && <p className="text-sm text-bad">{msg.error}</p>}
        {msg?.ok && <p className="text-sm text-good">{t("Saved.")}</p>}
        <p className="ml-auto text-sm text-muted">{t("{n} active injuries", { n: s.injuries.filter((i) => i.status === "active").length })}</p>
      </div>
    </div>
  );
}

const TRACKS_LABEL: Record<string, string> = { blood: "Blood loss (BP)", rad: "Radiation (RP)", chem: "Chemical exposure", fatigue: "Fatigue (0–5)" };
const STATUS_LABEL: Record<string, string> = { active: "Active", treated: "Treated", healed: "Healed", permanent: "Permanent" };
