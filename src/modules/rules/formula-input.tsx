"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { checkFormula, FORMULA_FUNCTIONS, refKey } from "@/lib/formula";

export type NameOption = { name: string; group: string };

const GROUP_TITLES: Record<string, string> = {
  sheet: "Sheet values",
  skill: "Skills",
  ability: "Special abilities",
  weapon: "Weapon types",
  damage: "Damage types",
  armor: "Armor types",
  item: "Items",
};

/**
 * A formula field: type # (or press the # button) to pick any value by name,
 * buttons for the functions, and a live check under it.
 */
export function FormulaInput({
  value,
  onChange,
  names,
  label,
  placeholder,
  result,
  compact,
  testId,
}: {
  value: string;
  onChange: (v: string) => void;
  names: NameOption[];
  label?: string;
  placeholder?: string;
  /** What it works out to right now (with the sample hero). */
  result?: number | null;
  compact?: boolean;
  testId?: string;
}) {
  const t = useT();
  const uid = useId();
  const ref = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [frag, setFrag] = useState<{ from: number; to: number } | null>(null);
  const known = useMemo(() => new Set(names.map((n) => refKey(n.name))), [names]);
  const check = useMemo(() => checkFormula(value, (n) => known.has(refKey(n))), [value, known]);

  function caretFragment(text: string, caret: number) {
    const before = text.slice(0, caret);
    const m = /#([\p{L}\p{N}_.' ]{0,30})$/u.exec(before);
    if (!m) return null;
    return { from: caret - m[0].length, to: caret, q: m[1]! };
  }

  function onInput(text: string, caret: number) {
    onChange(text);
    const f = caretFragment(text, caret);
    if (f) {
      setFrag({ from: f.from, to: f.to });
      setQuery(f.q);
      setOpen(true);
    } else if (frag) {
      setFrag(null);
      setOpen(false);
    }
  }

  function insert(text: string, select = 0) {
    const el = ref.current;
    const from = frag?.from ?? el?.selectionStart ?? value.length;
    const to = frag?.to ?? el?.selectionEnd ?? value.length;
    const next = value.slice(0, from) + text + value.slice(to);
    onChange(next);
    setFrag(null);
    setOpen(false);
    setQuery("");
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const pos = from + text.length - select;
      el.setSelectionRange(pos, pos);
    });
  }

  const shown = names.filter((n) => !query || n.name.toLocaleLowerCase("de").includes(query.trim().toLocaleLowerCase("de"))).slice(0, 60);
  const groups = [...new Set(shown.map((n) => n.group))];

  return (
    <div className="relative space-y-1">
      {label && <label className="label" htmlFor={`${uid}-f`}>{label}</label>}
      <div className="flex gap-1">
        <button
          type="button"
          className="btn-ghost shrink-0 px-3 font-mono"
          title={t("Pick a value by name")}
          aria-label={t("Pick a value by name")}
          onClick={() => { setFrag(null); setQuery(""); setOpen((o) => !o); }}
        >
          #
        </button>
        <input
          ref={ref}
          id={`${uid}-f`}
          className={`input font-mono text-[0.95rem] ${check.ok ? "" : "border-bad"}`}
          value={value}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          data-testid={testId}
          onChange={(e) => onInput(e.target.value, e.target.selectionStart ?? e.target.value.length)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            if (e.key === "Enter" && open && shown[0]) { e.preventDefault(); insert(`[${shown[0].name}]`); }
          }}
        />
      </div>
      {!compact && (
        <div className="flex flex-wrap gap-1">
          {FORMULA_FUNCTIONS.map((f) => (
            <button
              key={f.name}
              type="button"
              className="chip cursor-pointer text-[0.8rem] text-muted hover:border-crimson hover:text-foreground"
              title={t(f.hint)}
              onClick={() => insert(f.insert, f.insert.length - f.insert.indexOf("(") - 1)}
            >
              {f.name}
            </button>
          ))}
        </div>
      )}
      <p className="min-h-5 text-[0.85rem]" aria-live="polite">
        {!value.trim() ? null : !check.ok ? (
          <span className="text-bad">{t("Problem:")} {check.error}</span>
        ) : check.unknown.length ? (
          <span className="text-bad">{t("Unknown name:")} {check.unknown.join(", ")}</span>
        ) : (
          <span className="text-good">
            ✓ {result !== undefined && result !== null ? t("works out to {v} for the sample hero", { v: String(Math.round(result * 100) / 100) }) : t("looks fine")}
          </span>
        )}
      </p>
      {open && (
        <div className="absolute inset-x-0 top-full z-30 max-h-72 overflow-auto border border-border bg-panel-2 p-2 shadow-[0_12px_32px_-12px_var(--glow)]" data-menu-keep>
          <input
            className="input mb-2 py-1.5 text-sm"
            autoFocus={!frag}
            placeholder={t("Search a name")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
              if (e.key === "Enter" && shown[0]) { e.preventDefault(); insert(`[${shown[0].name}]`); }
            }}
          />
          {shown.length === 0 && <p className="text-sm text-muted">{t("Nothing matches.")}</p>}
          {groups.map((g) => (
            <div key={g} className="mb-2">
              <p className="font-sc text-[0.75rem] uppercase tracking-widest text-accent">{t(GROUP_TITLES[g] ?? g)}</p>
              <div className="flex flex-wrap gap-1">
                {shown.filter((n) => n.group === g).map((n) => (
                  <button key={`${n.group}:${n.name}`} type="button" className="chip cursor-pointer text-[0.85rem] hover:border-crimson hover:bg-crimson hover:text-on-accent" onClick={() => insert(`[${n.name}]`)}>
                    {n.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
