"use client";

import { useActionState, useId, useState } from "react";
import { ABILITY_NAMES, ALIGNMENTS, CLASSES, SKILLS, SPELL_LEVELS, classPreset, proficiencyBonus } from "@/modules/characters/dnd";
import { ABILITIES, abilityMod, signed, type Ability, type Attack, type Character } from "@/lib/types";
import { createCharacter, updateCharacterSheet, type FormState } from "./actions";
import { useT } from "@/i18n/client";

const SHORT: Record<Ability, string> = { str: "STR", dex: "DEX", con: "CON", int: "INT", wis: "WIS", cha: "CHA" };

function Field({ label, id, children, className = "" }: { label: string; id: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="label" htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

/** The full create / edit form for a 5e-style character sheet. */
export function CharacterSheetForm({ campaignId, character, templateId }: { campaignId: string; character?: Character; templateId?: string }) {
  const t = useT();
  const uid = useId();
  const id = (k: string) => `${uid}-${k}`;
  const c = character;
  const bound = c ? updateCharacterSheet.bind(null, campaignId, c.id) : createCharacter.bind(null, campaignId);
  const [state, action, pending] = useActionState<FormState, FormData>(bound, {});

  // Fields the class preset can fill in, and fields that feed the live
  // modifiers, are controlled; everything else is a plain form field.
  const [className, setClassName] = useState(c?.class_name ?? "");
  const [level, setLevel] = useState(c?.level ?? 1);
  const [hitDie, setHitDie] = useState(c?.hit_die ?? 8);
  const [casting, setCasting] = useState<string>(c?.spellcasting_ability ?? "");
  const [saves, setSaves] = useState<Ability[]>(c?.save_proficiencies ?? []);
  const [scores, setScores] = useState<Record<Ability, number>>(
    c?.abilities ?? { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
  );
  const [skills, setSkills] = useState<Record<string, number>>(c?.skills as Record<string, number> ?? {});
  const [attacks, setAttacks] = useState<Attack[]>(c?.attacks ?? []);
  const [color, setColor] = useState(c?.token_color ?? "#b3162a");
  const prof = proficiencyBonus(level);

  function onClass(value: string) {
    setClassName(value);
    const preset = classPreset(value);
    // Only fill in on a new sheet, so an edit never overwrites choices.
    if (preset && !c) {
      setHitDie(preset.hitDie);
      setSaves(preset.saves);
      setCasting(preset.spellcasting ?? "");
    }
  }

  return (
    <form action={action} className="space-y-8">
      {templateId && <input type="hidden" name="template_id" value={templateId} />}
      <fieldset disabled={pending} className="space-y-8">
        {/* Identity */}
        <section className="card space-y-4">
          <h2 className="text-2xl font-bold">{t("Who they are")}</h2>
          <div className="grid gap-3 sm:grid-cols-6">
            <Field label={t("Name")} id={id("name")} className="sm:col-span-3">
              <input className="input" id={id("name")} name="name" defaultValue={c?.name} required maxLength={100} />
            </Field>
            <Field label={t("Ancestry")} id={id("ancestry")} className="sm:col-span-3">
              <input className="input" id={id("ancestry")} name="ancestry" defaultValue={c?.ancestry} placeholder={t("Elf, Dwarf, Human…")} maxLength={100} />
            </Field>
            <Field label={t("Class")} id={id("class")} className="sm:col-span-2">
              <input
                className="input"
                id={id("class")}
                name="class_name"
                list={id("classes")}
                value={className}
                onChange={(e) => onClass(e.target.value)}
                placeholder={t("Pick or type")}
                maxLength={100}
              />
              <datalist id={id("classes")}>
                {CLASSES.map((k) => <option key={k.name} value={k.name}>{t(k.name)}</option>)}
              </datalist>
            </Field>
            <Field label={t("Subclass")} id={id("subclass")} className="sm:col-span-2">
              <input className="input" id={id("subclass")} name="subclass" defaultValue={c?.subclass} maxLength={100} />
            </Field>
            <Field label={t("Level")} id={id("level")}>
              <input
                className="input"
                id={id("level")}
                name="level"
                type="number"
                min={1}
                max={20}
                value={level}
                onChange={(e) => setLevel(Math.min(20, Math.max(1, Number(e.target.value) || 1)))}
              />
            </Field>
            <Field label={t("Experience")} id={id("xp")}>
              <input className="input" id={id("xp")} name="experience" type="number" min={0} defaultValue={c?.experience ?? 0} />
            </Field>
            <Field label={t("Background")} id={id("background")} className="sm:col-span-3">
              <input className="input" id={id("background")} name="background" defaultValue={c?.background} placeholder={t("Soldier, Sage…")} maxLength={100} />
            </Field>
            <Field label={t("Alignment")} id={id("alignment")} className="sm:col-span-3">
              <input className="input" id={id("alignment")} name="alignment" list={id("alignments")} defaultValue={c?.alignment} maxLength={40} />
              <datalist id={id("alignments")}>
                {ALIGNMENTS.map((a) => <option key={a} value={a}>{t(a)}</option>)}
              </datalist>
            </Field>
          </div>
        </section>

        {/* Combat */}
        <section className="card space-y-4">
          <h2 className="text-2xl font-bold">{t("In a fight")}</h2>
          <div className="grid gap-3 sm:grid-cols-6">
            <Field label={t("Max HP")} id={id("hpmax")}>
              <input className="input" id={id("hpmax")} name="hp_max" type="number" min={1} defaultValue={c?.hp_max ?? 10} />
            </Field>
            {c && (
              <Field label={t("Current HP")} id={id("hp")}>
                <input className="input" id={id("hp")} name="hp_current" type="number" min={0} defaultValue={c.hp_current} />
              </Field>
            )}
            {c && (
              <Field label={t("Temp HP")} id={id("temp")}>
                <input className="input" id={id("temp")} name="hp_temp" type="number" min={0} defaultValue={c.hp_temp} />
              </Field>
            )}
            <Field label={t("Hit die")} id={id("hitdie")}>
              <select className="input" id={id("hitdie")} name="hit_die" value={hitDie} onChange={(e) => setHitDie(Number(e.target.value))}>
                {[6, 8, 10, 12].map((d) => <option key={d} value={d}>d{d}</option>)}
              </select>
            </Field>
            <Field label={t("Armor class")} id={id("ac")}>
              <input className="input" id={id("ac")} name="armor_class" type="number" min={0} defaultValue={c?.armor_class ?? 10} />
            </Field>
            <Field label={t("Speed (ft)")} id={id("speed")}>
              <input className="input" id={id("speed")} name="speed" type="number" min={0} defaultValue={c?.speed ?? 30} />
            </Field>
            <Field label={t("Initiative (blank = DEX {mod})", { mod: signed(abilityMod(scores.dex)) })} id={id("init")} className="sm:col-span-2">
              <input className="input" id={id("init")} name="initiative_bonus" type="number" defaultValue={c?.initiative_bonus ?? ""} />
            </Field>
          </div>
          <p className="text-sm text-muted">{t("Proficiency bonus at level")} {level}: <span className="text-accent">{signed(prof)}</span></p>
        </section>

        {/* Abilities and saves */}
        <section className="card space-y-4">
          <h2 className="text-2xl font-bold">{t("Abilities and saving throws")}</h2>
          <p className="text-sm text-muted">{t("Tick an ability to add your proficiency bonus to its saving throw.")}</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {ABILITIES.map((a) => {
              const mod = abilityMod(scores[a]);
              const proficient = saves.includes(a);
              return (
                <div key={a} className="border border-border border-t-2 border-t-crimson bg-shade/30 p-3 text-center">
                  <label className="label" htmlFor={id(`ab-${a}`)} title={t(ABILITY_NAMES[a])}>{t(SHORT[a])}</label>
                  <input
                    className="input text-center text-xl"
                    id={id(`ab-${a}`)}
                    name={`ability_${a}`}
                    type="number"
                    min={1}
                    max={30}
                    value={scores[a]}
                    onChange={(e) => setScores({ ...scores, [a]: Number(e.target.value) || 0 })}
                  />
                  <div className="mt-1 font-sc text-lg text-accent">{signed(mod)}</div>
                  <label className="mt-1 flex items-center justify-center gap-1.5 text-sm">
                    <input
                      type="checkbox"
                      name={`save_${a}`}
                      checked={proficient}
                      onChange={(e) => setSaves(e.target.checked ? [...saves, a] : saves.filter((s) => s !== a))}
                    />
                    {t("Save {mod}", { mod: signed(mod + (proficient ? prof : 0)) })}
                  </label>
                </div>
              );
            })}
          </div>
        </section>

        {/* Skills */}
        <section className="card space-y-4">
          <h2 className="text-2xl font-bold">{t("Skills")}</h2>
          <div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {SKILLS.map((s) => {
              const rank = skills[s.key] ?? 0;
              return (
                <div key={s.key} className="flex items-center gap-2">
                  <select
                    className="input w-auto px-2 py-1 text-sm"
                    name={`skill_${s.key}`}
                    aria-label={t("{skill} proficiency", { skill: t(s.name) })}
                    value={rank}
                    onChange={(e) => setSkills({ ...skills, [s.key]: Number(e.target.value) })}
                  >
                    <option value={0}>—</option>
                    <option value={1}>{t("Prof.")}</option>
                    <option value={2}>{t("Expert")}</option>
                  </select>
                  <span className="w-10 text-right font-sc text-accent">{signed(abilityMod(scores[s.ability]) + rank * prof)}</span>
                  <span>{t(s.name)} <span className="text-sm text-muted">({t(SHORT[s.ability])})</span></span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Attacks */}
        <section className="card space-y-4">
          <h2 className="text-2xl font-bold">{t("Attacks")}</h2>
          <input type="hidden" name="attacks" value={JSON.stringify(attacks)} />
          {attacks.length === 0 && <p className="text-sm text-muted">{t("No attacks yet.")}</p>}
          <div className="space-y-2">
            {attacks.map((a, idx) => {
              const set = (k: keyof Attack, v: string) => setAttacks(attacks.map((x, j) => (j === idx ? { ...x, [k]: v } : x)));
              return (
                <div key={a.id} className="grid grid-cols-[2fr_1fr_2fr_auto] gap-2">
                  <input className="input" aria-label={t("Attack name")} placeholder={t("Longsword")} value={a.name} onChange={(e) => set("name", e.target.value)} />
                  <input className="input" aria-label={t("To hit")} placeholder="+5" value={a.bonus} onChange={(e) => set("bonus", e.target.value)} />
                  <input className="input" aria-label={t("Damage")} placeholder={t("1d8+3 slashing")} value={a.damage} onChange={(e) => set("damage", e.target.value)} />
                  <button type="button" className="btn-ghost btn-danger" onClick={() => setAttacks(attacks.filter((_, j) => j !== idx))} aria-label={t("Remove attack")}>✕</button>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setAttacks([...attacks, { id: Math.random().toString(36).slice(2, 10), name: "", bonus: "", damage: "" }])}
          >
            {t("+ Add attack")}
          </button>
        </section>

        {/* Spellcasting */}
        <section className="card space-y-4">
          <h2 className="text-2xl font-bold">{t("Spellcasting")}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t("Spellcasting ability")} id={id("casting")}>
              <select className="input" id={id("casting")} name="spellcasting_ability" value={casting} onChange={(e) => setCasting(e.target.value)}>
                <option value="">{t("None")}</option>
                <option value="int">{t("Intelligence")}</option>
                <option value="wis">{t("Wisdom")}</option>
                <option value="cha">{t("Charisma")}</option>
              </select>
            </Field>
          </div>
          {casting && (
            <>
              <p className="label">{t("Spell slots per level")}</p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-9">
                {SPELL_LEVELS.map((l) => (
                  <div key={l} className="text-center">
                    <label className="label" htmlFor={id(`slot-${l}`)}>{l}</label>
                    <input className="input px-1 text-center" id={id(`slot-${l}`)} name={`slots_${l}`} type="number" min={0} max={9} defaultValue={c?.spell_slots?.[l]?.max ?? 0} />
                    <input type="hidden" name={`slots_used_${l}`} value={c?.spell_slots?.[l]?.used ?? 0} />
                  </div>
                ))}
              </div>
              <Field label={t("Spells known / prepared")} id={id("spells")}>
                <textarea className="input" id={id("spells")} name="spells" rows={6} defaultValue={c?.spells} placeholder={t("Cantrips: Fire Bolt, Light\n1st: Magic Missile, Shield")} />
              </Field>
            </>
          )}
          {!casting && <input type="hidden" name="spells" value={c?.spells ?? ""} />}
        </section>

        {/* Text blocks */}
        <section className="card grid gap-4 lg:grid-cols-2">
          <Field label={t("Features and traits")} id={id("features")}>
            <textarea className="input" id={id("features")} name="features" rows={8} defaultValue={c?.features} placeholder={t("Darkvision, Sneak Attack 1d6…")} />
          </Field>
          <Field label={t("Other proficiencies and languages")} id={id("profs")}>
            <textarea className="input" id={id("profs")} name="proficiencies_text" rows={8} defaultValue={c?.proficiencies_text} placeholder={t("Light armor, simple weapons, thieves' tools; Common, Elvish")} />
          </Field>
          <Field label={t("Notes and backstory")} id={id("notes")} className="lg:col-span-2">
            <textarea className="input" id={id("notes")} name="notes" rows={6} defaultValue={c?.notes} />
          </Field>
        </section>

        {/* Token */}
        <section className="card space-y-4">
          <h2 className="text-2xl font-bold">{t("Token on the map")}</h2>
          <div className="flex flex-wrap items-end gap-4">
            <div
              className="flex size-16 items-center justify-center rounded-full border-2 font-head text-xl font-bold text-white"
              style={{ background: color, borderColor: "#e9e2d4" }}
              aria-hidden
            >
              {(c?.name ?? "?").slice(0, 2).toUpperCase()}
            </div>
            <Field label={t("Colour")} id={id("color")}>
              <input className="h-11 w-20 cursor-pointer border border-border bg-shade/40" id={id("color")} name="token_color" type="color" value={color} onChange={(e) => setColor(e.target.value)} />
            </Field>
            <Field label={t("Label (blank = name)")} id={id("tlabel")}>
              <input className="input" id={id("tlabel")} name="token_label" maxLength={40} defaultValue={c?.token_label} />
            </Field>
            <Field label={t("Size")} id={id("tsize")}>
              <select className="input" id={id("tsize")} name="token_size" defaultValue={String(c?.token_size ?? 1)}>
                <option value="0.5">{t("Tiny (½)")}</option>
                <option value="1">{t("Small / Medium (1)")}</option>
                <option value="2">{t("Large (2)")}</option>
                <option value="3">{t("Huge (3)")}</option>
                <option value="4">{t("Gargantuan (4)")}</option>
              </select>
            </Field>
          </div>
          <p className="text-sm text-muted">{t("You can add a picture for the token on the character sheet after saving.")}</p>
        </section>
      </fieldset>

      {state.error && <p className="text-bad">{state.error}</p>}
      <div className="sticky bottom-0 -mx-4 border-t border-border bg-background/95 px-4 py-3 sm:-mx-5 sm:px-5">
        <button className="btn" disabled={pending}>
          {pending ? t("Saving…") : c ? t("Save sheet") : t("Create character")}
        </button>
      </div>
    </form>
  );
}
