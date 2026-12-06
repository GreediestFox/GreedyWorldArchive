"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { initials, type ChatMessage, type Grid, type LiveChoice, type PartyMember, type Token } from "@/modules/table/live";
import { ABILITIES, abilityModifier, type Ability, type Character } from "@/lib/types";
import { useLang, useT } from "@/i18n/client";
import { localeOf } from "@/i18n/core";

const ABILITY_NAMES: Record<Ability, string> = {
  str: "Strength",
  dex: "Dexterity",
  con: "Constitution",
  int: "Intelligence",
  wis: "Wisdom",
  cha: "Charisma",
};

export type RollFn = (formula: string, label?: string) => void;

// ---------------------------------------------------------------------------
// Chat and dice
// ---------------------------------------------------------------------------

export function ChatPanel({
  messages,
  member,
  meId,
  isGm,
  readOnly = false,
  toGm,
  setToGm,
  onSend,
  onRoll,
}: {
  messages: ChatMessage[];
  member: (id: string) => PartyMember | undefined;
  meId: string;
  isGm: boolean;
  readOnly?: boolean;
  toGm: boolean;
  setToGm: (v: boolean) => void;
  onSend: (text: string) => Promise<boolean>;
  onRoll: RollFn;
}) {
  const t = useT();
  const uid = useId();
  const [text, setText] = useState("");
  const [formula, setFormula] = useState("1d20");
  const list = useRef<HTMLDivElement>(null);

  // Stay at the bottom as messages come in.
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const line = text.trim();
    if (!line) return;
    // "/r 2d6+3 fireball" rolls, like most tabletop chats.
    const roll = line.match(/^\/(?:r|roll)\s+(\S+)\s*(.*)$/i);
    if (roll) {
      onRoll(roll[1], roll[2]);
      setText("");
    } else if (await onSend(line)) {
      setText("");
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={list} className="flex-1 space-y-2 overflow-y-auto p-3" aria-live="polite">
        {messages.length === 0 && (
          <p className="p-2 text-sm text-muted">
            {t("No messages yet. Say hello, or roll with the dice below. Type")} <code>/r 2d6+3</code> {t("to roll from the chat.")}
          </p>
        )}
        {messages.map((m) => (
          <Message key={m.id} m={m} who={member(m.user_id)} mine={m.user_id === meId} />
        ))}
      </div>

      {readOnly ? (
        <p className="border-t border-white/10 p-3 text-sm text-muted">{t("Observing: you can read the chat, not write or roll.")}</p>
      ) : (
      <div className="space-y-2 border-t border-white/10 p-3">
        <div className="flex flex-wrap gap-1" role="group" aria-label={t("Quick dice")}>
          {[4, 6, 8, 10, 12, 20, 100].map((d) => (
            <button key={d} type="button" className="btn-ghost px-2 py-1 text-sm" onClick={() => onRoll(`1d${d}`)}>
              d{d}
            </button>
          ))}
        </div>
        <form
          className="flex gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            if (formula.trim()) onRoll(formula.trim());
          }}
        >
          <label htmlFor={`${uid}-f`} className="sr-only">{t("Dice formula")}</label>
          <input
            id={`${uid}-f`}
            className="input py-1.5 font-mono text-sm"
            value={formula}
            onChange={(e) => setFormula(e.target.value)}
            placeholder={"2d20kh1+5"}
            title={t("Examples: 1d20+5, 2d6+1d4, 2d20kh1 (advantage), 2d20kl1 (disadvantage)")}
          />
          <button className="btn px-4 py-1.5">{t("Roll")}</button>
        </form>
        <form onSubmit={submit} className="flex gap-1">
          <label htmlFor={`${uid}-m`} className="sr-only">{t("Message")}</label>
          <input
            id={`${uid}-m`}
            className="input py-1.5"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={toGm ? t("Whisper to the GM…") : t("Say something…")}
            maxLength={2000}
          />
          <button className="btn-ghost">{t("Send")}</button>
        </form>
        {!isGm && (
          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" checked={toGm} onChange={(e) => setToGm(e.target.checked)} /> {t("Only to the GM (messages and rolls)")}
          </label>
        )}
      </div>
      )}
    </div>
  );
}

