"use client";

import { useActionState, useEffect, useRef } from "react";
import { ABILITIES, abilityModifier, type Character } from "@/lib/types";
import { createCharacter, createLoreEntry, updateCharacter, type FormState } from "./actions";

export function LoreForm({ campaignId }: { campaignId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    createLoreEntry.bind(null, campaignId),
    {},
  );
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);

  return (
    <form ref={ref} action={action} className="card space-y-3">
      <h3 className="text-2xl font-bold">New lore entry</h3>
      <input className="input" name="title" placeholder="Title" required maxLength={200} />
      <textarea className="input" name="body" placeholder="Write the lore…" rows={6} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="visible_to_players" /> Show to players now
      </label>
      {state.error && <p className="text-sm text-[#f26457]">{state.error}</p>}
      <button className="btn" disabled={pending}>Save entry</button>
    </form>
  );
}

const LABELS: Record<string, string> = {
  str: "STR", dex: "DEX", con: "CON", int: "INT", wis: "WIS", cha: "CHA",
};

export function CharacterForm({
  campaignId,
  character,
  readOnly = false,
}: {
  campaignId: string;
  character?: Character;
  readOnly?: boolean;
}) {
  const bound = character
    ? updateCharacter.bind(null, campaignId, character.id)
    : createCharacter.bind(null, campaignId);
  const [state, action, pending] = useActionState<FormState, FormData>(bound, {});
  const c = character;

  return (
    <form action={action} className="space-y-4">
      <fieldset disabled={readOnly || pending} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="name">Name</label>
            <input className="input" id="name" name="name" defaultValue={c?.name} required maxLength={100} />
          </div>
          <div>
            <label className="label" htmlFor="ancestry">Ancestry</label>
            <input className="input" id="ancestry" name="ancestry" defaultValue={c?.ancestry} placeholder="Elf, Dwarf…" />
          </div>
          <div>
            <label className="label" htmlFor="class_name">Class</label>
            <input className="input" id="class_name" name="class_name" defaultValue={c?.class_name} placeholder="Rogue…" />
          </div>
          <div>
            <label className="label" htmlFor="level">Level</label>
            <input className="input" id="level" name="level" type="number" min={1} max={20} defaultValue={c?.level ?? 1} />
          </div>
          <div>
            <label className="label" htmlFor="armor_class">Armor class</label>
            <input className="input" id="armor_class" name="armor_class" type="number" min={0} defaultValue={c?.armor_class ?? 10} />
          </div>
          <div>
            <label className="label" htmlFor="hp_current">HP</label>
            <input className="input" id="hp_current" name="hp_current" type="number" defaultValue={c?.hp_current ?? 10} />
          </div>
          <div>
            <label className="label" htmlFor="hp_max">Max HP</label>
            <input className="input" id="hp_max" name="hp_max" type="number" min={1} defaultValue={c?.hp_max ?? 10} />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {ABILITIES.map((a) => {
            const score = c?.abilities?.[a] ?? 10;
            return (
              <div key={a} className="border border-border border-t-2 border-t-crimson bg-black/30 p-2 text-center">
                <label className="label" htmlFor={`ability_${a}`}>{LABELS[a]}</label>
                <input
                  className="input text-center"
                  id={`ability_${a}`}
                  name={`ability_${a}`}
                  type="number"
                  min={1}
                  max={30}
                  defaultValue={score}
                />
                <span className="font-sc text-accent">{abilityModifier(score)}</span>
              </div>
            );
          })}
        </div>

        <div>
          <label className="label" htmlFor="notes">Notes, equipment, backstory</label>
          <textarea className="input" id="notes" name="notes" rows={8} defaultValue={c?.notes} />
        </div>
      </fieldset>

      {state.error && <p className="text-sm text-[#f26457]">{state.error}</p>}
      {state.ok && <p className="text-sm text-[#5fd37a]">Saved.</p>}
      {!readOnly && (
        <button className="btn" disabled={pending}>
          {pending ? "Saving…" : c ? "Save character" : "Create character"}
        </button>
      )}
    </form>
  );
}
