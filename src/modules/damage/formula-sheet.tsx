import { getT } from "@/i18n/server";
import { ConditionTable } from "@/modules/rules/condition-ui";
import {
  BLEEDING, CONDITION_CURVE, COVER, CRIT_TABLE, DEFAULT_SETTINGS, fmt, HP_BANDS, INJURY_GRADES, IP_SEVERITY, MOD_NAMES, NO_MODS,
  resolveHit, TRACKS, ZONE_DE, ZONE_INFO, ZONES, type DcsSettings,
} from "./dcs";

type Row = [string, string, string?];

function F({ children }: { children: string }) {
  return <code className="block whitespace-pre-wrap border-l-2 border-accent/70 bg-panel-2 px-3 py-1.5 font-mono text-[0.95rem]" data-no-i18n>{children}</code>;
}

/**
 * The EP01 DCS formula sheet for the GM to look things up when players ask
 * how a number came about. Follows "EP01 DCS Formula Sheet v1" and adds the
 * parts of the full DCS spec the site uses. Shows which campaign settings
 * are on, and the worked example is worked out live by the same code the
 * hit calculator uses.
 */
export async function FormulaSheet({ settings }: { settings: DcsSettings }) {
  const t = await getT();
  const on = (x: boolean) => (x ? <span className="chip ml-2 text-accent">{t("used in this campaign")}</span> : <span className="chip ml-2 text-muted">{t("not used (setting)")}</span>);
  const ex = resolveHit({
    settings: { ...DEFAULT_SETTINGS, multi: settings.multi },
    zone: "chest",
    raw: 18,
    parts: [{ type: "ballistic", name: "Ballistic", share: 1, impact: 0.8 }],
    pen: 0.25,
    penFlat: 1,
    items: [{ id: "vest", name: "Ballistic vest", coverage: 90, covered: true, layers: [{ id: "m", name: "", material: "", ar: { "*": 8 }, res: { ballistic: 0.2 }, durability: 100, con: 100 }] }],
    mods: NO_MODS,
    hpBefore: 50,
    hpMax: 50,
  });

  const sections: { id: string; title: string }[] = [
    { id: "symbols", title: "Symbols" },
    { id: "order", title: "Order of a hit" },
    { id: "dice", title: "Dice" },
    { id: "attack", title: "Attack and Evade" },
    { id: "zones", title: "Hit zones" },
    { id: "armour", title: "Armour" },
    { id: "layers", title: "Layers and materials" },
    { id: "hp", title: "Hit points" },
    { id: "wear", title: "Armour wear" },
    { id: "injury", title: "Injuries" },
    { id: "tracks", title: "Bleeding, radiation, fatigue" },
    { id: "perks", title: "Perks" },
    { id: "example", title: "Worked example" },
    { id: "open", title: "Open points" },
  ];

  const symbols: Row[] = [
    ["HP", "Hit points: overall ability to keep going; human reference 50."],
    ["D_raw", "Raw weapon damage: the sum of the damage dice."],
    ["D_remaining", "Damage left after the armour's flat absorption (at least 0)."],
    ["D_pre_round", "Damage after resistance, before rounding (may have decimals)."],
    ["D_final", "Final damage taken off HP: a whole number, at least 0."],
    ["AR_base", "Base armour rating of the armour against the incoming damage type."],
    ["AR_current", "AR after condition."],
    ["AR_effective", "AR left after penetration (at least 0)."],
    ["CON", "Armour condition 0–100: 100 pristine, 0 destroyed."],
    ["P", "Percentage penetration as a decimal: 25% = 0.25."],
    ["P_flat", "Flat penetration: AR points bypassed after P."],
    ["RES", "Resistance as a decimal; negative means a weakness."],
    ["A", "Damage absorbed by the armour: min(D_raw, AR_effective)."],
    ["W", "Condition points the armour loses from one hit."],
    ["I", "Impact factor of the damage type (durability wear)."],
    ["DUR", "Durability of a material (durability wear)."],
    ["T_zone", "Injury Point threshold of a hit zone."],
  ];

  return (
    <div className="grid gap-8 lg:grid-cols-[14rem_minmax(0,1fr)]" data-testid="formula-sheet">
      <nav className="space-y-1 self-start lg:sticky lg:top-20" aria-label={t("Contents")}>
        {sections.map((s, i) => (
          <a key={s.id} href={`#${s.id}`} className="flex gap-2 py-0.5 hover:text-accent">
            <span className="w-6 text-right font-head text-muted">{i + 1}</span>{t(s.title)}
          </a>
        ))}
      </nav>

      <div className="min-w-0 space-y-10 [&_h2]:scroll-mt-24">
        <p className="text-sm text-muted">
          {t("Game mechanics, not real-world medicine or ballistics. Percentages are decimals in the formulas (25% = 0.25). Keep every decimal until the final damage, then round once, .5 up. Values marked max(0, …) never go below zero.")}
        </p>

        <section className="space-y-3">
          <h2 id="symbols" className="section-title">{t("Symbols")}</h2>
          <table className="w-full text-sm">
            <tbody>
              {symbols.map(([s, d]) => (
                <tr key={s} className="border-b border-line/10"><td className="w-36 py-1 pr-3 font-mono text-accent" data-no-i18n>{s}</td><td className="py-1">{t(d)}</td></tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="space-y-3">
          <h2 id="order" className="section-title">{t("Order of a hit")}</h2>
          <ol className="list-decimal space-y-1 pl-6">
            {[
              "Attack roll against Effective Evade.",
              "If it hits, roll the hit zone (d100), unless the attack was aimed.",
              "For each armour item on that zone: coverage roll (d100 ≤ coverage).",
              "Roll the weapon's damage: D_raw.",
              "Current AR from base AR and condition.",
              "Percentage penetration first, then flat penetration: AR_effective.",
              "Flat absorption: subtract AR_effective.",
              "Resistance of the same damage type.",
              "Round once: D_final.",
              "Take D_final off HP and check the HP state.",
              "Injury checks and critical effects.",
              "Condition loss for the armour that absorbed the hit.",
              "Write it down (the site keeps every step in the hit log).",
            ].map((x) => <li key={x}>{t(x)}</li>)}
          </ol>
        </section>

        <section className="space-y-3">
          <h2 id="dice" className="section-title">{t("Dice")}</h2>
          <F>{"E(d_s) = (s + 1) / 2\nE(nd_s) = n × (s + 1) / 2\nMinimum = n   Maximum = n × s"}</F>
          <p className="text-sm">{t("3d8 averages 3 × 4.5 = 13.5; 4d8 goes from 4 to 32 and averages 18.")}</p>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted"><th className="font-normal">{t("Weapon class")}</th><th className="font-normal">{t("Damage")}</th><th className="font-normal">{t("Average")}</th><th className="font-normal">{t("Share of 50 HP")}</th></tr></thead>
            <tbody data-no-i18n>
              {([["Small pistol", "2d6", 7], ["Heavy pistol", "2d8", 9], ["Submachine gun", "2d8", 9], ["Assault rifle", "3d8", 13.5], ["Battle rifle", "3d10", 16.5], ["Shotgun, medium range", "3d8", 13.5], ["Shotgun, close range", "4d8", 18], ["Sniper rifle", "3d12", 19.5], ["Heavy machine gun", "4d10", 22]] as [string, string, number][]).map(([w, d, a]) => (
                <tr key={w} className="border-b border-line/10"><td className="py-0.5">{t(w)}</td><td className="font-mono">{d}</td><td>{a}</td><td>{fmt((a / 50) * 100)}%</td></tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="space-y-3">
          <h2 id="attack" className="section-title">{t("Attack and Evade")}</h2>
          <F>{"Attack Total = d20 + Accuracy\nBase Evade = 10 + Agility + Defensive Equipment Modifier\nHit if Attack Total ≥ Effective Evade"}</F>
          <p className="text-sm">{t("A natural 20 is a critical candidate and a natural 1 a critical failure candidate, whatever the modifiers. Armour does not decide whether a hit lands, only how much gets through; heavy armour can lower Evade.")}</p>
          <table className="w-full text-sm">
            <tbody>
              {COVER.filter((c) => c.key !== "none").map((c) => (
                <tr key={c.key} className="border-b border-line/10"><td className="py-0.5 pr-3">{t(c.label)}</td><td>{c.evade ? `+${c.evade} Evade` : t("A blocked line of fire can't be hit directly.")}</td></tr>
              ))}
              <tr className="border-b border-line/10"><td className="py-0.5 pr-3">{t("Suppressed and exposed")}</td><td>{t("−2 to selected precise actions; not automatically an Evade penalty.")}</td></tr>
            </tbody>
          </table>
        </section>

        <section className="space-y-3">
          <h2 id="zones" className="section-title">{t("Hit zones")}</h2>
          <table className="w-full text-sm">
            <thead data-no-i18n><tr className="text-left text-muted"><th className="font-normal">d100</th><th className="font-normal">{t("Zone")}</th><th className="font-normal">{t("Chance")}</th><th className="font-normal">{t("Injury check at")}</th><th className="font-normal">T_zone</th></tr></thead>
            <tbody>
              {ZONES.map((z) => {
                const i = ZONE_INFO[z];
                return (
                  <tr key={z} className="border-b border-line/10">
                    <td className="py-0.5 font-mono">{String(i.from).padStart(2, "0")}–{i.to}</td>
                    <td>{t(i.label)} <span className="text-muted" data-no-i18n>({ZONE_DE[z]})</span></td>
                    <td>{i.to - i.from + 1}%</td>
                    <td>{i.threshold}</td>
                    <td>{i.tzone}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="text-sm">{t("Roll the zone only after a hit. An aimed attack picks the zone at an attack penalty the GM sets. The GM may shift the bands for posture, cover or movement.")}</p>
        </section>

        <section className="space-y-3">
          <h2 id="armour" className="section-title">{t("Armour")}</h2>
          <p className="text-sm font-bold">{t("Coverage")}</p>
          <F>{"covered if d100 ≤ coverage %\nnot covered → that item gives AR = 0 and RES = 0 for this hit"}</F>
          <p className="text-sm font-bold">{t("Current armour rating")}</p>
          <F>{"AR_current = AR_base × (CON / 100)"}</F>{on(settings.curve === "linear")}
          <F>{"AR_current = AR_base × C_factor(CON)"}</F>{on(settings.curve === "curve")}
          <p className="text-sm">{t("C_factor (condition curve), linear in between:")} <span className="font-mono" data-no-i18n>{CONDITION_CURVE.map(([c, f]) => `${c} → ${f}`).join(" · ")}</span></p>
          <p className="text-sm font-bold">{t("Penetration, absorption, resistance")}</p>
          <F>{"AR_effective = max(0, AR_current × (1 − P) − P_flat)\nD_remaining = max(0, D_raw − AR_effective)\nD_pre_round = D_remaining × (1 − RES)\nD_final = max(0, round_half_up(D_pre_round))\nNo armour on the zone: D_final = D_raw"}</F>
          <p className="text-sm">{t("Percentage penetration before flat penetration; flat absorption before resistance; AR and RES of the same damage type.")}</p>
          <p className="text-sm font-bold">{t("Several armour items on one zone")}</p>
          <p className="text-sm">{t("Best single item: the item that lets the least damage through applies.")}{on(settings.multi === "best")}</p>
          <p className="text-sm">{t("Stacked: all covering items count like layers of one armour.")}{on(settings.multi === "stack")}</p>
          <table className="w-full text-sm">
            <thead data-no-i18n><tr className="text-left text-muted"><th className="font-normal">{t("Armour category")}</th><th className="font-normal">AR</th></tr></thead>
            <tbody>
              {([["No armour", "0"], ["Heavy clothing / improvised protection", "1–2"], ["Light protective clothing", "3"], ["Light ballistic vest", "4–5"], ["Medium ballistic vest", "6–8"], ["Heavy ballistic vest", "9–11"], ["Military full-body armour", "12–15"], ["Advanced composite armour", "16–20"]] as [string, string][]).map(([a, v]) => (
                <tr key={a} className="border-b border-line/10"><td className="py-0.5">{t(a)}</td><td className="font-mono">{v}</td></tr>
              ))}
            </tbody>
          </table>
          <table className="w-full text-sm">
            <thead data-no-i18n><tr className="text-left text-muted"><th className="font-normal">{t("Ammunition class")}</th><th className="font-normal">P</th><th className="font-normal">P_flat</th></tr></thead>
            <tbody>
              {([["Light pistol class", "0.00", "0"], ["Standard pistol class", "0.05", "0"], ["High-velocity class", "0.15", "1"], ["Standard rifle class", "0.25", "1"], ["Armour-piercing class", "0.45", "3"], ["Advanced penetrator class", "0.60", "4"]] as [string, string, string][]).map(([a, p, f]) => (
                <tr key={a} className="border-b border-line/10"><td className="py-0.5">{t(a)}</td><td className="font-mono">{p}</td><td className="font-mono">{f}</td></tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="space-y-3">
          <h2 id="layers" className="section-title">{t("Layers and materials")}</h2>
          <F>{"AR_current = Σ AR_layer\nRES_total = Σ(AR_layer × RES_layer) / Σ AR_layer   (Σ AR_layer = 0 → RES_total = 0)"}</F>
          <p className="text-sm">{t("Each layer has its own material, AR and condition. The material gives the resistance per damage type; a layer can override it. Resistance is averaged by AR so it can't pile up without limit.")}</p>
          <p className="text-sm">{t("Resistance limits in this campaign: {min}% to +{max}%.", { min: settings.resMin, max: settings.resMax })}</p>
          <p className="text-sm font-bold">{t("Mixed damage")}</p>
          <F>{"D_part = D_raw × share   P_flat_part = P_flat × share\nD_pre_round = Σ D_pre_round_part, then round once"}</F>
        </section>

        <section className="space-y-3">
          <h2 id="hp" className="section-title">{t("Hit points")}</h2>
          <F>{"HP_after = max(0, HP_before − D_final)\nHP loss % = (D_final / HP_max) × 100"}</F>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted"><th className="font-normal">{t("HP (of 50)")}</th><th className="font-normal">{t("State")}</th><th className="font-normal">{t("Effect")}</th></tr></thead>
            <tbody>
              {HP_BANDS.map((b, i) => (
                <tr key={b.state} className="border-b border-line/10"><td className="py-0.5 font-mono">{b.min === 0 ? "0" : `${b.min}–${i === 0 ? 50 : HP_BANDS[i - 1]!.min - 1}`}</td><td>{t(b.state)}</td><td>{t(b.effect)}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="text-sm">{t("HP are not anatomy. 0 HP is not automatic death. Healing HP does not remove injuries. Other maxima scale the bands.")}</p>
        </section>

        <section className="space-y-3">
          <h2 id="wear" className="section-title">{t("Armour wear")}</h2>
          <p className="text-sm font-bold">{t("Formula sheet")}{on(settings.wear === "simple")}</p>
          <F>{"A = min(D_raw, AR_effective)\nW_base = ceil(A / 10)            (A = 0 → no loss)\nW_candidate = W_base + 1          if it penetrates: D_raw > AR_effective and D_final > 0\nW = min(5, W_candidate)\nCON_after = max(0, CON_before − W)"}</F>
          <p className="text-sm font-bold">{t("Durability")}{on(settings.wear === "durability")}</p>
          <F>{"W = ceil(A × I × (1 + P) / DUR)"}</F>
          <p className="text-sm">{t("Impact factors: Slashing 0.5, Piercing 0.7, Bludgeoning 1.2, Ballistic 0.8, Explosive 1.5, Thermal 0.6, Energy 0.8, Chemical 0.5. Durability: Fabric 40, Leather 60, Chainmail 80, Ceramic 100, Steel 120, Composite 140, High-performance alloy 180.")}</p>
          <p className="text-sm">{t("Only armour that covered and absorbed the hit loses condition, only in the zone that was hit. Over several layers the loss is shared by how much each layer absorbed.")}</p>
        </section>

        <section className="space-y-3">
          <h2 id="gun-condition" className="section-title">{t("Condition of guns")}</h2>
          <ConditionTable />
          <p className="text-sm">{t("Every 10 rounds fired cost a gun {n} % durability. In a battle a jam costs 1 action.", { n: settings.gunWear })}</p>
        </section>

        <section className="space-y-3">
          <h2 id="injury" className="section-title">{t("Injuries")}</h2>
          <table className="w-full text-sm">
            <thead data-no-i18n><tr className="text-left text-muted"><th className="font-normal">D_final</th><th className="font-normal">{t("Grade")}</th><th className="font-normal">{t("Example")}</th></tr></thead>
            <tbody>
              {[...INJURY_GRADES].reverse().map((g, i, all) => (
                <tr key={g.grade} className="border-b border-line/10"><td className="py-0.5 font-mono">{g.min}{i < all.length - 1 ? `–${all[i + 1]!.min - 1}` : "+"}</td><td data-no-i18n>{g.grade}</td><td>{t(g.text)}</td></tr>
              ))}
            </tbody>
          </table>
          <F>{"Local injury check if D_final ≥ zone threshold\nIP = D_final / T_zone"}</F>
          <p className="text-sm" data-no-i18n>{IP_SEVERITY.map((s) => `IP ≥ ${s.min}: ${t(s.label)}`).join(" · ")} · {t("under 0.5: no automatic injury")}</p>
          <p className="text-sm">{t("Critical candidate: natural 20 on the attack, or 20 or more final damage. Roll d100:")}</p>
          <table className="w-full text-sm">
            <tbody>{CRIT_TABLE.map((c) => <tr key={c.from} className="border-b border-line/10"><td className="w-20 py-0.5 font-mono">{String(c.from).padStart(2, "0")}–{c.to}</td><td>{t(c.text)}</td></tr>)}</tbody>
          </table>
          <p className="text-sm">{t("These numbers say when to check, not what the injury is. The GM decides, by damage type and zone. A head hit is not automatically deadly.")}</p>
        </section>

        <section className="space-y-3">
          <h2 id="tracks" className="section-title">{t("Bleeding, radiation, fatigue")}</h2>
          <F>{"Bleeding Loss = Bleeding Rate × Rounds    (several wounds: rates add up)\nRadiation Gain = Exposure Rate × Exposure Time × (1 − Radiation Protection)"}</F>
          <p className="text-sm" data-no-i18n>{BLEEDING.filter((b) => b.rate).map((b) => `${t(b.label)} ${b.rate} BP`).join(" · ")}</p>
          <div className="grid gap-4 sm:grid-cols-3 text-sm">
            {(["blood", "rad", "fatigue"] as const).map((k) => (
              <div key={k}>
                <p className="font-bold">{t(TRACKS[k].label)}</p>
                <ul>{[...TRACKS[k].stages].reverse().map((s) => <li key={s.min}><span className="font-mono">{s.min}{TRACKS[k].unit ? ` ${TRACKS[k].unit}` : ""}</span>: {t(s.label)}</li>)}</ul>
              </div>
            ))}
          </div>
          <p className="text-sm">{t("Ordinary armour gives no radiation protection; sealed suits and shielding are separate equipment values.")}</p>
        </section>

        <section className="space-y-3">
          <h2 id="perks" className="section-title">{t("Perks")}</h2>
          <p className="text-sm">{t("Perks change armour through their bonuses in the rules database, never the armour's own values. Give a perk a bonus on one of these names:")}</p>
          <table className="w-full text-sm">
            <tbody data-no-i18n>
              {([
                [MOD_NAMES.ar.join(" / "), "Effective AR in percent: AR_effective × (1 + AR % / 100). Armor Training I +5."],
                [`${MOD_NAMES.res.join(" / ")}, <Type> RES %`, "Resistance in percent points, all types or one (e.g. Ballistisch RES %), within the limits."],
                [MOD_NAMES.wear.join(" / "), "Condition loss in percent: Field Engineer −20."],
                [`${MOD_NAMES.coverage.join(" / ")}, <Zone> Coverage %`, "Coverage in percent points, all zones or one (e.g. Head Coverage %)."],
              ] as [string, string][]).map(([n, d]) => (
                <tr key={n} className="border-b border-line/10"><td className="w-72 py-1 pr-3 font-mono text-accent">{n}</td><td>{t(d)}</td></tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="space-y-3">
          <h2 id="example" className="section-title">{t("Worked example")}</h2>
          <p className="text-sm">{t("An assault rifle (3d8, P 0.25, P_flat 1) rolls 18 against a pristine ballistic vest (AR 8, RES 0.20) on the chest of a 50 HP character.")}</p>
          <ol className="space-y-1">
            {ex.steps.filter((s) => s.calc || s.result).map((s, i) => (
              <li key={i} className="grid gap-x-3 border-b border-line/10 pb-1 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto]">
                <span>{t(s.title)}</span>
                <span className="font-mono text-[0.85rem]" data-no-i18n>{s.formula ? <span className="block text-muted">{s.formula}</span> : null}{s.calc}</span>
                <span className="font-head font-bold text-accent">{s.result ? t(s.result) : ""}</span>
              </li>
            ))}
          </ol>
          <p className="text-sm font-bold">{t("Result: {d} damage, HP 50 → {hp}; the vest loses {w} CON.", { d: ex.final, hp: ex.hpAfter, w: ex.wear.reduce((a, w) => a + w.loss, 0) })}</p>
          <p className="text-sm">{t("The same vest at CON 50 lets 13 through instead of 10: worn armour is felt at once.")}</p>
        </section>

        <section className="space-y-3">
          <h2 id="open" className="section-title">{t("Open points")}</h2>
          <ul className="list-disc space-y-1 pl-6 text-sm">
            {[
              "Whether critical hits multiply damage, add injury effects, or both (the site applies a weapon's critical multiplier only when the GM ticks it).",
              "Whether hit location is rolled for every attack.",
              "Burst and automatic fire: how many hits, without big dice pools.",
              "Explosion distance, cover and blast protection.",
              "HP recovery, stabilisation and long-term injuries.",
              "Exposure units and radiation decay.",
              "Load and carrying capacity against the Evade system.",
            ].map((x) => <li key={x}>{t(x)}</li>)}
          </ul>
        </section>
      </div>
    </div>
  );
}
