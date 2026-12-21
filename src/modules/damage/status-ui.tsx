"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { appliesOf, saveMade, saveMod, statusInfo, type StatusApply } from "@/modules/rules/status";
import type { RuleEntry } from "@/modules/rules/types";
import { rollDie } from "./dcs";
import type { DcsCharacter, StatusView } from "./data";
import { applyStatuses, changeStatus } from "./status-actions";

const HIT_UNIT: Record<string, string> = { hp: "HP", blood: "BP", mind: "Mind", rad: "RP", chem: "Chemical exposure", fatigue: "Fatigue" };

/** One active status as a small chip: symbol, name, rounds left, damage per round. */
export function StatusChip({ s }: { s: StatusView }) {
  const t = useT();
  const bits = [
    s.rounds ? t("{n} rounds left", { n: s.rounds }) : t("until removed"),
    s.damage && s.damage !== "0" ? `${s.damage} ${t(HIT_UNIT[s.hits] ?? "HP")} / ${t("round")}` : "",
    s.ap ? t("Actions −{n}", { n: s.ap }) : "",
    s.move ? t("Movement −{n}", { n: s.move }) : "",
  ].filter(Boolean).join(" · ");
  return (
    <span className="chip gap-1 border-bad/60 text-bad" title={[s.short, s.from].filter(Boolean).join(" · ")} data-testid="status-chip">
      {s.icon && <span aria-hidden>{s.icon}</span>}
      <b data-no-i18n>{s.name}</b>
      {bits && <span className="ml-1 font-body text-[0.8rem] normal-case tracking-normal" data-no-i18n>{bits}</span>}
    </span>
  );
}

