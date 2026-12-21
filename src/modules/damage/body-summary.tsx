import { getT } from "@/i18n/server";
import type { DcsCharacter } from "./data";
import { StatusChip } from "./status-ui";
import { bleedRate, hpBand, INFECTION, trackStage, ZONE_INFO, ZONES, type ArmorDcs, type Zone } from "./dcs";

/** Lowest condition of an armour item over the zones it covers. */
function worstCon(c: DcsCharacter, id: string, dcs: ArmorDcs): number {
  const zones = ZONES.filter((z) => (Number(dcs.coverage?.[z]) || 0) > 0);
  let low = 100;
  for (const z of zones) for (const v of Object.values(c.state.armor[id]?.con[z as Zone] ?? {})) low = Math.min(low, v);
  return low;
}

/**
 * A character's HP, tracks, armour and injuries at a glance (read only).
 * On the GM's damage page and on the character's own page.
 */
export async function BodySummary({ c, compact = false }: { c: DcsCharacter; compact?: boolean }) {
  const t = await getT();
  const band = hpBand(c.hp, c.hpMax);
  const tr = c.state.tracks;
  const active = c.state.injuries.filter((i) => i.status === "active" || i.status === "permanent");
  const rate = bleedRate(c.state);
  const tracks = [
    tr.blood ? `${t("Blood loss")} ${tr.blood} BP (${t(trackStage("blood", tr.blood))})` : null,
    rate ? t("bleeding {n} BP / round", { n: rate }) : null,
    tr.rad ? `${t("Radiation")} ${tr.rad} RP (${t(trackStage("rad", tr.rad))})` : null,
    tr.chem ? `${t("Chemical exposure")} ${tr.chem}` : null,
    tr.fatigue ? `${t("Fatigue")} ${tr.fatigue} (${t(trackStage("fatigue", tr.fatigue))})` : null,
    tr.infection ? t(INFECTION[tr.infection]!) : null,
  ].filter(Boolean);
  return (
    <div className="space-y-2 text-sm" data-testid="body-summary">
      <div className="flex items-baseline gap-3">
        <span className="font-head text-3xl font-bold text-accent">{c.hp}</span>
        <span className="text-muted" data-no-i18n>/ {c.hpMax} HP</span>
        <span className="chip">{t(band.state)}</span>
      </div>
      <div className="h-2 border border-line/20 bg-panel-2"><div className="h-full bg-crimson" style={{ width: `${Math.min(100, (c.hp / c.hpMax) * 100)}%` }} /></div>
      {c.mindMax !== null && c.mind !== null && (
        <>
          <div className="flex items-baseline gap-3" data-testid="mind-summary">
            <span className="font-head text-2xl font-bold">{c.mind}</span>
            <span className="text-muted">/ {c.mindMax} {t("Mind")}</span>
          </div>
          <div className="h-2 border border-line/20 bg-panel-2"><div className="h-full bg-accent" style={{ width: `${Math.min(100, (c.mind / Math.max(1, c.mindMax)) * 100)}%` }} /></div>
        </>
      )}
      {c.statuses.length > 0 && (
        <div className="flex flex-wrap gap-1.5" data-testid="summary-statuses">
          {c.statuses.map((s) => <StatusChip key={s.entryId} s={s} />)}
        </div>
      )}
      {tracks.length > 0 && <p>{tracks.join(" · ")}</p>}
      {c.armor.length > 0 && (
        <p className="text-muted">
          {c.armor.map((a) => {
            const low = worstCon(c, a.id, (a.dcs ?? {}) as ArmorDcs);
            const off = c.state.armor[a.id]?.equipped === false;
            return `${a.name}${off ? ` (${t("not worn")})` : low < 100 ? ` CON ${low}` : ""}`;
          }).join(" · ")}
        </p>
      )}
      {active.length > 0 && (
        <ul className={compact ? "" : "space-y-0.5"}>
          {(compact ? active.slice(0, 3) : active).map((i) => (
            <li key={i.id}>
              <b>{i.zone === "body" ? t("Whole body") : t(ZONE_INFO[i.zone].label)}:</b> {i.type || t("Injury")} ({t(i.severity)}){i.bleed ? ` · ${i.bleed} BP` : ""}{!compact && i.effect ? ` · ${i.effect}` : ""}
            </li>
          ))}
          {compact && active.length > 3 && <li className="text-muted">{t("+{n} more", { n: active.length - 3 })}</li>}
        </ul>
      )}
    </div>
  );
}
