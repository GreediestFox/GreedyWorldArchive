"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { saveDcsSettings } from "./actions";
import type { DcsSettings } from "./dcs";

/** GM: the campaign's choices where the EP01 documents leave it open or disagree. */
export function DcsSettingsForm({ campaignId, settings }: { campaignId: string; settings: DcsSettings }) {
  const t = useT();
  const uid = useId();
  const router = useRouter();
  const [s, setS] = useState(settings);
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (p: Partial<DcsSettings>) => { setS((x) => ({ ...x, ...p })); setMsg(null); };
  const opt = <K extends keyof DcsSettings>(k: K, label: string, options: [DcsSettings[K], string][]) => (
    <div>
      <label className="label" htmlFor={`${uid}-${k}`}>{t(label)}</label>
      <select id={`${uid}-${k}`} className="input" value={String(s[k])} onChange={(e) => set({ [k]: e.target.value } as Partial<DcsSettings>)}>
        {options.map(([v, l]) => <option key={String(v)} value={String(v)}>{t(l)}</option>)}
      </select>
    </div>
  );
  return (
    <div className="space-y-3" data-testid="dcs-settings">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${uid}-hp`}>{t("Default max HP")}</label>
          <input id={`${uid}-hp`} type="number" className="input" value={s.hp} onChange={(e) => set({ hp: Number(e.target.value) || 50 })} />
        </div>
        {opt("attack", "Attack roll", [["range", "d100 against the weapon's hit % on the target's tile, less dodge %"], ["d20", "d20 + Accuracy against Evade (EP01)"]])}
        {opt("multi", "Several armour items on one zone", [["best", "Best single item (Core Rules)"], ["stack", "All stacked like layers (DCS spec)"]])}
        {opt("curve", "Condition to AR", [["linear", "AR × CON / 100 (Formula Sheet)"], ["curve", "Condition curve (DCS spec)"]])}
        {opt("wear", "Armour wear", [["simple", "ceil(A / 10), +1 on penetration, max 5 (Formula Sheet)"], ["durability", "A × I × (1 + P) / DUR (DCS spec)"]])}
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label" htmlFor={`${uid}-mh`}>{t("Most hits per burst")}</label><input id={`${uid}-mh`} type="number" min={1} max={30} className="input" value={s.maxHits} onChange={(e) => set({ maxHits: Number(e.target.value) || 5 })} data-testid="set-max-hits" /></div>
          <div>
            <label className="label" htmlFor={`${uid}-jam`}>{t("Guns can jam")}</label>
            <select id={`${uid}-jam`} className="input" value={s.jam ? "1" : "0"} onChange={(e) => set({ jam: e.target.value === "1" })} data-testid="set-jam">
              <option value="1">{t("Yes (by the gun's condition)")}</option>
              <option value="0">{t("No")}</option>
            </select>
          </div>
        </div>
        <div>
          <label className="label" htmlFor={`${uid}-gunWear`}>{t("Guns: durability lost per 10 rounds fired, %")}</label>
          <input id={`${uid}-gunWear`} type="number" min={0} max={10} step="0.1" className="input" value={s.gunWear} onChange={(e) => set({ gunWear: Number(e.target.value) })} data-testid="set-gunWear" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label" htmlFor={`${uid}-coverLow`}>{t("Low cover: − hit %")}</label><input id={`${uid}-coverLow`} type="number" step="1" className="input" value={s.coverLow} onChange={(e) => set({ coverLow: Number(e.target.value) })} data-testid="set-coverLow" /></div>
          <div><label className="label" htmlFor={`${uid}-coverFull`}>{t("Full cover: − hit %")}</label><input id={`${uid}-coverFull`} type="number" step="1" className="input" value={s.coverFull} onChange={(e) => set({ coverFull: Number(e.target.value) })} data-testid="set-coverFull" /></div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label" htmlFor={`${uid}-aim`}>{t("Aimed shot: − hit %")}</label><input id={`${uid}-aim`} type="number" step="1" className="input" value={s.aim} onChange={(e) => set({ aim: Number(e.target.value) })} data-testid="set-aim" /></div>
          <div><label className="label" htmlFor={`${uid}-reflexDc`}>{t("Arm hit: Reflex save DC")}</label><input id={`${uid}-reflexDc`} type="number" step="1" className="input" value={s.reflexDc} onChange={(e) => set({ reflexDc: Number(e.target.value) })} data-testid="set-reflexDc" /></div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label" htmlFor={`${uid}-pointBlank`}>{t("Point blank up to tile (guns)")}</label><input id={`${uid}-pointBlank`} type="number" step="1" className="input" value={s.pointBlank} onChange={(e) => set({ pointBlank: Number(e.target.value) })} data-testid="set-pointBlank" /></div>
          <div><label className="label" htmlFor={`${uid}-pointBlankMult`}>{t("Point blank damage ×")}</label><input id={`${uid}-pointBlankMult`} type="number" step="0.1" className="input" value={s.pointBlankMult} onChange={(e) => set({ pointBlankMult: Number(e.target.value) })} data-testid="set-pointBlankMult" /></div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label" htmlFor={`${uid}-headMult`}>{t("Head hit damage ×")}</label><input id={`${uid}-headMult`} type="number" step="0.1" className="input" value={s.headMult} onChange={(e) => set({ headMult: Number(e.target.value) })} data-testid="set-headMult" /></div>
          <div><label className="label" htmlFor={`${uid}-armMult`}>{t("Arm hit damage ×")}</label><input id={`${uid}-armMult`} type="number" step="0.1" className="input" value={s.armMult} onChange={(e) => set({ armMult: Number(e.target.value) })} data-testid="set-armMult" /></div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label" htmlFor={`${uid}-ap`}>{t("Actions per round")}</label><input id={`${uid}-ap`} type="number" step="1" className="input" value={s.ap} onChange={(e) => set({ ap: Number(e.target.value) })} data-testid="set-ap" /></div>
          <div><label className="label" htmlFor={`${uid}-move`}>{t("Moves per round")}</label><input id={`${uid}-move`} type="number" step="1" className="input" value={s.move} onChange={(e) => set({ move: Number(e.target.value) })} data-testid="set-move" /></div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div><label className="label" htmlFor={`${uid}-burstRounds`}>{t("Burst: rounds")}</label><input id={`${uid}-burstRounds`} type="number" step="1" className="input" value={s.burstRounds} onChange={(e) => set({ burstRounds: Number(e.target.value) })} data-testid="set-burstRounds" /></div>
          <div><label className="label" htmlFor={`${uid}-burstPenalty`}>{t("Burst: − hit %")}</label><input id={`${uid}-burstPenalty`} type="number" step="1" className="input" value={s.burstPenalty} onChange={(e) => set({ burstPenalty: Number(e.target.value) })} data-testid="set-burstPenalty" /></div>
          <div><label className="label" htmlFor={`${uid}-burstMult`}>{t("Burst: damage ×")}</label><input id={`${uid}-burstMult`} type="number" step="0.1" className="input" value={s.burstMult} onChange={(e) => set({ burstMult: Number(e.target.value) })} data-testid="set-burstMult" /></div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label" htmlFor={`${uid}-autoPenalty`}>{t("Automatic: − hit %")}</label><input id={`${uid}-autoPenalty`} type="number" step="1" className="input" value={s.autoPenalty} onChange={(e) => set({ autoPenalty: Number(e.target.value) })} data-testid="set-autoPenalty" /></div>
          <div><label className="label" htmlFor={`${uid}-autoMult`}>{t("Automatic: damage ×")}</label><input id={`${uid}-autoMult`} type="number" step="0.1" className="input" value={s.autoMult} onChange={(e) => set({ autoMult: Number(e.target.value) })} data-testid="set-autoMult" /></div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label" htmlFor={`${uid}-rmin`}>{t("Lowest RES %")}</label><input id={`${uid}-rmin`} type="number" className="input" value={s.resMin} onChange={(e) => set({ resMin: Number(e.target.value) })} /></div>
          <div><label className="label" htmlFor={`${uid}-rmax`}>{t("Highest RES %")}</label><input id={`${uid}-rmax`} type="number" className="input" value={s.resMax} onChange={(e) => set({ resMax: Number(e.target.value) })} /></div>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" className="btn" disabled={pending} onClick={() => start(async () => { const r = await saveDcsSettings(campaignId, s); if (r.error) setMsg({ error: r.error }); else { setMsg({ ok: true }); router.refresh(); } })}>
          {pending ? t("Saving…") : t("Save settings")}
        </button>
        {msg?.error && <p className="text-sm text-bad">{msg.error}</p>}
        {msg?.ok && <p className="text-sm text-good">{t("Saved.")}</p>}
      </div>
    </div>
  );
}
