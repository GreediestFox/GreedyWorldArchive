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
        {opt("attack", "Attack roll", [["d20", "d20 + Accuracy against Evade (EP01)"], ["range", "d100 against the weapon's range zone, less dodge %"]])}
        {opt("multi", "Several armour items on one zone", [["best", "Best single item (Core Rules)"], ["stack", "All stacked like layers (DCS spec)"]])}
        {opt("curve", "Condition to AR", [["linear", "AR × CON / 100 (Formula Sheet)"], ["curve", "Condition curve (DCS spec)"]])}
        {opt("wear", "Armour wear", [["simple", "ceil(A / 10), +1 on penetration, max 5 (Formula Sheet)"], ["durability", "A × I × (1 + P) / DUR (DCS spec)"]])}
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
