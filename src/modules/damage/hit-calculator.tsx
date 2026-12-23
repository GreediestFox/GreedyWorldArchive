"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { refKey } from "@/lib/formula";
import type { RuleEntry } from "@/modules/rules/types";
import { applyHit, combatStep, recordShots, type Spend } from "./actions";
import { ammoFits, isBallistic, magazineSize } from "@/modules/rules/ammo";
import { damageFactors, hitPenalty, isPointBlank, RANGE_COVER, reflexMod, reflexSave, zoneEffect, type CoverKey } from "./tactics";
import { FIRE_MODE_LABELS, fireModes, jamChance, resolveBullets, type FireMode } from "./ballistics";
import { fireBlock } from "./combat";
import { conditionAccuracy, conditionOf } from "@/modules/rules/condition";
import { durabilityOf } from "@/modules/rules/gear";
import { AMMO_EFFECT_INFO } from "./dcs-fields";
import type { DcsCharacter } from "./data";
import { linesOf, SaveRows, StatusChip, sticking } from "./status-ui";
import {
  ammoProfile, armorLayers, BLEEDING, catalog, COVER, coverageOf, critEffect, diceStats, fmt, hitChance, hpBand, NO_MODS, parseDice, resolveHit, zoneAt,
  rollDice, rollDie, SEVERITIES, weaponProfile, ZONE_INFO, ZONES, zoneForRoll,
  type ArmorDcs, type DcsSettings, type ItemIn, type WeaponDcs, type Zone,
} from "./dcs";

const MANUAL = "__manual";
/** Groups the hits of one burst in the hit log. */
const newAttackId = () => Math.random().toString(36).slice(2, 10);

/** Injury name suggested by damage type (English and German type names). */
const INJURY_BY_TYPE: Record<string, string> = {
  slashing: "Cut", schnitt: "Cut", hieb: "Cut",
  piercing: "Stab wound", stich: "Stab wound",
  bludgeoning: "Blunt trauma", wucht: "Blunt trauma",
  ballistic: "Gunshot wound", ballistisch: "Gunshot wound",
  explosive: "Blast injury", explosiv: "Blast injury",
  thermal: "Burn", thermisch: "Burn",
  energy: "Energy burn", energie: "Energy burn",
  chemical: "Chemical burn", chemisch: "Chemical burn",
};

function RollInput({ id, label, value, onChange, onRoll, sides, testId }: {
  id: string; label: string; value: string; onChange: (v: string) => void; onRoll: () => void; sides: string; testId?: string;
}) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="flex gap-1">
        <input id={id} type="number" className="input min-w-0" value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId} />
        <button type="button" className="btn-ghost shrink-0 px-3" onClick={onRoll} title={sides}>🎲 {sides}</button>
      </div>
    </div>
  );
}