function Message({ m, who, mine }: { m: ChatMessage; who?: PartyMember; mine: boolean }) {
  const t = useT();
  const name = who?.name ?? t("Someone");
  const color = who?.color ?? "#a89f8f";
  const time = new Date(m.created_at).toLocaleTimeString(localeOf(useLang()), { hour: "2-digit", minute: "2-digit" });
  return (
    <div className={`border-l-2 bg-black/30 px-3 py-2 ${m.to_gm ? "border-dashed" : ""}`} style={{ borderLeftColor: color }}>
      <div className="flex items-baseline justify-between gap-2 text-[0.8rem]">
        <span className="font-sc tracking-[0.06em]" style={{ color }}>
          {name}
          {who?.role === "gm" ? t(" (GM)") : ""}
          {m.to_gm ? (mine ? t(" → GM") : t(" whispers")) : ""}
        </span>
        <span className="text-muted">{time}</span>
      </div>
      {m.roll ? <Roll m={m} /> : <p className="whitespace-pre-wrap break-words text-[0.98rem] leading-snug">{m.body}</p>}
    </div>
  );
}

function Roll({ m }: { m: ChatMessage }) {
  const t = useT();
  const roll = m.roll!;
  // A natural 20 or 1 on a single d20 roll gets a colour.
  const d20 = roll.parts.filter((p) => p.sides === 20);
  const kept = d20.length === 1 ? keptDice(d20[0]) : [];
  const crit = kept.length === 1 && kept[0] === 20;
  const fumble = kept.length === 1 && kept[0] === 1;
  return (
    <div className="mt-1" data-roll-total={roll.total}>
      {m.body && <p className="font-head text-[1.05rem] font-bold">{m.body}</p>}
      <div className="flex items-center gap-3">
        <span
          className={`grid h-11 min-w-11 place-items-center border px-2 font-head text-2xl font-bold ${
            crit ? "border-[#5fd37a] text-[#5fd37a]" : fumble ? "border-[#f26457] text-[#f26457]" : "border-crimson"
          }`}
        >
          {roll.total}
        </span>
        <span className="font-mono text-[0.8rem] text-muted">
          {roll.formula}
          <br />
          {roll.parts
            .map((p) =>
              p.rolls
                ? `${p.value < 0 ? "−" : ""}(${p.rolls.join(", ")})${p.keep ? ` k${p.keep}` : ""}`
                : `${p.value < 0 ? "−" : "+"}${Math.abs(p.value)}`,
            )
            .join(" ")}
        </span>
      </div>
      {crit && <p className="eyebrow mt-1 text-sm text-[#5fd37a]">{t("Natural 20!")}</p>}
      {fumble && <p className="eyebrow mt-1 text-sm text-[#f26457]">{t("Natural 1")}</p>}
    </div>
  );
}

function keptDice(p: { rolls?: number[]; keep?: "h" | "l" | null }) {
  if (!p.rolls) return [];
  if (!p.keep) return p.rolls;
  const sorted = [...p.rolls].sort((a, b) => (p.keep === "h" ? b - a : a - b));
  return sorted.slice(0, 1);
}

// ---------------------------------------------------------------------------
// Party: characters, HP, ability checks, tokens
// ---------------------------------------------------------------------------

