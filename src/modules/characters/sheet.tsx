"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import {
  ABILITY_NAMES, CONDITIONS, SKILLS, SPELL_LEVELS, applyHp, carriedWeight, initiative,
  initials, passivePerception, proficiencyBonus, saveBonus, skillBonus, spellAttack, spellSaveDc,
} from "@/modules/characters/dnd";
import { createClient } from "@/lib/supabase/client";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import { ABILITIES, abilityMod, signed, type Ability, type Character, type Currency, type InventoryItem } from "@/lib/types";
import { deleteCharacter, patchCharacter, setCharacterToken } from "./actions";
import { useT } from "@/i18n/client";

const SHORT: Record<Ability, string> = { str: "STR", dex: "DEX", con: "CON", int: "INT", wis: "WIS", cha: "CHA" };

type Roll = { id: number; label: string; d20: number; bonus: number };

function d20(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return (buf[0]! % 20) + 1;
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="border border-border border-t-2 border-t-crimson bg-black/30 px-3 py-2 text-center" title={hint}>
      <div className="label mb-0">{label}</div>
      <div className="font-head text-2xl font-bold">{value}</div>
    </div>
  );
}

function Pips({ total, filled, onSet, disabled, label, tone = "crimson" }: {
  total: number;
  filled: number;
  onSet: (n: number) => void;
  disabled: boolean;
  label: string;
  tone?: "crimson" | "green";
}) {
  const on = tone === "green" ? "bg-[#5fd37a] border-[#5fd37a]" : "bg-crimson border-accent";
  return (
    <span className="inline-flex gap-1" role="group" aria-label={label}>
      {Array.from({ length: total }, (_, i) => (
        <button
          key={i}
          type="button"
          disabled={disabled}
          aria-label={`${label} ${i + 1}`}
          aria-pressed={i < filled}
          onClick={() => onSet(i < filled ? i : i + 1)}
          className={`size-4 rotate-45 border transition ${i < filled ? on : "border-[#ffffff50] bg-black/40"} disabled:cursor-default`}
        />
      ))}
    </span>
  );
}