/** One line per follow-up bullet: its roll, its chance after recoil, hit or miss. */
function BulletList({ shots, extra, setExtra, sides, byRange }: {
  shots: ReturnType<typeof resolveBullets>; extra: string[]; setExtra: (v: string[]) => void; sides: number; byRange: boolean;
}) {
  const t = useT();
  const set = (i: number, v: string) => { const x = extra.slice(); while (x.length < i) x.push(""); x[i] = v; setExtra(x); };
  return (
    <ol className="space-y-1 text-sm" data-testid="hit-bullets">
      {shots.bullets.map((b) => (
        <li key={b.i} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-2" data-testid="hit-bullet">
          <span className="font-sc text-muted">{t("Bullet {n}", { n: b.i + 1 })}</span>
          {b.i === 0 ? (
            <span className="font-mono" data-no-i18n>{b.roll ?? "—"}</span>
          ) : (
            <span className="flex gap-1">
              <input aria-label={t("Bullet {n}", { n: b.i + 1 })} type="number" className="input min-w-0 py-0.5" value={extra[b.i - 1] ?? ""} onChange={(e) => set(b.i - 1, e.target.value)} />
              <button type="button" className="btn-ghost px-2 py-0.5" onClick={() => set(b.i - 1, String(rollDie(sides)))}>🎲</button>
            </span>
          )}
          <span className="font-mono text-[0.8rem]" data-no-i18n>
            {byRange ? `≤ ${fmt(b.chance)} %` : `${b.total ?? "—"} / ${b.chance}`}
            {b.recoil ? ` (−${fmt(b.recoil)})` : ""}{" "}
            {b.roll !== null && <b className={b.hit ? "text-good" : "text-bad"}>{b.hit ? "✓" : b.capped ? t("max") : "✗"}</b>}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * GM side: register one hit and work it out step by step, as the formula
 * sheet does it by hand: attack against Evade, hit zone, coverage, armour
 * condition, penetration, absorption, resistance, final damage, HP, armour
 * wear and injury checks. Nothing changes until the GM presses Apply.
 */
export function HitCalculator({
  campaignId,
  settings,
  entries,
  characters,
  initialTarget,
  statuses = [],
}: {
  campaignId: string;
  settings: DcsSettings;
  entries: RuleEntry[];
  characters: DcsCharacter[];
  initialTarget: string | null;
  /** The campaign's status effects (for what weapons and ammunition cause). */
  statuses?: RuleEntry[];
}) {
  const t = useT();
  const uid = useId();
  const router = useRouter();
  const cat = useMemo(() => catalog(entries), [entries]);

  const [target, setTarget] = useState<string>(initialTarget && characters.some((c) => c.id === initialTarget) ? initialTarget : characters[0]?.id ?? MANUAL);
  const ch = characters.find((c) => c.id === target) ?? null;

  // Someone without a sheet (an NPC, a creature): HP and armour typed in.
  const [manualName, setManualName] = useState("");
  const [manualHp, setManualHp] = useState(String(settings.hp));
  const [manualMax, setManualMax] = useState(String(settings.hp));
  const [manualArmor, setManualArmor] = useState<Record<string, number>>({});

  // Attack
  const [useAttack, setUseAttack] = useState(true);
  const [d20, setD20] = useState("");
  const [accuracy, setAccuracy] = useState("0");
  const [agility, setAgility] = useState<string>(ch?.agility != null ? String(ch.agility) : "0");
  const [evadeExtra, setEvadeExtra] = useState("0");
  const [cover, setCover] = useState("none");
  // Range attack: cover takes hit % points off; flanking cancels it; an aimed shot costs some too.
  const [rCover, setRCover] = useState<CoverKey>("none");
  const [flanked, setFlanked] = useState(false);
  const [reflexRoll, setReflexRoll] = useState("");
  const [reflexManual, setReflexManual] = useState("10");
  // Attack by range: d100 against the zone chance of the weapon at this distance, less the target's dodge %.
  const byRange = settings.attack === "range";
  const [distance, setDistance] = useState("");
  const [zoneManual, setZoneManual] = useState("90");
  const [dodge, setDodge] = useState<string>(String(ch?.dodge ?? 0));
  const [chanceBonus, setChanceBonus] = useState("0");
  const [atk100, setAtk100] = useState("");

  // Zone
  const [d100, setD100] = useState("");
  const [zonePick, setZonePick] = useState<Zone | "">("");
  const zone: Zone | null = zonePick || (d100 ? zoneForRoll(Number(d100)) : null);

  // Attacker (optional): their weapons first, and Accuracy from [Treffsicherheit] + the weapon's Fertigkeit.
  const [attackerId, setAttackerId] = useState<string>("");
  const attacker = characters.find((c) => c.id === attackerId) ?? null;
  const handlingFor = (who: DcsCharacter | null, wid: string) => (who ? who.handling[wid] ?? null : null);

  // Weapon
  const [weaponId, setWeaponId] = useState<string>(cat.weapons[0]?.id ?? MANUAL);
  const handling = handlingFor(attacker, weaponId);
  function pickWeapon(wid: string, who: DcsCharacter | null = attacker) {
    setWeaponId(wid);
    setRaw("");
    setRolls([]);
    setAmmoChoice("");
    setFireMode("single");
    setRoundsOverride("");
    resetAttack();
    const h = handlingFor(who, wid);
    // The weapon's own Accuracy (rules entry) counts too: % points by range, points on the d20.
    const own = Number(((cat.weapons.find((w) => w.id === wid)?.dcs ?? {}) as WeaponDcs).accuracy) || 0;
    // The condition is added on its own below: it changes while a gun is fired.
    const b = (h ? h.bonus - h.condition : 0) + own;
    if (h || own) { setAccuracy(String(b)); setChanceBonus(String(b)); }
  }
  function pickAttacker(id: string) {
    setAttackerId(id);
    const who = characters.find((c) => c.id === id) ?? null;
    const theirs = who?.weapons[0]?.id;
    pickWeapon(theirs && !who.weapons.some((w) => w.id === weaponId) ? theirs : weaponId, who);
  }
  const weapon = cat.weapons.find((w) => w.id === weaponId) ?? null;

  // EP01 ballistics: a gun (weapon with a calibre) takes its damage from the ammunition.
  const gun = isBallistic(weapon ?? undefined);
  const gunInfo = gun && attacker ? attacker.guns?.[weaponId] ?? null : null;
  const fitting = gun ? cat.ammo.filter((a) => ammoFits(weapon!, a)) : [];
  const [ammoChoice, setAmmoChoice] = useState("");
  /** "" = what is loaded in the attacker's gun (counted), else that ammunition (not counted). */
  const fromMag = gun && !!gunInfo && ammoChoice === "";
  const ammoEntry = !gun ? null : fromMag ? cat.ammo.find((a) => a.id === gunInfo!.mag?.entryId) ?? null : fitting.find((a) => a.id === ammoChoice) ?? (gunInfo ? null : fitting[0] ?? null);
  const magLeft = fromMag ? gunInfo!.mag?.n ?? 0 : Infinity;
  const modes = fireModes(gun ? weapon : null, settings);
  const [fireMode, setFireMode] = useState<FireMode>("single");
  const mode = modes.find((m) => m.mode === fireMode) ?? modes[0]!;
  const [roundsOverride, setRoundsOverride] = useState("");
  const cap = gun ? magazineSize(weapon!) : 0;
  // Automatic empties the magazine: its size (or, with none set, what is in it).
  const modeRounds = mode.mode === "auto" ? cap || (Number.isFinite(magLeft) ? magLeft : 1) : mode.rounds;
  const rounds = Math.max(1, Math.min(999, Math.floor((mode.mode === "suppress" && Number(roundsOverride)) || modeRounds)));
  const suppress = mode.mode === "suppress";
  // Battle (GM runs it here for now): actions, Repetieren, forced Nachladen.
  const battle = settings.battle.active && !!attacker;
  const turn = attacker?.turn ?? null;
  const block = gun && fromMag
    ? fireBlock({ battle, ap: turn?.ap ?? 0, gun: { n: magLeft, cap, bolt: !!mode.bolt, cycle: !!gunInfo && !!turn?.cycle.includes(gunInfo.uid) }, rounds, needsFull: !!mode.full })
    : battle && (turn?.ap ?? 0) <= 0 ? "no-ap" : null;
  const noAmmo = gun && (!ammoEntry || magLeft < rounds || block === "reload" || block === "full");
  // The gun's condition: the attacker's own piece, else (an NPC's gun) the best this gun is found in.
  const condPct = !gun ? null : gunInfo ? gunInfo.cond : durabilityOf({}, weapon!)?.pct ?? null;
  const cond = condPct === null ? null : conditionOf(condPct);
  const condAcc = cond?.accuracy ?? 0;
  const jamPct = gun && settings.jam ? jamChance(weapon, condPct) : 0;
  const [jamRoll, setJamRoll] = useState("");
  const jammed = jamPct > 0 && jamRoll !== "" && Number(jamRoll) <= jamPct;
  const [extraRolls, setExtraRolls] = useState<string[]>([]);
  const [skipHits, setSkipHits] = useState("1");
  const [hitNo, setHitNo] = useState(0);
  const [spent, setSpent] = useState(false);
  const [attackId, setAttackId] = useState(newAttackId);
  const [ignite, setIgnite] = useState("");
  function resetAttack() {
    setJamRoll(""); setExtraRolls([]); setHitNo(0); setSpent(false); setAtk100(""); setD20(""); setSkipHits("1");
    setAttackId(newAttackId());
  }

  const prof = weapon ? weaponProfile(weapon, cat) : null;
  const [mDice, setMDice] = useState("3d8");
  const [mType, setMType] = useState(cat.types[0]?.name ?? "");
  const [mPen, setMPen] = useState("0");
  const [mFlat, setMFlat] = useState("0");
  const [raw, setRaw] = useState("");
  const [rolls, setRolls] = useState<number[]>([]);
  const [useCrit, setUseCrit] = useState(false);

  const [covRolls, setCovRolls] = useState<Record<string, string>>({});
  const [critRoll, setCritRoll] = useState("");

  // Injury to record
  const [addInjury, setAddInjury] = useState(false);
  const [injType, setInjType] = useState("");
  const [injSev, setInjSev] = useState("");
  const [injBleed, setInjBleed] = useState(0);
  const [injEffect, setInjEffect] = useState("");

  const [msg, setMsg] = useState<{ ok?: boolean; error?: string } | null>(null);
  const [statusRolls, setStatusRolls] = useState<Record<string, string>>({});
  const [saving, startSaving] = useTransition();

  const distNum = distance === "" ? null : Number(distance.replace(",", "."));
  const aprof = gun && ammoEntry ? ammoProfile(ammoEntry, cat, distNum) : null;
  const dice = parseDice(gun ? aprof?.dice ?? "" : weapon ? prof!.dice : mDice);
  const parts = gun
    ? aprof?.parts ?? []
    : weapon
      ? prof!.parts
      : [{ type: refKey(mType) || "*", name: mType || "—", share: 1, impact: cat.types.find((x) => x.key === refKey(mType))?.impact ?? 1 }];
  const pen = gun ? aprof?.pen ?? 0 : weapon ? prof!.pen : (Number(mPen) || 0) / 100;
  const penFlat = gun ? aprof?.penFlat ?? 0 : weapon ? prof!.penFlat : Number(mFlat) || 0;
  const fx = aprof?.effects ?? [];
  const critMult = weapon ? prof!.crit : 1;

  // The armour that counts: the character's equipped armour, or what was typed in.
  const worn = (() => {
    if (ch) return ch.armor.filter((a) => ch.state.armor[a.id]?.equipped !== false).map((a) => ({ entry: a, own: ch.armorMods?.[a.id] ?? null, conOf: (z: Zone, lid: string) => ch.state.armor[a.id]?.con[z]?.[lid] ?? 100 }));
    return cat.armor.filter((a) => manualArmor[a.id] !== undefined).map((a) => ({ entry: a, own: null, conOf: () => manualArmor[a.id] ?? 100 }));
  })();
  const mods = ch?.mods ?? NO_MODS;
  const hpMax = ch ? ch.hpMax : Number(manualMax) || settings.hp;
  const hpBefore = ch ? ch.hp : Math.min(hpMax, Number(manualHp) || 0);

  const armorEvade = worn.reduce((a, w) => a + (Number((w.entry.dcs as ArmorDcs)?.evade) || 0), 0);
  const aimed = zonePick !== "";
  const tac = hitPenalty(settings, { cover: rCover, flanked, aimed });
  const modePenalty = gun ? mode.penalty : 0;
  const coverEvade = byRange || flanked ? 0 : COVER.find((c) => c.key === cover)?.evade ?? 0;
  // d20: an aimed shot costs its % / 5 in Accuracy points.
  const aimPts = byRange ? 0 : Math.round(((aimed ? settings.aim : 0) + modePenalty) / 5);
  const baseEvade = ch?.evade != null ? ch.evade : 10 + (Number(agility) || 0) + armorEvade;
  const effEvade = baseEvade + coverEvade + (Number(evadeExtra) || 0);
  const accEff = (Number(accuracy) || 0) + condAcc - aimPts;
  const attackTotal = (Number(d20) || 0) + accEff;
  const nat20 = Number(d20) === 20;
  const nat1 = Number(d20) === 1;
  const blocked = !byRange && !flanked && cover === "full";
  // Range: cover counts like d20 Evade points, 5 % each.
  const rangeZones = weapon ? prof!.zones : [];
  const dist = distNum;
  const inZone = rangeZones.length && dist !== null ? zoneAt(rangeZones, dist) : null;
  const outOfRange = rangeZones.length > 0 && dist !== null && !inZone;
  const zoneChance = rangeZones.length ? (inZone?.zone.chance ?? 0) : Number(zoneManual) || 0;
  const dodgeTotal = Math.min(100, Math.max(0, (Number(dodge) || 0) + coverEvade * 5 + (Number(evadeExtra) || 0)));
  const bonusEff = (Number(chanceBonus) || 0) + condAcc - tac.total - modePenalty;
  const chance = hitChance(zoneChance, dodgeTotal, bonusEff);
  const rangeReady = rangeZones.length ? dist !== null : true;
  // One roll per bullet: the first is the old attack roll, the rest follow with recoil.
  const firstRoll = byRange ? atk100 : d20;
  const bulletRolls = suppress ? [] : [firstRoll, ...Array.from({ length: rounds - 1 }, (_, i) => extraRolls[i] ?? "")].map((r) => (r === "" ? null : Number(r)));
  const shots = resolveBullets({
    attack: byRange ? "range" : "d20", rolls: bulletRolls.slice(0, 1), maxHits: 1, recoil: 0,
    zoneChance, dodge: dodgeTotal, bonus: bonusEff, accuracy: accEff, evade: effEvade,
  });
  const canFire = !noAmmo && !jammed && !blocked && !block && !(byRange && (outOfRange || !rangeReady));
  const hitsCount = suppress || !canFire ? 0 : !useAttack ? Math.max(0, Math.min(settings.maxHits, rounds, Math.floor(Number(skipHits) || 0))) : shots.hits;
  const hits = hitNo < hitsCount;
  const attackRolled = suppress ? true : !useAttack ? true : shots.rolled || (rounds === 1 && !!firstRoll);
  // Burst and Automatic: one attack roll with a flat penalty (Michael, 2026-12-18), not one per bullet.
  const multi = false;

  const items: ItemIn[] = (() => {
    if (!zone) return [];
    return worn
      .map((w) => {
        const pct = coverageOf(w.entry, zone, mods, w.own);
        const roll = covRolls[w.entry.id];
        const covered = pct >= 100 ? true : pct <= 0 ? false : roll ? Number(roll) <= pct : false;
        return { id: w.entry.id, name: w.entry.name, coverage: pct, covered, layers: armorLayers(w.entry, cat, (lid) => w.conOf(zone, lid)), mods: w.own };
      })
      .filter((i) => i.coverage > 0);
  })();
  const needCovRoll = items.filter((i) => i.coverage < 100 && !covRolls[i.id]);

  const pointBlank = isPointBlank(settings, gun, dist);
  const factors = damageFactors(settings, zone, pointBlank, gun ? mode.mode : "single");
  const zfx = zoneEffect(zone);
  const reflexVal = ch ? ch.reflex ?? 10 : Number(reflexManual) || 0;
  const reflexOk = reflexRoll === "" ? null : reflexSave(Number(reflexRoll) || 0, reflexVal ?? 0, settings.reflexDc);

  const result = (() => {
    if (!zone || raw === "" || !hits) return null;
    return resolveHit({
      settings, zone, raw: Number(raw) || 0, parts, pen, penFlat, critMult: useCrit ? critMult : 1, factors,
      items, mods, hpBefore, hpMax,
    });
  })();

  const band = result ? hpBand(result.hpAfter, hpMax) : hpBand(hpBefore, hpMax);
  const crit = critRoll ? critEffect(Number(critRoll)) : null;

  function rollAll() {
    setMsg(null);
    if (jamPct > 0 && hitNo === 0) setJamRoll(String(rollDie(100)));
    if (useAttack && hitNo === 0) {
      if (byRange) setAtk100(String(rollDie(100))); else setD20(String(rollDie(20)));
      setExtraRolls(Array.from({ length: Math.max(0, rounds - 1) }, () => String(rollDie(byRange ? 100 : 20))));
    }
    if (!zonePick) setD100(String(rollDie(100)));
    if (dice) { const r = rollDice(dice); setRaw(String(r.total + (handling?.damage ?? 0))); setRolls(r.rolls); }
    const z = zonePick || zoneForRoll(rollDie(100));
    const cr: Record<string, string> = {};
    for (const w of worn) if (coverageOf(w.entry, z, mods, w.own) > 0) cr[w.entry.id] = String(rollDie(100));
    setCovRolls(cr);
    setReflexRoll(zoneEffect(z) === "arm" ? String(rollDie(20)) : "");
    setCritRoll("");
    setIgnite("");
  }

  function prefillInjury() {
    if (!result || !zone) return;
    setAddInjury(true);
    setInjType(t(INJURY_BY_TYPE[parts[0]?.type ?? ""] ?? "Injury"));
    const byGrade: Record<string, string> = { I: "Minor", II: "Moderate", III: "Severe", IV: "Critical", V: "Critical" };
    const sev = result.ipSeverity ?? byGrade[result.grade?.grade.split(" ")[0] ?? "I"] ?? "Minor";
    setInjSev(sev);
    setInjEffect(t(ZONE_INFO[zone].hint));
    // Bleeding ammunition: one bleeding step more than the wound alone, at least moderate.
    if (fx.includes("bleeding")) setInjBleed(({ Minor: 2, Moderate: 4, Severe: 6, Critical: 6 } as Record<string, number>)[sev] ?? 2);
  }

  // Status effects the weapon and its ammunition cause, with the target's saves.
  const statusLines = [...linesOf(weapon, statuses), ...linesOf(ammoEntry, statuses)].map((l) => ({ ...l, roll: statusRolls[l.apply.id] ?? "" }));

  function apply() {
    if (!result || !zone) return;
    const who = ch?.name ?? (manualName.trim() || t("Someone else"));
    const hitTag = hitsCount > 1 ? ` (${t("hit {n} of {m}", { n: hitNo + 1, m: hitsCount })})` : "";
    const extras = [
      aimed ? t("aimed") : "",
      ...factors.map((f) => `${t(f.title)} ×${fmt(f.factor)}`),
      zfx === "arm" && reflexOk !== null ? (reflexOk ? t("keeps the weapon") : t("drops the weapon")) : "",
      zfx === "leg" ? t("half movement next round") : "",
    ].filter(Boolean).join(", ");
    const summary = `${who}: ${t(ZONE_INFO[zone].label)}, ${weapon?.name ?? (mDice + " " + mType)}${ammoEntry ? ` · ${ammoEntry.name}` : ""}${hitTag} · ${result.raw} → ${result.final} ${t("damage")} · HP ${hpBefore} → ${result.hpAfter}${extras ? ` · ${extras}` : ""}`;
    const spendNow: Spend | null = fromMag && !spent && attacker && gunInfo ? { characterId: attacker.id, uid: gunInfo.uid, n: rounds, ...(battle ? { turn: { bolt: !!mode.bolt } } : {}) } : null;
    startSaving(async () => {
      const res = await applyHit(campaignId, {
        spend: spendNow,
        characterId: ch?.id ?? null,
        targetName: who,
        damage: result.final,
        hpMax,
        zone,
        wear: result.wear.map((w) => ({ itemId: w.itemId, layerId: w.layerId, loss: w.loss })),
        injury: ch && addInjury ? { zone, type: injType, severity: injSev, bleed: injBleed, effect: injEffect, status: "active", note: `${result.final} ${t("damage")}, ${weapon?.name ?? ""}`.trim() } : null,
        statuses: ch ? sticking(statusLines, ch, [weapon?.name, ammoEntry?.name].filter(Boolean).join(" · ")) : [],
        summary: `${summary}${ch && statusLines.length ? ` · ${t("Status effects")}: ${sticking(statusLines, ch, "").map((x) => statuses.find((e) => e.id === x.entryId)?.name).join(", ") || "—"}` : ""}`,
        detail: {
          zone, raw: result.raw, final: result.final, hpBefore, hpAfter: result.hpAfter, weapon: weapon?.name ?? null,
          d20: useAttack && !byRange ? Number(d20) || null : null, d100: Number(d100) || null, critical: !byRange && nat20,
          ...(useAttack && byRange ? { range: { distance: dist, zone: zoneChance, dodge: dodgeTotal, bonus: Number(chanceBonus) || 0, cover: rCover, coverPenalty: tac.cover, flanked, aimPenalty: tac.aim, chance, roll: Number(atk100) || null } } : {}),
          tactics: { aimed, flanked, pointBlank, factors, reflex: zfx === "arm" && reflexOk !== null ? { roll: Number(reflexRoll) || 0, value: reflexVal, dc: settings.reflexDc, kept: reflexOk } : null, halfMove: zfx === "leg" },
          ...ballisticDetail(),
          bullet: hitNo + 1,
          steps: result.steps,
        },
      });
      if (res.error) return setMsg({ error: res.error });
      setMsg({ ok: true });
      if (spendNow) setSpent(true);
      setD100(""); setZonePick(""); setRaw(""); setRolls([]); setCovRolls({}); setCritRoll(""); setAddInjury(false); setUseCrit(false); setIgnite(""); setReflexRoll(""); setStatusRolls({});
      // A burst: the next hit, against the armour as this hit left it.
      if (hitNo + 1 < hitsCount) setHitNo(hitNo + 1);
      else resetAttack();
      router.refresh();
    });
  }

  /** What the hit log keeps of a gun's attack: the ammunition as it was then, fire mode, rounds, the attack it belongs to. */
  function ballisticDetail() {
    if (!gun) return {};
    return {
      attack: attackId, fireMode: mode.mode, rounds, hits: hitsCount,
      ammo: ammoEntry ? { name: ammoEntry.name, dice: aprof?.dice, type: parts.map((p) => p.name).join(" + "), pen: Math.round(pen * 1000) / 10, penFlat, effects: fx, counted: fromMag } : null,
      bullets: shots.bullets.map((b) => ({ roll: b.roll, chance: b.chance, hit: b.hit })),
      ...(cond ? { condition: { pct: condPct, key: cond.key, accuracy: condAcc } } : {}),
      ...(jamPct ? { jam: { chance: jamPct, roll: Number(jamRoll) || null, jammed } } : {}),
    };
  }

  /** An attack that did no damage: rounds out of the gun, a line in the hit log. */
  /** Nachladen / Repetieren for the attacker's gun (costs an action in a battle). */
  function turnStep(step: "reload" | "cycle") {
    if (!attacker || !gunInfo) return;
    startSaving(async () => {
      const r = await combatStep(campaignId, attacker.id, step, gunInfo.uid);
      if (r.error) return setMsg({ error: r.error });
      setMsg(null);
      resetAttack();
      router.refresh();
    });
  }

  function recordNoHit() {
    const who = ch?.name ?? (manualName.trim() || t("Someone else"));
    const why = noAmmo ? t("no ammunition") : jammed ? t("jammed") : suppress ? t("suppressive fire") : t("missed");
    const n = jammed || noAmmo ? 0 : rounds;
    startSaving(async () => {
      const res = await recordShots(campaignId, {
        targetId: ch?.id ?? null,
        targetName: who,
        summary: `${who}: ${weapon?.name ?? "?"}${ammoEntry ? ` · ${ammoEntry.name}` : ""} · ${why}${n ? ` · ${t("{n} rounds", { n })}` : ""}`,
        detail: { weapon: weapon?.name ?? null, ...ballisticDetail(), miss: true },
        jammedId: jammed && battle ? attacker!.id : null,
        spend: fromMag && !spent && n && attacker && gunInfo ? { characterId: attacker.id, uid: gunInfo.uid, n, ...(battle ? { turn: { bolt: !!mode.bolt } } : {}) } : null,
      });
      if (res.error) return setMsg({ error: res.error });
      setMsg({ ok: true });
      resetAttack();
      router.refresh();
    });
  }

  const stepNo = (() => { let n = 0; return () => ++n; })();

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]" data-testid="hit-calculator">
      <div className="min-w-0 space-y-4">
        {/* target */}
        <section className="card space-y-3">
          <h2 className="text-xl font-bold"><span className="num mr-2 inline">{stepNo()}</span>{t("Target")}</h2>
          <select aria-label={t("Target")} className="input" value={target} onChange={(e) => { setTarget(e.target.value); setCovRolls({}); const c = characters.find((x) => x.id === e.target.value); setAgility(c?.agility != null ? String(c.agility) : "0"); setDodge(String(c?.dodge ?? 0)); }} data-testid="hit-target">
            {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value={MANUAL}>{t("Someone else (type in HP and armour)")}</option>
          </select>
          {ch ? (
            <div className="space-y-1 text-sm">
              <p data-no-i18n><span className="font-head text-2xl font-bold text-accent">{ch.hp}</span> / {ch.hpMax} HP · <span className="text-muted">{t(hpBand(ch.hp, ch.hpMax).state)}</span></p>
              <p className="text-muted">
                {ch.armor.length ? t("Armour: {list}", { list: ch.armor.map((a) => a.name + (ch.state.armor[a.id]?.equipped === false ? ` (${t("not worn")})` : "")).join(", ") }) : t("No armour on the sheet.")}
              </p>
              {ch.statuses.length > 0 && (
                <div className="flex flex-wrap gap-1.5" data-testid="target-statuses">
                  {ch.statuses.map((x) => <StatusChip key={x.entryId} s={x} />)}
                </div>
              )}
              <Link className="text-accent hover:underline" href={`/campaigns/${campaignId}/damage/${ch.id}`}>{t("Body & armour of {name} →", { name: ch.name })}</Link>
            </div>
          ) : (
            <div className="space-y-2">
              <input aria-label={t("Name")} className="input" placeholder={t("Name (for the log)")} value={manualName} onChange={(e) => setManualName(e.target.value)} />
              <div className="grid grid-cols-2 gap-2">
                <div><label className="label" htmlFor={`${uid}-mhp`}>{t("HP now")}</label><input id={`${uid}-mhp`} type="number" className="input" value={manualHp} onChange={(e) => setManualHp(e.target.value)} /></div>
                <div><label className="label" htmlFor={`${uid}-mmax`}>{t("Max HP")}</label><input id={`${uid}-mmax`} type="number" className="input" value={manualMax} onChange={(e) => setManualMax(e.target.value)} /></div>
              </div>
              <p className="label">{t("Armour worn (condition 0–100)")}</p>
              <ul className="max-h-56 space-y-1 overflow-auto text-sm">
                {cat.armor.map((a) => (
                  <li key={a.id} className="flex items-center gap-2">
                    <input type="checkbox" className="size-4 accent-[var(--crimson)]" checked={manualArmor[a.id] !== undefined} onChange={(e) => setManualArmor((m) => { const x = { ...m }; if (e.target.checked) x[a.id] = 100; else delete x[a.id]; return x; })} aria-label={a.name} />
                    <span className="flex-1">{a.name}</span>
                    {manualArmor[a.id] !== undefined && <input aria-label={t("Condition")} type="number" className="input w-20 py-1" value={manualArmor[a.id]} onChange={(e) => setManualArmor((m) => ({ ...m, [a.id]: Number(e.target.value) || 0 }))} />}
                  </li>
                ))}
                {!cat.armor.length && <li className="text-muted">{t("No armour types in the rules yet.")}</li>}
              </ul>
            </div>
          )}
        </section>

        {/* weapon & damage */}
        <section className="card space-y-3">
          <h2 className="text-xl font-bold"><span className="num mr-2 inline">{stepNo()}</span>{t("Weapon and damage")}</h2>
          <div>
            <label className="label" htmlFor={`${uid}-atk`}>{t("Attacker")}</label>
            <select id={`${uid}-atk`} className="input" value={attackerId} onChange={(e) => pickAttacker(e.target.value)} data-testid="hit-attacker">
              <option value="">{t("Someone else (NPC, creature)")}</option>
              {characters.filter((c) => c.id !== target).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {attacker && attacker.statuses.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1.5" data-testid="attacker-statuses">
                {attacker.statuses.map((x) => <StatusChip key={x.entryId} s={x} />)}
              </div>
            )}
          </div>
          <select aria-label={t("Weapon")} className="input" value={weaponId} onChange={(e) => pickWeapon(e.target.value)} data-testid="hit-weapon">
            {attacker && attacker.weapons.length > 0 && (
              <optgroup label={t("Weapons of {name}", { name: attacker.name })}>
                {attacker.weapons.map((w) => <option key={w.id} value={w.id}>{w.name} ({isBallistic(w) ? String(w.data?.caliber ?? "") : String(w.data?.damage ?? "?")})</option>)}
              </optgroup>
            )}
            <optgroup label={t("All weapons")}>
              {cat.weapons.filter((w) => !attacker?.weapons.some((x) => x.id === w.id)).map((w) => <option key={w.id} value={w.id}>{w.name} ({isBallistic(w) ? String(w.data?.caliber ?? "") : String(w.data?.damage ?? "?")})</option>)}
            </optgroup>
            <option value={MANUAL}>{t("Type in a weapon")}</option>
          </select>
          {attacker && handling && (
            <p className="text-sm" data-testid="hit-handling">
              {t("Accuracy for {name}", { name: attacker.name })}: <b className="text-accent">{handling.bonus >= 0 ? "+" : "−"}{fmt(Math.abs(handling.bonus))}</b>
              <span className="text-muted" data-no-i18n> = {t("Accuracy")} {fmt(handling.accuracy)}{handling.skill ? ` + ${handling.skill} ${fmt(handling.skillValue)}` : ""}{handling.condition ? ` ${handling.condition > 0 ? "+" : "−"} ${t("Condition")} ${Math.abs(handling.condition)}` : ""}</span>
              {handling.tagged.length > 0 && (
                <span className="block text-good" data-testid="hit-tag-bonus" data-no-i18n>
                  {handling.tagged.map((b) => `🏷 ${b.label}: ${b.op === "-" ? "−" : b.op}${fmt(b.amount)} ${b.target} (${b.tag})`).join(" · ")}
                </span>
              )}
              {handling.damage !== 0 && <span className="block">{t("Perk damage bonus {n}: added to the rolled damage.", { n: `${handling.damage > 0 ? "+" : "−"}${fmt(Math.abs(handling.damage))}` })}</span>}
              {!handling.ok && <span className="block text-bad">{t("Needs {skill} {min} to be held in the hands (has {have}).", { skill: handling.skill, min: fmt(handling.min), have: fmt(handling.skillValue) })}</span>}
            </p>
          )}
          {gun && (
            <div className="space-y-2 border-l-2 border-crimson/60 pl-3" data-testid="hit-gun">
              <div>
                <label className="label" htmlFor={`${uid}-ammo`}>{t("Ammunition")}</label>
                <select id={`${uid}-ammo`} className="input" value={gunInfo ? ammoChoice : ammoChoice || fitting[0]?.id || ""} onChange={(e) => { setAmmoChoice(e.target.value); setRaw(""); setRolls([]); }} data-testid="hit-ammo">
                  {gunInfo ? (
                    <option value="">{gunInfo.mag ? t("Loaded: {name} ({n} rounds)", { name: cat.ammo.find((a) => a.id === gunInfo.mag!.entryId)?.name ?? "?", n: gunInfo.mag.n }) : t("Loaded: nothing")}</option>
                  ) : null}
                  {fitting.map((a) => <option key={a.id} value={a.id}>{a.name} ({String(a.data?.damage ?? "?")}){gunInfo ? ` · ${t("not counted")}` : ""}</option>)}
                </select>
              </div>
              {fromMag && gunInfo?.mag && (
                <p className="text-sm" data-testid="hit-magazine" data-no-i18n>{t("Magazine")}: <b className={magLeft < rounds ? "text-bad" : "text-accent"}>{magLeft}{magazineSize(weapon!) ? ` / ${magazineSize(weapon!)}` : ""}</b></p>
              )}
              {!gunInfo && attacker && <p className="text-[0.8rem] text-muted">{t("{name} has no piece of this gun: rounds are not counted.", { name: attacker.name })}</p>}
              {noAmmo && <p className="text-sm font-bold text-bad" data-testid="hit-no-ammo">{!ammoEntry ? t("No ammunition loaded: the gun can't fire. Load it on the character's weapon page.") : t("Not enough rounds in the magazine for this fire mode ({n} needed).", { n: rounds })}</p>}
              {!fitting.length && <p className="text-sm text-bad">{t("No ammunition with this calibre in the rules yet ({cal}).", { cal: String(weapon!.data?.caliber ?? "") })}</p>}
              {aprof && (
                <p className="text-sm text-muted" data-no-i18n data-testid="hit-ammo-profile">
                  {aprof.dice}{aprof.band ? ` (${t("up to tile {n}", { n: fmt(aprof.band.to) })})` : ""} · {parts.map((p) => `${p.name}${parts.length > 1 ? ` ${fmt(p.share * 100)}%` : ""}`).join(" + ")} · P {fmt(pen * 100)}% · P_flat {fmt(penFlat)}
                  {fx.length > 0 && <> · {fx.map((k) => t(AMMO_EFFECT_INFO[k].label)).join(", ")}</>}
                </p>
              )}
              {aprof && aprof.bands.length > 0 && !byRange && (
                <div className="max-w-xs"><label className="label" htmlFor={`${uid}-dist2`}>{t("Distance in tiles")}</label><input id={`${uid}-dist2`} type="number" min={0} step={1} className="input" value={distance} onChange={(e) => setDistance(e.target.value)} /></div>
              )}
              {aprof && aprof.bands.length > 0 && (
                <p className="text-[0.8rem] text-muted" data-no-i18n>{aprof.bands.map((b) => `${t("Tile")} ≤ ${fmt(b.to)}: ${b.dice}`).join(" · ")}</p>
              )}
            </div>
          )}
          {weapon && gun ? null : weapon ? (
            <p className="text-sm text-muted" data-no-i18n>
              {String(weapon.data?.damage ?? "")} · {parts.map((p) => `${p.name}${parts.length > 1 ? ` ${fmt(p.share * 100)}%` : ""}`).join(" + ")} · P {fmt(pen * 100)}% · P_flat {fmt(penFlat)}
              {critMult !== 1 && <> · {t("critical")} ×{fmt(critMult)}</>}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <div><label className="label" htmlFor={`${uid}-dice`}>{t("Damage dice")}</label><input id={`${uid}-dice`} className="input" value={mDice} onChange={(e) => setMDice(e.target.value)} /></div>
              <div>
                <label className="label" htmlFor={`${uid}-type`}>{t("Damage type")}</label>
                <select id={`${uid}-type`} className="input" value={mType} onChange={(e) => setMType(e.target.value)}>
                  <option value="">—</option>
                  {cat.types.map((ty) => <option key={ty.key} value={ty.name}>{ty.name}</option>)}
                </select>
              </div>
              <div><label className="label" htmlFor={`${uid}-pen`}>{t("Penetration %")}</label><input id={`${uid}-pen`} type="number" className="input" value={mPen} onChange={(e) => setMPen(e.target.value)} /></div>
              <div><label className="label" htmlFor={`${uid}-pf`}>{t("Flat penetration")}</label><input id={`${uid}-pf`} type="number" className="input" value={mFlat} onChange={(e) => setMFlat(e.target.value)} /></div>
            </div>
          )}
          {dice && dice.n > 0 && <p className="text-[0.85rem] text-muted">{t("Minimum {min}, average {avg}, maximum {max}.", diceStats(dice))}</p>}
          <button type="button" className="btn w-full" onClick={rollAll} data-testid="roll-all">🎲 {t("Roll everything")}</button>
        </section>

        {/* attack */}
        <section className="card space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-xl font-bold"><span className="num mr-2 inline">{stepNo()}</span>{t("Attack")}</h2>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--crimson)]" checked={!useAttack} onChange={(e) => setUseAttack(!e.target.checked)} />
              {t("It hit, skip")}
            </label>
          </div>
          {!useAttack && multi && (
            <div className="max-w-xs"><label className="label" htmlFor={`${uid}-sh`}>{t("How many bullets hit?")}</label><input id={`${uid}-sh`} type="number" min={0} className="input" value={skipHits} onChange={(e) => setSkipHits(e.target.value)} /></div>
          )}
          {gun && (
            <div className="space-y-2" data-testid="hit-fire">
              {hitNo > 0 && <p className="text-sm text-accent">{t("This attack is being worked out hit by hit; its rolls stay until the last hit is applied.")}</p>}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label" htmlFor={`${uid}-mode`}>{t("Fire mode")}</label>
                  <select id={`${uid}-mode`} className="input" value={mode.mode} disabled={hitNo > 0 || spent} onChange={(e) => { setFireMode(e.target.value as FireMode); setRoundsOverride(""); resetAttack(); }} data-testid="hit-mode">
                    {modes.map((m) => <option key={m.mode} value={m.mode}>{m.bolt ? t("Bolt") : t(FIRE_MODE_LABELS[m.mode])} ({m.mode === "auto" ? t("full magazine") : t("{n} rounds", { n: m.rounds })}{m.penalty ? `, −${m.penalty} %` : ""})</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor={`${uid}-rounds`}>{t("Rounds fired")}</label>
                  <input id={`${uid}-rounds`} type="number" min={1} className="input" value={mode.mode === "suppress" && roundsOverride !== "" ? roundsOverride : String(rounds)} disabled={mode.mode !== "suppress" || hitNo > 0} onChange={(e) => { setRoundsOverride(e.target.value); setExtraRolls([]); }} data-testid="hit-rounds" />
                </div>
              </div>
              {suppress && <p className="text-sm">{t("Suppressive fire: no damage roll. The targets in the area must take cover or test their nerve; the GM decides.")}</p>}
              {(mode.mode === "burst" || mode.mode === "auto") && (
                <p className="text-[0.8rem] text-muted">{t("One attack roll for all {n} rounds: −{p} % to hit, damage ×{m}.", { n: rounds, p: mode.penalty, m: fmt(mode.mode === "auto" ? settings.autoMult : settings.burstMult) })}</p>
              )}
              {battle && turn && (
                <p className="text-sm" data-testid="hit-turn">{t("{name}: {ap} of {max} actions left this round.", { name: attacker!.name, ap: turn.ap, max: settings.ap })}</p>
              )}
              {block && (
                <div className="space-y-2 border border-crimson/60 p-2" data-testid="hit-block">
                  <p className="text-sm font-bold text-bad">
                    {block === "no-ap" ? t("No action left this round: the attack waits for the next round.")
                      : block === "cycle" ? t("Bolt action: Repetieren first (1 action).")
                      : block === "full" ? t("Automatic needs a full magazine: Nachladen first (1 action).")
                      : t("Magazine empty: Nachladen first (1 action).")}
                  </p>
                  {battle && attacker && gunInfo && (block === "cycle" || block === "reload" || block === "full") && (turn?.ap ?? 0) > 0 && (
                    <button type="button" className="btn" disabled={saving} onClick={() => turnStep(block === "cycle" ? "cycle" : "reload")} data-testid="hit-block-fix">
                      {block === "cycle" ? t("Repetieren (1 action)") : t("Nachladen (1 action)")}
                    </button>
                  )}
                  {!battle && attacker && gunInfo && (block === "reload" || block === "full") && (
                    <button type="button" className="btn" disabled={saving} onClick={() => turnStep("reload")}>{t("Nachladen")}</button>
                  )}
                </div>
              )}
              {cond && (
                <p className="text-sm" data-testid="hit-condition">
                  {t("Condition")}: <b className={condAcc < 0 ? "text-bad" : "text-accent"}>{t(cond.label)}</b> <span className="text-muted" data-no-i18n>({condPct} %) · {t("Accuracy")} {conditionAccuracy(cond)} · {t("Jam chance")} {jamPct} %</span>
                </p>
              )}
              {jamPct > 0 && (
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
                  <RollInput id={`${uid}-jam`} label={t("Jam check d100 (jams at {n} or less)", { n: jamPct })} value={jamRoll} onChange={setJamRoll} onRoll={() => setJamRoll(String(rollDie(100)))} sides="d100" testId="hit-jam" />
                  {jamRoll !== "" && <p className={`pb-2 font-bold ${jammed ? "text-bad" : "text-good"}`} data-testid="hit-jam-verdict">{jammed ? t("Jammed!") : t("Fires")}</p>}
                </div>
              )}
              {jammed && <p className="text-sm text-bad">{t("Ladehemmung: the gun does not fire this turn. Clearing it takes an action; the round stays in the magazine.")}</p>}
            </div>
          )}
          {useAttack && byRange && (
            <div className="space-y-3" data-testid="hit-range">
              <div className="grid grid-cols-2 gap-2">
                <div><label className="label" htmlFor={`${uid}-dist`}>{t("Distance in tiles")}</label><input id={`${uid}-dist`} type="number" min={0} step={1} className="input" value={distance} onChange={(e) => setDistance(e.target.value)} data-testid="hit-distance" /></div>
                {rangeZones.length ? (
                  <div><p className="label">{t("Tile hit chance")}</p><p className="font-head text-2xl font-bold" data-no-i18n>{dist === null ? "—" : outOfRange ? "0 %" : `${zoneChance} %`}</p></div>
                ) : (
                  <div><label className="label" htmlFor={`${uid}-zc`}>{t("Tile hit chance %")}</label><input id={`${uid}-zc`} type="number" className="input" value={zoneManual} onChange={(e) => setZoneManual(e.target.value)} /></div>
                )}
              </div>
              {rangeZones.length > 0 ? (
                <ol className="flex flex-wrap gap-1 text-[0.8rem]" data-testid="hit-range-zones">
                  {rangeZones.map((z, i) => (
                    <li key={i} className={`border px-2 py-0.5 ${inZone?.index === i ? "border-crimson bg-crimson/20 font-bold" : "border-border text-muted"}`} data-no-i18n>
                      {t("Tile {n}", { n: z.to })}: {z.chance} %
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted">{t("This weapon has no range in tiles yet: type in the hit chance, or set its range in the rules.")}</p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div><label className="label" htmlFor={`${uid}-dodge`}>{t("Dodge % of the target")}</label><input id={`${uid}-dodge`} type="number" className="input" value={dodge} onChange={(e) => setDodge(e.target.value)} data-testid="hit-dodge" /></div>
                <div><label className="label" htmlFor={`${uid}-evx`}>{t("Other dodge modifiers %")}</label><input id={`${uid}-evx`} type="number" className="input" value={evadeExtra} onChange={(e) => setEvadeExtra(e.target.value)} /></div>
                <div><label className="label" htmlFor={`${uid}-cb`}>{t("Hit chance bonus %")}</label><input id={`${uid}-cb`} type="number" className="input" value={chanceBonus} onChange={(e) => setChanceBonus(e.target.value)} /></div>
                <div>
                  <label className="label" htmlFor={`${uid}-cov`}>{t("Cover")}</label>
                  <select id={`${uid}-cov`} className="input" value={rCover} onChange={(e) => setRCover(e.target.value as CoverKey)} data-testid="hit-cover">
                    {RANGE_COVER.map((c) => {
                      const n = c.key === "low" ? settings.coverLow : c.key === "full" ? settings.coverFull : 0;
                      return <option key={c.key} value={c.key}>{t(c.label)}{n ? ` (−${n} %)` : ""}</option>;
                    })}
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="size-4 accent-[var(--crimson)]" checked={flanked} onChange={(e) => setFlanked(e.target.checked)} data-testid="hit-flanked" />
                {t("Flanked: the cover isn't between attacker and target, it gives nothing")}
              </label>
              {!suppress && <RollInput id={`${uid}-a100`} label={multi ? t("Bullet 1: attack roll d100") : t("Attack roll d100")} value={atk100} onChange={setAtk100} onRoll={() => setAtk100(String(rollDie(100)))} sides="d100" testId="hit-atk100" />}
              {multi && <BulletList shots={shots} extra={extraRolls} setExtra={setExtraRolls} sides={100} byRange />}
              <div className="border-l-2 border-accent/60 pl-3 text-sm">
                {outOfRange ? (
                  <p className="text-bad">{t("Out of range: the weapon reaches {n} tiles.", { n: fmt(rangeZones.at(-1)!.to) })}</p>
                ) : (
                  <>
                    {(condAcc !== 0 || tac.cover > 0 || tac.aim > 0 || modePenalty > 0 || (flanked && rCover !== "none")) && (
                      <p className="font-mono" data-no-i18n data-testid="hit-tactics">
                        {[cond && condAcc ? `${t(cond.label)} ${conditionAccuracy(cond)}` : "", tac.cover ? `${t("Cover")} −${tac.cover}` : "", flanked && rCover !== "none" ? `${t("Flanked")}: ${t("Cover")} 0` : "", tac.aim ? `${t("Aimed shot")} −${tac.aim}` : "", modePenalty ? `${t(FIRE_MODE_LABELS[mode.mode])} −${modePenalty}` : ""].filter(Boolean).join(" · ")}
                      </p>
                    )}
                    <p className="font-mono" data-no-i18n>{t("Dodge")} = {Number(dodge) || 0}{Number(evadeExtra) ? ` ${Number(evadeExtra) > 0 ? "+" : "−"} ${Math.abs(Number(evadeExtra))}` : ""} = {fmt(dodgeTotal)} %</p>
                    <p className="font-mono" data-no-i18n data-testid="hit-chance">{t("Hit chance")} = {bonusEff ? `(${zoneChance} ${bonusEff > 0 ? "+" : "−"} ${Math.abs(bonusEff)})` : zoneChance} × (1 − {fmt(dodgeTotal)} / 100) = <b className="text-accent">{fmt(chance)} %</b></p>
                    {atk100 && <p className="font-mono" data-no-i18n>d100 {atk100} {Number(atk100) <= chance ? "≤" : ">"} {fmt(chance)}</p>}
                  </>
                )}
                {blocked && <p className="text-bad">{t("Full hard cover: a direct attack can't hit. The attacker has to move, break the cover or attack indirectly.")}</p>}
                {atk100 && rangeReady && !multi && <p className={hits ? "font-bold text-good" : "font-bold text-bad"} data-testid="hit-verdict">{hits ? t("Hit") : t("Miss")}</p>}
                {multi && shots.rolled && <p className={hitsCount ? "font-bold text-good" : "font-bold text-bad"} data-testid="hit-verdict">{t("{n} of {m} bullets hit", { n: hitsCount, m: rounds })}</p>}
              </div>
            </div>
          )}
          {useAttack && !byRange && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <RollInput id={`${uid}-d20`} label={multi ? t("Bullet 1: attack roll d20") : t("Attack roll d20")} value={d20} onChange={setD20} onRoll={() => setD20(String(rollDie(20)))} sides="d20" testId="hit-d20" />
                <div><label className="label" htmlFor={`${uid}-acc`}>{t("Accuracy")}</label><input id={`${uid}-acc`} type="number" className="input" value={accuracy} onChange={(e) => setAccuracy(e.target.value)} /></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ch?.evade == null && <div><label className="label" htmlFor={`${uid}-agi`}>{t("Agility of the target")}</label><input id={`${uid}-agi`} type="number" className="input" value={agility} onChange={(e) => setAgility(e.target.value)} /></div>}
                <div><label className="label" htmlFor={`${uid}-evx`}>{t("Other Evade modifiers")}</label><input id={`${uid}-evx`} type="number" className="input" value={evadeExtra} onChange={(e) => setEvadeExtra(e.target.value)} /></div>
                <label className="col-span-2 flex items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4 accent-[var(--crimson)]" checked={flanked} onChange={(e) => setFlanked(e.target.checked)} />
                  {t("Flanked: the cover isn't between attacker and target, it gives nothing")}
                </label>
                <div className="col-span-2">
                  <label className="label" htmlFor={`${uid}-cov`}>{t("Cover")}</label>
                  <select id={`${uid}-cov`} className="input" value={cover} onChange={(e) => setCover(e.target.value)}>
                    {COVER.map((c) => <option key={c.key} value={c.key}>{t(c.label)}{c.evade ? ` (+${c.evade})` : ""}</option>)}
                  </select>
                </div>
              </div>
              <div className="border-l-2 border-accent/60 pl-3 text-sm">
                <p className="font-mono">{ch?.evade != null ? `Evade ${baseEvade}` : `Base Evade = 10 + ${Number(agility) || 0} + ${armorEvade} = ${baseEvade}`}</p>
                <p className="font-mono" data-no-i18n>Effective Evade = {baseEvade} {coverEvade ? `+ ${coverEvade} ` : ""}{Number(evadeExtra) ? `${Number(evadeExtra) > 0 ? "+" : "−"} ${Math.abs(Number(evadeExtra))} ` : ""}= {effEvade}</p>
                {aimPts > 0 && <p className="font-mono" data-no-i18n>{[aimed ? t("Aimed shot") : "", modePenalty ? t(FIRE_MODE_LABELS[mode.mode]) : ""].filter(Boolean).join(" + ")} −{aimPts}</p>}
                {d20 && <p className="font-mono" data-no-i18n>Attack Total = {d20} + {accEff} = {attackTotal} {attackTotal >= effEvade ? "≥" : "<"} {effEvade}</p>}
                {blocked && <p className="text-bad">{t("Full hard cover: a direct attack can't hit. The attacker has to move, break the cover or attack indirectly.")}</p>}
                {multi && <BulletList shots={shots} extra={extraRolls} setExtra={setExtraRolls} sides={20} byRange={false} />}
                {d20 && !blocked && !multi && <p className={hits ? "font-bold text-good" : "font-bold text-bad"} data-testid="hit-verdict">{hits ? t("Hit") : t("Miss")}{nat20 && ` · ${t("natural 20: critical candidate")}`}{nat1 && ` · ${t("natural 1: critical failure candidate")}`}</p>}
              </div>
            </>
          )}
        </section>

        {/* zone */}
        <section className="card space-y-3">
          <h2 className="text-xl font-bold"><span className="num mr-2 inline">{stepNo()}</span>{t("Hit zone")}</h2>
          {hitsCount > 1 && hits && <p className="font-head text-lg text-accent" data-testid="hit-of">{t("Hit {n} of {m}", { n: hitNo + 1, m: hitsCount })}</p>}
          <div className="grid grid-cols-2 gap-2">
            <RollInput id={`${uid}-d100`} label={t("Hit location d100")} value={d100} onChange={(v) => { setD100(v); setZonePick(""); setCovRolls({}); }} onRoll={() => { setD100(String(rollDie(100))); setZonePick(""); setCovRolls({}); }} sides="d100" testId="hit-d100" />
            <div>
              <label className="label" htmlFor={`${uid}-zone`}>{byRange ? t("…or aimed at (−{n} % to hit)", { n: settings.aim }) : t("…or aimed at (−{n} Accuracy)", { n: Math.round(settings.aim / 5) })}</label>
              <select id={`${uid}-zone`} className="input" value={zonePick} onChange={(e) => { setZonePick(e.target.value as Zone | ""); setCovRolls({}); }}>
                <option value="">—</option>
                {ZONES.map((z) => <option key={z} value={z}>{t(ZONE_INFO[z].label)}</option>)}
              </select>
            </div>
          </div>
          {zone && <p className="font-head text-2xl font-bold text-accent" data-testid="hit-zone">{t(ZONE_INFO[zone].label)}</p>}
          {factors.length > 0 && (
            <p className="text-sm" data-testid="hit-factors">{factors.map((f) => `${t(f.title)}: ${t("damage")} ×${fmt(f.factor)}`).join(" · ")}</p>
          )}
          {zfx === "leg" && <p className="text-sm text-bad" data-testid="hit-leg">{t("Leg hit: the target's movement (Bewegungsrate) is halved next round.")}</p>}
          {zfx === "arm" && (
            <div className="space-y-2 border-l-2 border-accent/60 pl-3" data-testid="hit-reflex">
              <p className="text-sm">{t("Arm hit: the target rolls a Reflex save (d20 + ROUNDDOWN((Reflex − 10) / 2) ≥ {dc}) or drops the weapon.", { dc: settings.reflexDc })}</p>
              <div className="grid grid-cols-2 gap-2">
                <RollInput id={`${uid}-rfx`} label={t("Reflex save d20")} value={reflexRoll} onChange={setReflexRoll} onRoll={() => setReflexRoll(String(rollDie(20)))} sides="d20" testId="hit-reflex-roll" />
                {ch ? (
                  <div><p className="label">{t("Reflex")}</p><p className="font-head text-2xl font-bold" data-no-i18n>{ch.reflex === null ? "—" : `${fmt(ch.reflex)} (${reflexMod(ch.reflex) < 0 ? "−" : "+"}${Math.abs(reflexMod(ch.reflex))})`}</p></div>
                ) : (
                  <div><label className="label" htmlFor={`${uid}-rfv`}>{t("Reflex")}</label><input id={`${uid}-rfv`} type="number" className="input" value={reflexManual} onChange={(e) => setReflexManual(e.target.value)} /></div>
                )}
              </div>
              {ch && ch.reflex === null && <p className="text-sm text-muted">{t("No Reflex value on this sheet: counted as 10 (modifier 0).")}</p>}
              {reflexOk !== null && (
                <p className={`font-bold ${reflexOk ? "text-good" : "text-bad"}`} data-testid="hit-reflex-verdict">
                  <span className="font-mono font-normal" data-no-i18n>{reflexRoll} {reflexMod(reflexVal ?? 0) < 0 ? "−" : "+"} {Math.abs(reflexMod(reflexVal ?? 0))} = {(Number(reflexRoll) || 0) + reflexMod(reflexVal ?? 0)} {reflexOk ? "≥" : "<"} {settings.reflexDc} · </span>
                  {reflexOk ? t("keeps the weapon") : t("drops the weapon")}
                </p>
              )}
            </div>
          )}
          {zone && items.length > 0 && (
            <ul className="space-y-2">
              {items.map((i) => (
                <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_8rem] items-end gap-2">
                  <div className="text-sm">
                    <p className="font-bold">{i.name}</p>
                    <p className="text-muted">{t("Coverage")} {fmt(i.coverage, 1)}%{i.coverage >= 100 ? ` · ${t("always covered")}` : ""}</p>
                  </div>
                  {i.coverage < 100 ? (
                    <div className="flex gap-1">
                      <input aria-label={t("Coverage roll d100 for {name}", { name: i.name })} type="number" className="input min-w-0 py-1" value={covRolls[i.id] ?? ""} onChange={(e) => setCovRolls((m) => ({ ...m, [i.id]: e.target.value }))} />
                      <button type="button" className="btn-ghost px-2" onClick={() => setCovRolls((m) => ({ ...m, [i.id]: String(rollDie(100)) }))}>🎲</button>
                    </div>
                  ) : <span />}
                </li>
              ))}
            </ul>
          )}
          {zone && !items.length && <p className="text-sm text-muted">{t("No armour covers this zone.")}</p>}
          {needCovRoll.length > 0 && <p className="text-sm text-bad">{t("Roll coverage for: {list}", { list: needCovRoll.map((i) => i.name).join(", ") })}</p>}
        </section>

        {/* raw damage */}
        <section className="card space-y-3">
          <h2 className="text-xl font-bold"><span className="num mr-2 inline">{stepNo()}</span>{t("Raw damage")}</h2>
          <RollInput id={`${uid}-raw`} label={t("Damage roll D_raw")} value={raw} onChange={(v) => { setRaw(v); setRolls([]); }} onRoll={() => { if (dice) { const r = rollDice(dice); setRaw(String(r.total + (handling?.damage ?? 0))); setRolls(r.rolls); } }} sides={dice && dice.n ? `${dice.n}d${dice.s}` : "—"} testId="hit-raw" />
          {rolls.length > 0 && <p className="font-mono text-sm text-muted">{rolls.join(" + ")}{dice?.plus ? ` ${dice.plus > 0 ? "+" : "−"} ${Math.abs(dice.plus)}` : ""}{handling?.damage ? ` ${handling.damage > 0 ? "+" : "−"} ${fmt(Math.abs(handling.damage))} 🏷` : ""} = {raw}</p>}
          {critMult !== 1 && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--crimson)]" checked={useCrit} onChange={(e) => setUseCrit(e.target.checked)} />
              {t("Apply the critical multiplier (×{n})", { n: fmt(critMult) })}
            </label>
          )}
        </section>
      </div>

      {/* --- the calculation --------------------------------------------- */}
      <div className="min-w-0 space-y-4">
        <section className="card space-y-3" data-testid="hit-steps">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-2xl font-bold">{t("Calculation")}</h2>
            <Link href={`/campaigns/${campaignId}/damage/formulas`} className="text-sm text-accent hover:underline" target="_blank">{t("Formula sheet ↗")}</Link>
          </div>
          {!result && (
            <p className="text-muted">
              {noAmmo ? t("The gun can't fire.") : jammed ? t("The gun jammed: no damage.") : suppress ? t("Suppressive fire: no damage roll.") : useAttack && attackRolled && !hits ? t("The attack missed: no damage.") : t("Fill in the hit zone and the raw damage (or press Roll everything) to see the steps.")}
            </p>
          )}
          {!result && gun && hitNo === 0 && (jammed || suppress || (useAttack && attackRolled && hitsCount === 0 && !noAmmo)) && (
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn" onClick={recordNoHit} disabled={saving} data-testid="record-shots">
                {saving ? t("Saving…") : fromMag && !jammed ? t("Record it (−{n} rounds)", { n: rounds }) : jammed && battle ? t("Record the jam (−1 action)") : t("Record it in the hit log")}
              </button>
            </div>
          )}
          {result && (
            <ol className="space-y-1.5">
              {result.steps.map((s, i) => (
                <li key={i} className={`grid gap-x-3 border-b border-line/10 pb-1.5 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_auto] ${s.sub ? "sm:pl-4" : ""}`}>
                  <span className="font-sc ">{t(s.title)}</span>
                  <span className="min-w-0 font-mono text-[0.85rem]">
                    {s.formula && <span className="block text-muted">{s.formula}</span>}
                    {s.calc && <span className="block">{s.calc}</span>}
                    {s.note && <span className="block text-muted">{t(s.note)}</span>}
                  </span>
                  {s.result !== undefined && <span className="font-head text-lg font-bold text-accent sm:text-right">{t(s.result)}</span>}
                </li>
              ))}
            </ol>
          )}
        </section>

        {result && zone && (
          <section className="card space-y-4" data-testid="hit-result">
            <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
              <div><p className="label">{t("Final damage")}</p><p className="font-head text-5xl font-bold text-accent" data-testid="hit-final">{result.final}</p></div>
              <div><p className="label" data-no-i18n>HP</p><p className="font-head text-3xl font-bold">{hpBefore} → {result.hpAfter}</p><p className="text-sm text-muted">{t(band.state)}: {t(band.effect)}</p></div>
              <div><p className="label">{t("Armour")}</p>
                {result.wear.filter((w) => w.loss > 0).length
                  ? result.wear.filter((w) => w.loss > 0).map((w) => <p key={w.itemId + w.layerId} className="text-sm" data-no-i18n>{w.itemName}{w.layerName ? ` · ${w.layerName}` : ""}: CON {w.before} → {w.after}</p>)
                  : <p className="text-sm text-muted">{result.covered ? t("No condition loss.") : t("Not covered.")}</p>}
              </div>
            </div>
            <div className="space-y-1 text-sm">
              <p><b>{t("Injury grade")}:</b> {result.grade ? `${result.grade.grade} · ${t(result.grade.text)}` : "—"}</p>
              <p><b>{t("Local injury check")}:</b> {result.thresholdHit ? t("Yes: {hint}", { hint: t(ZONE_INFO[zone].hint) }) : t("No (under {n})", { n: ZONE_INFO[zone].threshold })}</p>
              <p><b>{t("Injury points")}:</b> {fmt(result.ip, 2)} {result.ipSeverity ? `· ${t(result.ipSeverity)}` : `· ${t("no automatic injury")}`}</p>
              {(nat20 || result.critCandidate) && (
                <div className="mt-2 border border-crimson/60 p-3">
                  <p className="font-bold text-bad">{nat20 ? t("Natural 20: critical-hit candidate.") : t("20 or more final damage: critical-injury check.")}</p>
                  <div className="mt-2 grid max-w-xs grid-cols-[minmax(0,1fr)_auto] gap-1">
                    <input aria-label={t("Critical effect d100")} type="number" className="input py-1" placeholder="d100" value={critRoll} onChange={(e) => setCritRoll(e.target.value)} />
                    <button type="button" className="btn-ghost px-3" onClick={() => setCritRoll(String(rollDie(100)))}>🎲 d100</button>
                  </div>
                  {crit && <p className="mt-1">{critRoll}: {t(crit.text)}</p>}
                </div>
              )}
              {fx.length > 0 && (
                <div className="mt-2 space-y-1 border border-crimson/40 p-3" data-testid="hit-ammo-effects">
                  <p className="font-bold">{t("Ammunition effects")}: {ammoEntry?.name}</p>
                  {fx.includes("fragmentation") && (
                    <p>{t("Fragmentation: local injury check from {n} damage", { n: Math.ceil(ZONE_INFO[zone].threshold / 2) })} → <b className={result.final >= Math.ceil(ZONE_INFO[zone].threshold / 2) ? "text-bad" : "text-good"}>{result.final >= Math.ceil(ZONE_INFO[zone].threshold / 2) ? t("Yes: {hint}", { hint: t(ZONE_INFO[zone].hint) }) : t("No")}</b></p>
                  )}
                  {fx.includes("bleeding") && result.final > 0 && <p>{t("Bleeding: the wound bleeds one step more (filled in when you record the injury).")}</p>}
                  {fx.includes("incendiary") && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{t("Incendiary: ignition check d100, 25 or less sets the target on fire.")}</span>
                      <input aria-label={t("Ignition check d100")} type="number" className="input w-20 py-1" value={ignite} onChange={(e) => setIgnite(e.target.value)} />
                      <button type="button" className="btn-ghost px-2" onClick={() => setIgnite(String(rollDie(100)))}>🎲</button>
                      {ignite !== "" && <b className={Number(ignite) <= 25 ? "text-bad" : "text-good"}>{Number(ignite) <= 25 ? t("Burning!") : t("No fire")}</b>}
                    </div>
                  )}
                  {fx.includes("subsonic") && <p className="text-muted">{t(AMMO_EFFECT_INFO.subsonic.text)}</p>}
                  {fx.includes("armour_piercing") && <p className="text-muted">{t(AMMO_EFFECT_INFO.armour_piercing.text)}</p>}
                  {fx.includes("payload") && <p>{t("Special payload")}: {aprof?.payload || "—"}</p>}
                </div>
              )}
              {ch && statusLines.length > 0 && (
                <div className="mt-2 space-y-1 border border-crimson/40 p-3" data-testid="hit-status-effects">
                  <p className="font-bold">{t("Status effects")}</p>
                  <SaveRows lines={statusLines} target={ch} onRoll={(i, roll) => setStatusRolls({ ...statusRolls, [statusLines[i]!.apply.id]: roll })} />
                  <p className="text-[0.85rem] text-muted">{t("Put on with the hit. A save that isn't rolled counts as made.")}</p>
                </div>
              )}
              <p className="text-[0.85rem] text-muted">{t("These are prompts for the GM, not a diagnosis: the GM decides the actual injury.")}</p>
            </div>

            {ch && (
              <div className="space-y-2 border-t border-line/10 pt-3">
                {!addInjury ? (
                  <button type="button" className="btn-ghost" onClick={prefillInjury} data-testid="add-injury">{t("+ Record an injury")}</button>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div><label className="label" htmlFor={`${uid}-it`}>{t("Injury")}</label><input id={`${uid}-it`} className="input" value={injType} onChange={(e) => setInjType(e.target.value)} /></div>
                    <div>
                      <label className="label" htmlFor={`${uid}-is`}>{t("Severity")}</label>
                      <select id={`${uid}-is`} className="input" value={injSev} onChange={(e) => setInjSev(e.target.value)}>
                        {SEVERITIES.map((s) => <option key={s} value={s}>{t(s)}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="label" htmlFor={`${uid}-ib`}>{t("Bleeding")}</label>
                      <select id={`${uid}-ib`} className="input" value={injBleed} onChange={(e) => setInjBleed(Number(e.target.value))}>
                        {BLEEDING.map((b) => <option key={b.key} value={b.rate}>{t(b.label)}{b.rate ? ` (${b.rate} BP / ${t("round")})` : ""}</option>)}
                      </select>
                    </div>
                    <div><label className="label" htmlFor={`${uid}-ie`}>{t("Functional effect")}</label><input id={`${uid}-ie`} className="input" value={injEffect} onChange={(e) => setInjEffect(e.target.value)} /></div>
                    <button type="button" className="btn-ghost sm:col-span-2" onClick={() => setAddInjury(false)}>{t("No injury")}</button>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 border-t border-line/10 pt-3">
              <button type="button" className="btn" onClick={apply} disabled={saving || needCovRoll.length > 0} data-testid="apply-hit">
                {saving ? t("Saving…") : ch ? t("Apply to {name}", { name: ch.name }) : t("Write it in the hit log")}
                {hitsCount > 1 ? ` (${hitNo + 1}/${hitsCount})` : ""}
              </button>
              {fromMag && !spent && <p className="text-sm text-muted" data-testid="spend-note">{t("Takes {n} rounds out of the magazine.", { n: rounds })}</p>}
              {ch && <p className="text-sm text-muted">{t("Lowers HP and armour condition, adds the injury and logs every step.")}{injBleed > 0 && addInjury ? ` ${t("The wound's bleeding goes into the status Blutung.")}` : ""}</p>}
            </div>
          </section>
        )}
        {msg?.error && <p className="text-sm text-bad">{msg.error}</p>}
        {msg?.ok && <p className="text-sm text-good" data-testid="hit-saved">{t("Saved. The next hit starts from the new values.")}</p>}
      </div>
    </div>
  );
}