/** GM, body page: the character's status effects, changeable, plus a picker to add one. */
export function StatusBox({ campaignId, characterId, statuses, all }: { campaignId: string; characterId: string; statuses: StatusView[]; all: RuleEntry[] }) {
  const t = useT();
  const uid = useId();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [pick, setPick] = useState(all[0]?.id ?? "");
  const [rounds, setRounds] = useState("");
  const [amount, setAmount] = useState("");
  const [edit, setEdit] = useState<Record<string, { rounds: string; amount: string }>>({});
  const run = (f: () => Promise<{ error?: string }>) => start(async () => {
    const r = await f();
    setMsg(r.error ?? null);
    if (!r.error) { setEdit({}); router.refresh(); }
  });
  const picked = all.find((e) => e.id === pick);
  const info = picked ? statusInfo(picked) : null;

  return (
    <section className="card space-y-3" data-testid="status-box">
      <h2 className="text-2xl font-bold">{t("Status effects")}</h2>
      {statuses.length === 0 && <p className="text-sm italic text-muted">{t("No status effects right now.")}</p>}
      <ul className="space-y-2">
        {statuses.map((s) => {
          const ed = edit[s.entryId];
          return (
            <li key={s.entryId} className="flex flex-wrap items-end gap-2 border border-line/15 bg-shade/20 p-2" data-testid="status-row">
              <div className="min-w-48 flex-1">
                <StatusChip s={s} />
                {s.from && <p className="mt-0.5 text-[0.85rem] text-muted">{t("From")}: <span data-no-i18n>{s.from}</span></p>}
              </div>
              <div>
                <label className="label" htmlFor={`${uid}-r-${s.entryId}`}>{t("Rounds left")}</label>
                <input id={`${uid}-r-${s.entryId}`} type="number" min={0} className="input w-24 py-1" value={ed?.rounds ?? String(s.rounds ?? "")} placeholder="∞" onChange={(e) => setEdit({ ...edit, [s.entryId]: { rounds: e.target.value, amount: ed?.amount ?? (s.damage || "") } })} />
              </div>
              <div>
                <label className="label" htmlFor={`${uid}-a-${s.entryId}`}>{t("Per round")}</label>
                <input id={`${uid}-a-${s.entryId}`} className="input w-24 py-1" value={ed?.amount ?? s.damage} onChange={(e) => setEdit({ ...edit, [s.entryId]: { rounds: ed?.rounds ?? String(s.rounds ?? ""), amount: e.target.value } })} />
              </div>
              {ed && (
                <button type="button" className="btn-ghost px-2 py-1 text-sm" disabled={pending} onClick={() => run(() => changeStatus(campaignId, characterId, { edit: { entryId: s.entryId, rounds: ed.rounds === "" ? null : Number(ed.rounds), amount: ed.amount === "" || !Number.isFinite(Number(ed.amount)) ? null : Number(ed.amount) } }))}>{t("Save")}</button>
              )}
              <button type="button" className="btn-ghost btn-danger px-2 py-1 text-sm" disabled={pending} onClick={() => run(() => changeStatus(campaignId, characterId, { remove: s.entryId }))} data-testid="status-remove">{t("Remove")}</button>
            </li>
          );
        })}
      </ul>
      {all.length > 0 ? (
        <div className="flex flex-wrap items-end gap-2 border-t border-line/10 pt-3">
          <div className="min-w-48 flex-1">
            <label className="label" htmlFor={`${uid}-pick`}>{t("Add a status effect")}</label>
            <select id={`${uid}-pick`} className="input py-1.5" value={pick} onChange={(e) => setPick(e.target.value)}>
              {all.map((e) => <option key={e.id} value={e.id}>{statusInfo(e).icon ? `${statusInfo(e).icon} ` : ""}{e.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor={`${uid}-ar`}>{t("Rounds")}</label>
            <input id={`${uid}-ar`} type="number" min={0} className="input w-24 py-1.5" value={rounds} placeholder={info ? String(info.rounds || "∞") : ""} onChange={(e) => setRounds(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor={`${uid}-aa`}>{t("Per round")}</label>
            <input id={`${uid}-aa`} type="number" min={0} className="input w-24 py-1.5" value={amount} placeholder={info?.damage || "0"} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <button type="button" className="btn" disabled={pending || !pick} onClick={() => run(() => changeStatus(campaignId, characterId, { add: { entryId: pick, rounds: rounds === "" ? null : Number(rounds), amount: amount === "" ? null : Number(amount), from: t("GM") } }))} data-testid="status-add">
            {t("Add")}
          </button>
        </div>
      ) : (
        <p className="text-sm text-muted">{t("Make status effects in the rules (kind: Status effect) to put them on characters.")}</p>
      )}
      <p className="text-[0.85rem] text-muted">{t("Empty rounds = until removed. \"Next round\" in a battle does the damage and counts down.")}</p>
      {msg && <p className="text-sm text-bad">{msg}</p>}
    </section>
  );
}

/** A status a source causes, with the target's save rolled (or not needed). */
export type SaveLine = { apply: StatusApply; entry: RuleEntry; roll: string };

/** Whether the target avoids it: null = no save, or not rolled yet. */
export function saveResult(line: SaveLine, value: number | null): { made: boolean; total: number } | null {
  if (!line.apply.save || line.roll === "") return null;
  const v = value ?? 10;
  const r = Number(line.roll) || 0;
  return { made: saveMade(r, v, line.apply.dc), total: r + saveMod(v) };
}

/** The value a character saves with (10 = no modifier when the sheet doesn't have it). */
export const saveValue = (c: DcsCharacter | null | undefined, ref: string) => (ref && c ? c.saves?.[ref] ?? null : null);

/**
 * The statuses a hit or a used item causes on one target: each with its save
 * (🎲 or typed) and whether it sticks. Used in the hit calculator.
 */
export function SaveRows({ lines, onRoll, target, testId }: { lines: SaveLine[]; onRoll: (i: number, roll: string) => void; target: DcsCharacter | null; testId?: string }) {
  const t = useT();
  return (
    <ul className="space-y-1" data-testid={testId}>
      {lines.map((l, i) => {
        const info = statusInfo(l.entry);
        const val = saveValue(target, l.apply.save);
        const res = saveResult(l, val);
        const rounds = l.apply.rounds ?? info.rounds;
        return (
          <li key={l.apply.id} className="flex flex-wrap items-center gap-2 text-sm">
            <b data-no-i18n>{info.icon ? `${info.icon} ` : ""}{l.entry.name}</b>
            <span className="text-muted">{rounds ? t("for {n} rounds", { n: rounds }) : t("until removed")}</span>
            {l.apply.save ? (
              <>
                <span>{t("Save: {value} ({mod}) vs DC {dc}", { value: l.apply.save, mod: val === null ? "±0" : `${saveMod(val) >= 0 ? "+" : ""}${saveMod(val)}`, dc: l.apply.dc })}</span>
                <input aria-label={t("Save roll d20")} type="number" className="input w-16 py-0.5" value={l.roll} onChange={(e) => onRoll(i, e.target.value)} />
                <button type="button" className="btn-ghost px-2 py-0.5" onClick={() => onRoll(i, String(rollDie(20)))}>🎲 d20</button>
                {res && <b className={res.made ? "text-good" : "text-bad"}>{res.total} → {res.made ? t("avoided") : t("takes effect")}</b>}
              </>
            ) : (
              <b className="text-bad">{t("takes effect")}</b>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The SaveLines of a source (weapon, ammunition, item) against the statuses that exist. */
export function linesOf(source: { kind: string; applies?: unknown } | null | undefined, statuses: RuleEntry[]): SaveLine[] {
  if (!source) return [];
  const byId = new Map(statuses.map((s) => [s.id, s]));
  return appliesOf(source).flatMap((a) => (byId.has(a.status) ? [{ apply: a, entry: byId.get(a.status)!, roll: "" }] : []));
}

/** What sticks: no save, or a save rolled and failed. A save not rolled yet doesn't stick. */
export function sticking(lines: SaveLine[], target: DcsCharacter | null, from: string) {
  return lines
    .filter((l) => !l.apply.save || (saveResult(l, saveValue(target, l.apply.save))?.made === false))
    .map((l) => ({ entryId: l.entry.id, rounds: l.apply.rounds, amount: l.apply.amount, from }));
}

/**
 * GM: use something that causes statuses without a hit (a flashbang, a gas
 * grenade…) on several characters: pick it, tick who is caught, roll their
 * saves, put the statuses on.
 */
export function ApplyStatusPanel({ campaignId, characters, entries }: { campaignId: string; characters: DcsCharacter[]; entries: RuleEntry[] }) {
  const t = useT();
  const uid = useId();
  const router = useRouter();
  const statuses = useMemo(() => entries.filter((e) => e.kind === "status"), [entries]);
  const sources = useMemo(() => entries.filter((e) => linesOf(e, statuses).length > 0), [entries, statuses]);
  const [sourceId, setSourceId] = useState(sources[0]?.id ?? "");
  const [who, setWho] = useState<string[]>([]);
  const [rolls, setRolls] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  if (!statuses.length) return null;
  const source = sources.find((s) => s.id === sourceId) ?? null;
  const base = linesOf(source, statuses);
  const linesFor = (c: DcsCharacter) => base.map((l) => ({ ...l, roll: rolls[`${c.id}:${l.apply.id}`] ?? "" }));
  const caught = characters.filter((c) => who.includes(c.id));
  const unrolled = caught.some((c) => linesFor(c).some((l) => l.apply.save && l.roll === ""));

  function rollAll() {
    const next = { ...rolls };
    for (const c of caught) for (const l of base) if (l.apply.save && !next[`${c.id}:${l.apply.id}`]) next[`${c.id}:${l.apply.id}`] = String(rollDie(20));
    setRolls(next);
  }

  function apply() {
    if (!source) return;
    const targets = caught.map((c) => {
      const adds = sticking(linesFor(c), c, source.name);
      const avoided = base.filter((l) => !adds.some((a) => a.entryId === l.entry.id)).map((l) => l.entry.name);
      const summary = `${c.name}: ${source.name} · ${adds.length ? adds.map((a) => statuses.find((s) => s.id === a.entryId)?.name).join(", ") : t("nothing")}${avoided.length ? ` · ${t("avoided")}: ${avoided.join(", ")}` : ""}`;
      return { characterId: c.id, adds, summary };
    });
    start(async () => {
      const r = await applyStatuses(campaignId, { targets });
      if (r.error) return setMsg({ error: r.error });
      setMsg({ ok: t("Done: {list}", { list: targets.map((x) => x.summary).join(" · ") }) });
      setRolls({});
      setWho([]);
      router.refresh();
    });
  }

  return (
    <section className="card space-y-3" data-testid="apply-status-panel">
      <h2 className="text-xl font-bold">{t("Use an item with status effects")}</h2>
      {sources.length === 0 ? (
        <p className="text-sm text-muted">{t("No weapon, ammunition or item causes a status effect yet. Add one in its rules entry (block \"Causes status effects\").")}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-56 flex-1">
              <label className="label" htmlFor={`${uid}-src`}>{t("What")}</label>
              <select id={`${uid}-src`} className="input py-1.5" value={sourceId} onChange={(e) => { setSourceId(e.target.value); setRolls({}); }} data-testid="status-source">
                {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>
          <fieldset>
            <legend className="label">{t("Who is caught")}</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {characters.map((c) => (
                <label key={c.id} className="flex items-center gap-1.5">
                  <input type="checkbox" className="size-4 accent-[var(--crimson)]" checked={who.includes(c.id)} onChange={(e) => setWho(e.target.checked ? [...who, c.id] : who.filter((x) => x !== c.id))} data-testid="status-target" />
                  <span data-no-i18n>{c.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {caught.length > 0 && (
            <div className="space-y-2">
              {base.some((l) => l.apply.save) && (
                <button type="button" className="btn-ghost text-sm" onClick={rollAll} data-testid="status-roll-all">{t("🎲 Roll every save")}</button>
              )}
              {caught.map((c) => (
                <div key={c.id} className="border border-line/15 bg-shade/20 p-2">
                  <p className="font-bold" data-no-i18n>{c.name}</p>
                  <SaveRows lines={linesFor(c)} target={c} onRoll={(i, roll) => setRolls({ ...rolls, [`${c.id}:${base[i]!.apply.id}`]: roll })} />
                </div>
              ))}
              <button type="button" className="btn" disabled={pending || unrolled} onClick={apply} data-testid="status-apply">{unrolled ? t("Roll the saves first") : t("Put the status effects on")}</button>
            </div>
          )}
        </>
      )}
      {msg?.error && <p className="text-sm text-bad">{msg.error}</p>}
      {msg?.ok && <p className="text-sm text-good" data-testid="status-applied">{msg.ok}</p>}
    </section>
  );
}