export function CharacterSheet({
  initial,
  canEdit,
  ownerName,
  tokenUrl,
}: {
  initial: Character;
  canEdit: boolean;
  ownerName: string;
  tokenUrl: string | null;
}) {
  const t = useT();
  const uid = useId();
  const router = useRouter();
  const [c, setC] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const [amount, setAmount] = useState("");
  const [rolls, setRolls] = useState<Roll[]>([]);
  const rollSeq = useRef(0);
  const campaignId = c.campaign_id;
  const prof = proficiencyBonus(c.level);
  const readOnly = !canEdit;

  // Follow changes made elsewhere (the GM's party tab on the live table).
  // Needs the characters table in the Realtime publication (migration 0003).
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`character-${initial.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "characters", filter: `id=eq.${initial.id}` },
        (payload) => setC((prev) => ({ ...prev, ...(payload.new as Character) })),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [initial.id]);

  /** Optimistic change: show it now, save it, roll back if the save fails. */
  function save(patch: Partial<Character>) {
    if (readOnly) return;
    const before = c;
    setC({ ...c, ...patch });
    setError(null);
    startSaving(async () => {
      const res = await patchCharacter(campaignId, c.id, patch);
      if (res.error) {
        setError(res.error);
        setC(before);
      } else if (res.character) {
        setC(res.character);
      }
    });
  }

  function roll(label: string, bonus: number) {
    const r = { id: ++rollSeq.current, label, d20: d20(), bonus };
    setRolls((prev) => [r, ...prev].slice(0, 6));
  }

  function hp(delta: number) {
    const next = applyHp(c, delta);
    const patch: Partial<Character> = next;
    if (next.hp_current > 0 && c.hp_current === 0) patch.death_saves = { successes: 0, failures: 0 };
    save(patch);
    setAmount("");
  }

  function longRest() {
    const regain = Math.max(1, Math.floor(c.level / 2));
    const slots = Object.fromEntries(Object.entries(c.spell_slots ?? {}).map(([l, s]) => [l, { max: s!.max, used: 0 }]));
    save({
      hp_current: c.hp_max,
      hp_temp: 0,
      hit_dice_used: Math.max(0, c.hit_dice_used - regain),
      death_saves: { successes: 0, failures: 0 },
      spell_slots: slots,
      conditions: c.conditions.filter((x) => x !== "Concentrating"),
    });
  }

  const inventory = c.inventory ?? [];
  const setItem = (idx: number, patch: Partial<InventoryItem>) =>
    save({ inventory: inventory.map((it, j) => (j === idx ? { ...it, ...patch } : it)) });

  const hpPct = Math.max(0, Math.min(100, (c.hp_current / Math.max(1, c.hp_max)) * 100));
  const dc = spellSaveDc(c);
  const atk = spellAttack(c);
  const weight = carriedWeight(c);
  const capacity = (c.abilities?.str ?? 10) * 15;
  const amountN = Number.parseInt(amount, 10);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-4 sm:gap-5">
        <TokenPicture c={c} url={tokenUrl} canEdit={canEdit} onDone={() => router.refresh()} />
        <div className="min-w-0 flex-1 basis-52">
          <p className="eyebrow text-sm sm:text-base">
            {[c.ancestry, t(c.class_name), c.subclass && `(${c.subclass})`].filter(Boolean).join(" ") || t("Adventurer")} {t("· Level")} {c.level}
          </p>
          <h1 className="text-[clamp(2.2rem,6vw,4rem)] font-bold leading-none">{c.name}</h1>
          <p className="mt-1 text-sm text-muted">
            {[c.background, t(c.alignment)].filter(Boolean).join(" · ")}
            {(c.background || c.alignment) && " · "}{t("played by")} {ownerName}
          </p>
        </div>
        {canEdit && (
          <div className="flex w-full gap-2 sm:w-auto">
            <Link href={`/campaigns/${campaignId}/characters/${c.id}/edit`} className="btn-ghost">{t("Edit sheet")}</Link>
            <form
              action={deleteCharacter.bind(null, campaignId, c.id)}
              onSubmit={(e) => {
                if (!window.confirm(t("Delete {name} for good?", { name: c.name }))) e.preventDefault();
              }}
            >
              <button className="btn-ghost btn-danger">{t("Delete")}</button>
            </form>
          </div>
        )}
      </div>

      {readOnly && <p className="text-sm text-muted">{t("You are viewing")} {ownerName}{t("'s character. Only they (or the GM) can change it.")}</p>}
      {error && <p className="border border-crimson bg-black/40 px-3 py-2 text-[#f26457]">{error}</p>}

      {/* Quick stats */}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        <Stat label={t("Armor")} value={c.armor_class} />
        <button type="button" onClick={() => roll(t("Initiative"), initiative(c))} className="text-left" title={t("Roll initiative")}>
          <Stat label={t("Initiative")} value={signed(initiative(c))} />
        </button>
        <Stat label={t("Speed")} value={`${c.speed} ft`} />
        <Stat label={t("Proficiency")} value={signed(prof)} />
        <Stat label={t("Passive Perc.")} value={passivePerception(c)} />
        {dc !== null && <Stat label={t("Spell DC")} value={dc} />}
        {atk !== null && <Stat label={t("Spell attack")} value={signed(atk)} />}
        <button
          type="button"
          disabled={readOnly}
          onClick={() => save({ inspiration: !c.inspiration })}
          className={`border px-3 py-2 text-center transition ${c.inspiration ? "border-accent bg-crimson/40 shadow-[0_0_20px_var(--glow)]" : "border-border bg-black/30"}`}
          aria-pressed={c.inspiration}
        >
          <div className="label mb-0">{t("Inspiration")}</div>
          <div className="font-head text-2xl font-bold">{c.inspiration ? "✦" : "—"}</div>
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        {/* Left column: HP, conditions, abilities */}
        <div className="space-y-6">
          <section className="card space-y-4">
            <div className="flex items-baseline justify-between">
              <h2 className="text-2xl font-bold">{t("Hit points")}</h2>
              {saving && <span className="text-sm text-muted">{t("Saving…")}</span>}
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <span className="font-head text-5xl font-bold" data-testid="hp-current">{c.hp_current}</span>
                <span className="text-2xl text-muted">/ {c.hp_max}</span>
                {c.hp_temp > 0 && <span className="chip border-[#6fa8dc] text-[#9cc7ef]">+{c.hp_temp} {t("temp")}</span>}
              </div>
              <div className="mt-2 h-2 w-full bg-black/50">
                <div className="h-full bg-crimson transition-all" style={{ width: `${hpPct}%` }} />
              </div>
            </div>
            {canEdit && (
              <div className="flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor={`${uid}-amt`}>{t("Amount")}</label>
                <input
                  id={`${uid}-amt`}
                  className="input w-24 text-center"
                  type="number"
                  min={0}
                  inputMode="numeric"
                  placeholder="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                <button type="button" className="btn-ghost btn-danger" disabled={!(amountN > 0)} onClick={() => hp(-amountN)}>{t("Damage")}</button>
                <button type="button" className="btn-ghost" disabled={!(amountN > 0)} onClick={() => hp(amountN)}>{t("Heal")}</button>
                <button type="button" className="btn-ghost" disabled={!(amountN >= 0) || amount === ""} onClick={() => { save({ hp_temp: amountN }); setAmount(""); }}>
                  {t("Set temp")}
                </button>
              </div>
            )}
            {c.hp_current === 0 && (
              <div className="space-y-1 border border-crimson/60 bg-black/30 p-3">
                <p className="label">{t("Death saves")}</p>
                <div className="flex items-center gap-3 text-sm">
                  <span className="w-20">{t("Successes")}</span>
                  <Pips total={3} filled={c.death_saves.successes} disabled={readOnly} label={t("Success")} tone="green"
                    onSet={(n) => save({ death_saves: { ...c.death_saves, successes: n } })} />
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <span className="w-20">{t("Failures")}</span>
                  <Pips total={3} filled={c.death_saves.failures} disabled={readOnly} label={t("Failure")}
                    onSet={(n) => save({ death_saves: { ...c.death_saves, failures: n } })} />
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm">
              <span>
                {t("Hit dice:")} <strong>{c.level - c.hit_dice_used}</strong> / {c.level} d{c.hit_die}
              </span>
              {canEdit && (
                <span className="flex gap-2">
                  <button type="button" className="btn-ghost px-3 py-1 text-sm" disabled={c.hit_dice_used >= c.level}
                    onClick={() => save({ hit_dice_used: c.hit_dice_used + 1 })}>
                    {t("Spend one")}
                  </button>
                  <button type="button" className="btn-ghost px-3 py-1 text-sm" onClick={longRest} title={t("Full HP, regain half your hit dice and all spell slots")}>
                    {t("Long rest")}
                  </button>
                </span>
              )}
            </div>
          </section>

          <section className="card space-y-3">
            <h2 className="text-2xl font-bold">{t("Conditions")}</h2>
            <div className="flex flex-wrap gap-1.5">
              {(readOnly ? c.conditions : CONDITIONS).map((cond) => {
                const on = c.conditions.includes(cond);
                return (
                  <button
                    key={cond}
                    type="button"
                    disabled={readOnly}
                    aria-pressed={on}
                    onClick={() => save({ conditions: on ? c.conditions.filter((x) => x !== cond) : [...c.conditions, cond] })}
                    className={`chip transition ${on ? "border-accent bg-crimson/50 text-white" : "text-muted hover:text-foreground"}`}
                  >
                    {t(cond)}
                  </button>
                );
              })}
              {readOnly && c.conditions.length === 0 && <span className="text-sm text-muted">{t("None")}</span>}
            </div>
          </section>

          <section className="card space-y-3">
            <h2 className="text-2xl font-bold">{t("Abilities")}</h2>
            <p className="text-sm text-muted">{t("Click to roll a check or a save.")}</p>
            <div className="grid grid-cols-3 gap-2">
              {ABILITIES.map((a) => {
                const score = c.abilities?.[a] ?? 10;
                const mod = abilityMod(score);
                const save_ = saveBonus(c, a);
                const profSave = c.save_proficiencies?.includes(a);
                return (
                  <div key={a} className="border border-border border-t-2 border-t-crimson bg-black/30 p-2 text-center">
                    <button type="button" className="w-full" onClick={() => roll(t("{ability} check", { ability: t(ABILITY_NAMES[a]) }), mod)} title={t("Roll a {ability} check", { ability: t(ABILITY_NAMES[a]) })}>
                      <div className="label mb-0">{t(SHORT[a])}</div>
                      <div className="font-head text-3xl font-bold leading-tight text-accent">{signed(mod)}</div>
                      <div className="text-sm text-muted">{score}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => roll(t("{ability} save", { ability: t(ABILITY_NAMES[a]) }), save_)}
                      className={`mt-1 w-full border-t border-border pt-1 text-sm ${profSave ? "text-foreground" : "text-muted"}`}
                      title={t("Roll a {ability} saving throw", { ability: t(ABILITY_NAMES[a]) })}
                    >
                      {profSave ? "◆" : "◇"} {t("Save {mod}", { mod: signed(save_) })}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card space-y-2">
            <h2 className="text-2xl font-bold">{t("Skills")}</h2>
            <ul className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-1">
              {SKILLS.map((s) => {
                const rank = c.skills?.[s.key] ?? 0;
                const b = skillBonus(c, s.key, s.ability);
                return (
                  <li key={s.key}>
                    <button type="button" onClick={() => roll(t(s.name), b)} className="flex w-full items-center gap-2 px-1 py-0.5 text-left hover:bg-crimson/20">
                      <span className={rank ? "text-accent" : "text-muted"} title={rank === 2 ? t("Expertise") : rank ? t("Proficient") : t("Not proficient")}>
                        {rank === 2 ? "◆◆" : rank ? "◆" : "◇"}
                      </span>
                      <span className="w-9 text-right font-sc">{signed(b)}</span>
                      <span>{t(s.name)}</span>
                      <span className="ml-auto text-xs text-muted">{t(SHORT[s.ability])}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        {/* Right column: rolls, attacks, inventory, spells, text */}
        <div className="space-y-6">
          <section className="card space-y-2" aria-live="polite">
            <h2 className="text-2xl font-bold">{t("Rolls")}</h2>
            {rolls.length === 0 && <p className="text-sm text-muted">{t("Click an ability, save, skill or attack to roll a d20.")}</p>}
            <ul className="space-y-1">
              {rolls.map((r, i) => (
                <li key={r.id} className={`flex items-baseline gap-3 ${i === 0 ? "text-lg" : "text-sm text-muted"}`}>
                  <span className={`font-head font-bold ${i === 0 ? "text-3xl text-accent" : ""} ${r.d20 === 20 ? "text-[#5fd37a]" : r.d20 === 1 ? "text-[#f26457]" : ""}`}>
                    {r.d20 + r.bonus}
                  </span>
                  <span>{r.label}</span>
                  <span className="ml-auto text-xs text-muted">
                    d20 {r.d20}{r.bonus ? ` ${signed(r.bonus)}` : ""}{r.d20 === 20 ? t(" · natural 20") : r.d20 === 1 ? t(" · natural 1") : ""}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="card space-y-2">
            <h2 className="text-2xl font-bold">{t("Attacks")}</h2>
            {(c.attacks ?? []).length === 0 && <p className="text-sm text-muted">{t("No attacks yet")}{canEdit ? t(": add them under Edit sheet.") : "."}</p>}
            <ul className="divide-y divide-border">
              {(c.attacks ?? []).map((a) => {
                const bonus = Number.parseInt(a.bonus, 10);
                return (
                  <li key={a.id} className="flex items-center gap-3 py-1.5">
                    <span className="font-head text-lg font-bold">{a.name}</span>
                    <span className="text-muted">{a.damage}</span>
                    {!Number.isNaN(bonus) && (
                      <button type="button" className="btn-ghost ml-auto px-3 py-0.5 text-sm" onClick={() => roll(`${a.name} attack`, bonus)}>
                        {t("Hit")} {signed(bonus)}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="card space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-2xl font-bold">{t("Inventory")}</h2>
              <span className={`text-sm ${weight > capacity ? "text-[#f26457]" : "text-muted"}`}>
                {t("Carrying")} {Math.round(weight * 10) / 10} / {capacity} {t("lb")}
              </span>
            </div>
            {inventory.length === 0 && <p className="text-sm text-muted">{t("Nothing carried yet.")}</p>}
            {inventory.length > 0 && (
              <table className="w-full text-sm">
                <thead>
                  <tr className="font-sc text-[0.85rem] tracking-[0.1em] text-muted">
                    <th className="py-1 text-left font-normal">{t("Item")}</th>
                    <th className="w-28 py-1 text-center font-normal">{t("Qty")}</th>
                    <th className="w-16 py-1 text-right font-normal">{t("lb")}</th>
                    <th className="w-12 py-1 text-center font-normal" title={t("Equipped")}>{t("Worn")}</th>
                    {canEdit && <th className="w-8" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {inventory.map((it, idx) => (
                    <tr key={it.id} className={it.qty === 0 ? "opacity-50" : ""}>
                      <td className="py-1.5">
                        <span className={it.equipped ? "text-foreground" : ""}>{it.name}</span>
                        {it.notes && <span className="block text-xs text-muted">{it.notes}</span>}
                      </td>
                      <td className="py-1.5 text-center">
                        {canEdit ? (
                          <span className="inline-flex items-center gap-1">
                            <button type="button" className="btn-ghost px-2 py-0 text-sm" aria-label={t("One less {item}", { item: it.name })} disabled={it.qty <= 0} onClick={() => setItem(idx, { qty: it.qty - 1 })}>−</button>
                            <span className="w-8 text-center">{it.qty}</span>
                            <button type="button" className="btn-ghost px-2 py-0 text-sm" aria-label={t("One more {item}", { item: it.name })} onClick={() => setItem(idx, { qty: it.qty + 1 })}>+</button>
                          </span>
                        ) : it.qty}
                      </td>
                      <td className="py-1.5 text-right text-muted">{it.weight ? Math.round(it.weight * it.qty * 10) / 10 : "–"}</td>
                      <td className="py-1.5 text-center">
                        <input type="checkbox" aria-label={`${it.name} equipped`} checked={it.equipped} disabled={readOnly} onChange={(e) => setItem(idx, { equipped: e.target.checked })} />
                      </td>
                      {canEdit && (
                        <td className="py-1.5 text-right">
                          <button type="button" className="text-muted hover:text-accent" aria-label={t("Remove {item}", { item: it.name })} onClick={() => save({ inventory: inventory.filter((_, j) => j !== idx) })}>✕</button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {canEdit && <AddItem onAdd={(item) => save({ inventory: [...inventory, item] })} />}
            <CurrencyRow currency={c.currency} readOnly={readOnly} onChange={(currency) => save({ currency })} />
          </section>

          {(c.spellcasting_ability || Object.keys(c.spell_slots ?? {}).length > 0) && (
            <section className="card space-y-3">
              <h2 className="text-2xl font-bold">{t("Spells")}</h2>
              {Object.keys(c.spell_slots ?? {}).length > 0 && (
                <div className="space-y-1">
                  <p className="label">{t("Slots (filled = still available)")}</p>
                  {SPELL_LEVELS.filter((l) => c.spell_slots?.[l]).map((l) => {
                    const s = c.spell_slots[l]!;
                    return (
                      <div key={l} className="flex items-center gap-3 text-sm">
                        <span className="w-16">{t("Level")} {l}</span>
                        <Pips total={s.max} filled={s.max - s.used} disabled={readOnly} label={t("Level {n} slot", { n: l })}
                          onSet={(n) => save({ spell_slots: { ...c.spell_slots, [l]: { max: s.max, used: s.max - n } } })} />
                        <span className="text-muted">{s.max - s.used} / {s.max}</span>
                      </div>
                    );
                  })}
                </div>
              )}
              {c.spells && <p className="whitespace-pre-wrap">{c.spells}</p>}
            </section>
          )}

          {(c.features || c.proficiencies_text) && (
            <section className="card grid gap-4 sm:grid-cols-2">
              {c.features && (
                <div>
                  <h3 className="text-xl font-bold">{t("Features and traits")}</h3>
                  <p className="whitespace-pre-wrap text-[0.98rem]">{c.features}</p>
                </div>
              )}
              {c.proficiencies_text && (
                <div>
                  <h3 className="text-xl font-bold">{t("Proficiencies and languages")}</h3>
                  <p className="whitespace-pre-wrap text-[0.98rem]">{c.proficiencies_text}</p>
                </div>
              )}
            </section>
          )}

          <section className="card space-y-2">
            <h2 className="text-2xl font-bold">{t("Notes")}</h2>
            {canEdit ? (
              <NotesBox key={c.notes} value={c.notes} onSave={(notes) => notes !== c.notes && save({ notes })} />
            ) : (
              <p className="whitespace-pre-wrap">{c.notes || <span className="text-muted">{t("No notes.")}</span>}</p>
            )}
            <p className="text-xs text-muted">{t("XP:")} {c.experience.toLocaleString()}</p>
          </section>
        </div>
      </div>
    </div>
  );
}

function NotesBox({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const t = useT();
  const [text, setText] = useState(value);
  return (
    <textarea
      className="input"
      rows={6}
      aria-label={t("Notes")}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => onSave(text)}
      placeholder={t("Session notes, names, quests… (saves when you click away)")}
    />
  );
}

function AddItem({ onAdd }: { onAdd: (item: InventoryItem) => void }) {
  const t = useT();
  const uid = useId();
  const [name, setName] = useState("");
  const [qty, setQty] = useState("1");
  const [weight, setWeight] = useState("");
  return (
    <form
      className="flex flex-wrap items-end gap-2 border-t border-border pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onAdd({
          id: Math.random().toString(36).slice(2, 10),
          name: name.trim(),
          qty: Math.max(0, Number.parseInt(qty, 10) || 1),
          weight: Math.max(0, Number.parseFloat(weight) || 0),
          equipped: false,
          notes: "",
        });
        setName("");
        setQty("1");
        setWeight("");
      }}
    >
      <div className="min-w-40 flex-1">
        <label className="label" htmlFor={`${uid}-n`}>{t("New item")}</label>
        <input className="input" id={`${uid}-n`} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Rope, hempen (50 ft)")} maxLength={120} />
      </div>
      <div className="w-20">
        <label className="label" htmlFor={`${uid}-q`}>{t("Qty")}</label>
        <input className="input" id={`${uid}-q`} type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} />
      </div>
      <div className="w-24">
        <label className="label" htmlFor={`${uid}-w`}>{t("lb each")}</label>
        <input className="input" id={`${uid}-w`} type="number" min={0} step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} />
      </div>
      <button className="btn-ghost h-[2.9rem]">{t("Add")}</button>
    </form>
  );
}

const COINS: (keyof Currency)[] = ["pp", "gp", "ep", "sp", "cp"];

function CurrencyRow({ currency, readOnly, onChange }: { currency: Currency; readOnly: boolean; onChange: (c: Currency) => void }) {
  const t = useT();
  const uid = useId();
  return (
    <div className="grid grid-cols-5 gap-2 border-t border-border pt-3">
      {COINS.map((k) => (
        <div key={k} className="text-center">
          <label className="label" htmlFor={`${uid}-${k}`}>{t(k.toUpperCase())}</label>
          <input
            key={currency?.[k] ?? 0}
            id={`${uid}-${k}`}
            className="input px-1 text-center"
            type="number"
            min={0}
            defaultValue={currency?.[k] ?? 0}
            disabled={readOnly}
            onBlur={(e) => {
              const v = Math.max(0, Number.parseInt(e.target.value, 10) || 0);
              if (v !== (currency?.[k] ?? 0)) onChange({ ...currency, [k]: v });
            }}
          />
        </div>
      ))}
    </div>
  );
}

function TokenPicture({ c, url, canEdit, onDone }: { c: Character; url: string | null; canEdit: boolean; onDone: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const size = "size-24";

  async function upload(file: File) {
    setErr(null);
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : file.type === "image/jpeg" ? "jpg" : null;
    if (!ext) return setErr(t("Use a PNG, JPG or WebP picture."));
    if (file.size > 5 * 1024 * 1024) return setErr(t("Keep the picture under 5 MB."));
    setBusy(true);
    const path = `${c.campaign_id}/characters/tokens/${c.id}-${Date.now()}.${ext}`;
    const supabase = createClient();
    const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file, { contentType: file.type });
    if (error) {
      setBusy(false);
      return setErr(error.message);
    }
    const res = await setCharacterToken(c.campaign_id, c.id, path);
    setBusy(false);
    if (res.error) return setErr(res.error);
    onDone();
  }

  const disc = (
    <div
      className={`${size} relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border-[3px] font-head text-3xl font-bold text-white shadow-[0_0_30px_var(--glow)]`}
      style={{ background: c.token_color, borderColor: c.token_color }}
    >
      {url ? (
        // Signed URL, changes every hour.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={`${c.name} token`} className="size-full object-cover" />
      ) : (
        <span>{initials(c.token_label || c.name)}</span>
      )}
      {busy && <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-sm">…</span>}
    </div>
  );

  if (!canEdit) return disc;
  return (
    <div className="flex flex-col items-center gap-1">
      <label className="cursor-pointer" title={t("Upload a token picture")}>
        {disc}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          aria-label={t("Token picture")}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
            e.target.value = "";
          }}
        />
      </label>
      <span className="text-xs text-muted">{url ? t("Change picture") : t("Add picture")}</span>
      {url && (
        <button type="button" className="text-xs text-muted hover:text-accent" onClick={async () => { await setCharacterToken(c.campaign_id, c.id, null); onDone(); }}>
          {t("Remove")}
        </button>
      )}
      {err && <span className="max-w-40 text-center text-xs text-[#f26457]">{err}</span>}
    </div>
  );
}