export function PartyPanel({
  campaignId,
  characters,
  member,
  meId,
  isGm,
  readOnly = false,
  mapShown,
  tokens,
  onRoll,
  onHp,
  onPlaceToken,
}: {
  campaignId: string;
  characters: Character[];
  member: (id: string) => PartyMember | undefined;
  meId: string;
  isGm: boolean;
  readOnly?: boolean;
  mapShown: boolean;
  tokens: Token[];
  onRoll: RollFn;
  onHp: (c: Character, delta: 1 | -1) => void;
  onPlaceToken: (c: Character) => void;
}) {
  const t = useT();
  if (characters.length === 0) {
    return (
      <p className="p-4 text-sm text-muted">
        {t("No characters yet. Create one on the")} <Link href={`/campaigns/${campaignId}`} className="text-accent underline">{t("campaign page")}</Link>.
      </p>
    );
  }
  return (
    <div className="h-full space-y-3 overflow-y-auto p-3">
      {characters.map((c) => {
        const mine = c.owner_id === meId;
        const canEdit = !readOnly && (mine || isGm);
        const owner = member(c.owner_id);
        const ratio = c.hp_max > 0 ? Math.max(0, Math.min(1, c.hp_current / c.hp_max)) : 0;
        const onMap = tokens.some((t) => t.character_id === c.id);
        return (
          <details key={c.id} className="border border-white/10 bg-black/30" open={mine}>
            <summary className="flex cursor-pointer items-center gap-3 p-2.5">
              <span
                className="grid h-10 w-10 shrink-0 place-items-center font-head font-bold text-white"
                style={{ background: owner?.color ?? "#b3162a" }}
              >
                {initials(c.name)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-head text-[1.1rem] font-bold">{c.name}</span>
                <span className="block truncate text-[0.8rem] text-muted">
                  {[c.ancestry, c.class_name].filter(Boolean).join(" ")} {t("· Lv")} {c.level} {t("· AC")} {c.armor_class}
                </span>
                <span className="mt-1 block h-1.5 bg-black/70" title={`HP ${c.hp_current}/${c.hp_max}`}>
                  <span
                    className="block h-full"
                    style={{ width: `${ratio * 100}%`, background: ratio > 0.5 ? "#5fd37a" : ratio > 0.25 ? "#d9a441" : "#f26457" }}
                  />
                </span>
              </span>
            </summary>
            <div className="space-y-3 border-t border-white/10 p-2.5">
              <div className="flex items-center gap-2 text-sm">
                <span className="font-sc tracking-[0.08em] text-muted">{t("HP")}</span>
                {canEdit && (
                  <button type="button" className="btn-ghost h-7 w-7 px-0" aria-label={`${c.name} loses 1 HP`} onClick={() => onHp(c, -1)}>−</button>
                )}
                <span className="min-w-14 text-center font-head text-lg font-bold">
                  {c.hp_current}/{c.hp_max}
                  {c.hp_temp > 0 && <span className="ml-1 text-sm text-[#4fb3d9]" title={t("Temporary hit points")}>+{c.hp_temp}</span>}
                </span>
                {canEdit && (
                  <button type="button" className="btn-ghost h-7 w-7 px-0" aria-label={`${c.name} heals 1 HP`} onClick={() => onHp(c, 1)}>+</button>
                )}
                <span className="ml-auto text-[0.8rem] text-muted">{owner?.name}</span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {ABILITIES.map((a) => {
                  const score = c.abilities?.[a] ?? 10;
                  const mod = abilityModifier(score);
                  return (
                    <button
                      key={a}
                      type="button"
                      disabled={readOnly}
                      className="border border-white/10 bg-black/40 py-1 text-center enabled:hover:border-crimson"
                      title={readOnly ? t(ABILITY_NAMES[a]) : t("Roll a {ability} check", { ability: t(ABILITY_NAMES[a]) })}
                      onClick={() => onRoll(`1d20${mod === "+0" ? "" : mod}`, `${c.name}: ${t("{ability} check", { ability: t(ABILITY_NAMES[a]) })}`)}
                    >
                      <span className="block font-sc text-[0.7rem] uppercase tracking-[0.1em] text-muted">{t(a.toUpperCase())}</span>
                      <span className="block font-head font-bold">{mod}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-2">
                {canEdit && mapShown && !onMap && (
                  <button type="button" className="btn-ghost text-sm" onClick={() => onPlaceToken(c)}>
                    {t("Place token on map")}
                  </button>
                )}
                <Link href={`/campaigns/${campaignId}/characters/${c.id}`} target="_blank" className="btn-ghost text-sm">
                  {t("Full sheet ↗")}
                </Link>
              </div>
            </div>
          </details>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// GM: choose what is on the table, set up the grid, add tokens
// ---------------------------------------------------------------------------

const GROUPS: LiveChoice["group"][] = ["Maps", "Battlemaps", "Handouts", "Lore"];

export function ShowPanel({
  choices,
  current,
  onShow,
  mapShown,
  grid,
  onGrid,
  onAddToken,
}: {
  choices: LiveChoice[];
  current: LiveChoice | undefined;
  onShow: (c: LiveChoice | null) => void;
  mapShown: boolean;
  grid: Grid | null;
  onGrid: (g: Grid | null) => void;
  onAddToken: (label: string, color: string, size: number) => void;
}) {
  const t = useT();
  const uid = useId();
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const matching = needle
    ? choices.filter((c) => [c.title, c.detail, ...c.tags].join(" ").toLowerCase().includes(needle))
    : choices;

  return (
    <div className="h-full space-y-5 overflow-y-auto p-3">
      {mapShown && (
        <>
          <GridSettings grid={grid} onGrid={onGrid} />
          <AddToken onAdd={onAddToken} />
        </>
      )}

      <section className="space-y-2">
        <h2 className="eyebrow text-sm">{t("Show to the table")}</h2>
        <label htmlFor={`${uid}-q`} className="sr-only">{t("Search")}</label>
        <input
          id={`${uid}-q`}
          className="input py-1.5"
          placeholder={t("Search title or tag")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {current && (
          <button type="button" className="btn-ghost btn-danger w-full" onClick={() => onShow(null)}>
            {t("Clear the table")}
          </button>
        )}
      </section>

      {choices.length === 0 && (
        <p className="text-sm text-muted">{t("Nothing to show yet. Upload maps or write lore on the campaign page.")}</p>
      )}
      {choices.length > 0 && matching.length === 0 && <p className="text-sm text-muted">{t("Nothing matches.")}</p>}
      {GROUPS.map((group) => {
        const items = matching.filter((c) => c.group === group);
        if (!items.length) return null;
        return (
          <section key={group} className="space-y-1.5">
            <h3 className="font-sc text-sm tracking-[0.12em] text-muted">{t(group)}</h3>
            <ul className="space-y-1.5">
              {items.map((c) => {
                const on = current?.id === c.id && current.type === c.type;
                return (
                  <li key={`${c.type}:${c.id}`}>
                    <button
                      type="button"
                      onClick={() => onShow(c)}
                      disabled={on}
                      aria-pressed={on}
                      className={`block w-full border px-3 py-2 text-left transition ${
                        on ? "border-crimson bg-crimson/20" : "cursor-pointer border-white/10 bg-black/30 hover:border-crimson"
                      }`}
                    >
                      <span className="block truncate font-head text-[1.05rem] font-bold">{c.title}</span>
                      <span className="flex items-center gap-2 text-[0.8rem] text-muted">
                        <span className="truncate">{c.detail}</span>
                        {!c.shared && <span className="chip shrink-0 text-[0.7rem]">{t("GM only")}</span>}
                        {on && <span className="ml-auto shrink-0 text-accent">{t("On the table")}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function GridSettings({ grid, onGrid }: { grid: Grid | null; onGrid: (g: Grid | null) => void }) {
  const t = useT();
  const uid = useId();
  const g = grid ?? { size: 70, ox: 0, oy: 0, feet: 5 };
  const set = (patch: Partial<Grid>) => onGrid({ ...g, ...patch });
  return (
    <section className="space-y-2 border border-white/10 bg-black/30 p-3">
      <div className="flex items-center justify-between">
        <h2 className="eyebrow text-sm">{t("Grid")}</h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!grid} onChange={(e) => onGrid(e.target.checked ? g : null)} /> {t("Show grid")}
        </label>
      </div>
      {grid && (
        <div className="space-y-2 text-sm">
          <label htmlFor={`${uid}-s`} className="label">{t("Cell size:")} {Math.round(g.size)} {t("px of the map image")}</label>
          <input
            id={`${uid}-s`}
            type="range"
            min={10}
            max={300}
            step={0.5}
            value={g.size}
            onChange={(e) => set({ size: Number(e.target.value) })}
            className="w-full accent-[#b3162a]"
          />
          <div className="grid grid-cols-3 gap-2">
            <NumberField label={t("Shift →")} value={g.ox} onChange={(ox) => set({ ox })} />
            <NumberField label={t("Shift ↓")} value={g.oy} onChange={(oy) => set({ oy })} />
            <NumberField label={t("Feet")} value={g.feet} onChange={(feet) => set({ feet: Math.max(1, feet) })} />
          </div>
        </div>
      )}
    </section>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const uid = useId();
  return (
    <div>
      <label htmlFor={uid} className="label text-[0.75rem]">{label}</label>
      <input
        id={uid}
        type="number"
        className="input px-2 py-1 text-sm"
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
      />
    </div>
  );
}

const TOKEN_COLORS = ["#b3162a", "#5d6b2f", "#2f5d6b", "#6b2f5d", "#8a6a2a", "#3a3a3a"];

function AddToken({ onAdd }: { onAdd: (label: string, color: string, size: number) => void }) {
  const t = useT();
  const uid = useId();
  const [label, setLabel] = useState("");
  const [color, setColor] = useState(TOKEN_COLORS[0]);
  const [size, setSize] = useState(1);
  return (
    <form
      className="space-y-2 border border-white/10 bg-black/30 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        onAdd(label.trim() || t("Monster"), color, size);
        setLabel("");
      }}
    >
      <h2 className="eyebrow text-sm">{t("Add a token")}</h2>
      <label htmlFor={`${uid}-l`} className="sr-only">{t("Token name")}</label>
      <input id={`${uid}-l`} className="input py-1.5" placeholder={t("Goblin, Merchant, Chest…")} value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} />
      <div className="flex items-center gap-1.5">
        {TOKEN_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={t("Colour {c}", { c })}
            aria-pressed={color === c}
            onClick={() => setColor(c)}
            className={`h-6 w-6 rounded-full border-2 ${color === c ? "border-white" : "border-transparent"}`}
            style={{ background: c }}
          />
        ))}
        <label htmlFor={`${uid}-z`} className="sr-only">{t("Size")}</label>
        <select id={`${uid}-z`} className="input ml-auto w-auto px-2 py-1 text-sm" value={size} onChange={(e) => setSize(Number(e.target.value))}>
          <option value={0.5}>{t("Tiny")}</option>
          <option value={1}>{t("Medium")}</option>
          <option value={2}>{t("Large")}</option>
          <option value={3}>{t("Huge")}</option>
          <option value={4}>{t("Gargantuan")}</option>
        </select>
      </div>
      <button className="btn-ghost w-full">{t("Put it in the middle of my view")}</button>
    </form>
  );
}
