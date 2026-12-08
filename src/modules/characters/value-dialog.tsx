"use client";

// The "default value" of one of the GM's own values, like CSO's dialog: a
// start number the player can change, a formula worked out from other
// values (pick names with #), or short text. Formulas can be saved under a
// name and reused for other values.

import { useEffect, useId, useState } from "react";
import { useT } from "@/i18n/client";
import { FormulaInput, type NameOption } from "@/modules/rules/formula-input";
import { newBlockId, type SavedFormula, type SheetField } from "./templates";

/** A formula with its [Names] drawn as chips, for reading at a glance. */
export function FormulaChips({ formula, className = "" }: { formula: string; className?: string }) {
  const parts = formula.split(/(\[[^\]]*\])/g).filter(Boolean);
  return (
    <span className={`font-mono text-[0.85rem] leading-relaxed ${className}`}>
      ={" "}
      {parts.map((p, i) =>
        p.startsWith("[") ? (
          <span key={i} className="mx-0.5 inline-block border border-line/30 bg-shade/40 px-1.5 font-sc text-[0.8rem] tracking-wide text-foreground">{p.slice(1, -1)}</span>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </span>
  );
}

type Kind = "number" | "formula" | "text";

export function ValueDialog({
  field,
  names,
  formulas,
  sample,
  onApply,
  onFormulas,
  onClose,
}: {
  field: SheetField;
  names: NameOption[];
  formulas: SavedFormula[];
  /** What a formula works out to for the sample hero (null when it can't). */
  sample: (formula: string) => number | null;
  onApply: (patch: Partial<SheetField>) => void;
  onFormulas: (next: SavedFormula[]) => void;
  onClose: () => void;
}) {
  const t = useT();
  const uid = useId();
  const [kind, setKind] = useState<Kind>(field.type === "text" ? "text" : field.formula !== undefined ? "formula" : "number");
  const [base, setBase] = useState(field.base !== undefined ? String(field.base) : "");
  const [formula, setFormula] = useState(field.formula ?? "");
  const [savedId, setSavedId] = useState("");
  const [saveName, setSaveName] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function pickSaved(id: string) {
    setSavedId(id);
    const f = formulas.find((x) => x.id === id);
    setSaveName(f?.name ?? "");
    if (f) setFormula(f.formula);
  }
  function saveFormula() {
    const name = saveName.trim();
    if (!name || !formula.trim()) return;
    const same = formulas.find((x) => x.id === savedId) ?? formulas.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (same) {
      onFormulas(formulas.map((x) => (x.id === same.id ? { ...x, name, formula: formula.trim() } : x)));
      setSavedId(same.id);
    } else {
      const id = newBlockId();
      onFormulas([...formulas, { id, name, formula: formula.trim() }]);
      setSavedId(id);
    }
  }
  function deleteFormula() {
    onFormulas(formulas.filter((x) => x.id !== savedId));
    setSavedId("");
    setSaveName("");
  }
  function apply() {
    if (kind === "text") onApply({ type: "text", formula: undefined, base: undefined });
    else if (kind === "formula") onApply({ type: "number", formula: formula.trim(), base: undefined });
    else {
      const n = Number(base.replace(",", "."));
      onApply({ type: "number", formula: undefined, base: base.trim() !== "" && Number.isFinite(n) ? n : undefined });
    }
    onClose();
  }

  const result = kind === "formula" && formula.trim() ? sample(formula) : null;
  const KINDS: { k: Kind; title: string; hint: string }[] = [
    { k: "number", title: "Start value", hint: "A number the player fills in; new characters start with it." },
    { k: "formula", title: "Formula", hint: "Worked out from other values; the player can't change it." },
    { k: "text", title: "Short text", hint: "A word or two, no number." },
  ];

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-shade/70 p-3 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby={`${uid}-t`} className="max-h-[92vh] w-full max-w-2xl space-y-4 overflow-auto border border-border bg-panel p-4 shadow-[0_20px_60px_-20px_var(--glow)]" data-testid="value-dialog">
        <div className="flex items-start justify-between gap-3">
          <h2 id={`${uid}-t`} className="text-2xl font-bold">
            {t("Default value")}: <span className="text-accent">{field.label || t("(no name yet)")}</span>
          </h2>
          <button type="button" className="btn-ghost px-2 py-0.5" onClick={onClose} aria-label={t("Close")}>×</button>
        </div>

        <div className="grid gap-1.5 sm:grid-cols-3" role="radiogroup">
          {KINDS.map(({ k, title, hint }) => (
            <label key={k} className={`cursor-pointer border p-2 ${kind === k ? "border-crimson bg-crimson/10" : "border-border hover:border-crimson"}`}>
              <span className="flex items-center gap-2 font-head">
                <input type="radio" name={`${uid}-k`} checked={kind === k} onChange={() => setKind(k)} className="size-4 accent-[var(--crimson)]" />
                {t(title)}
              </span>
              <span className="block text-[0.8rem] text-muted">{t(hint)}</span>
            </label>
          ))}
        </div>

        {kind === "number" && (
          <div className="max-w-48">
            <label className="label" htmlFor={`${uid}-base`}>{t("Start value")}</label>
            <input id={`${uid}-base`} className="input" inputMode="decimal" placeholder="0" value={base} onChange={(e) => setBase(e.target.value)} data-testid="value-base" />
          </div>
        )}

        {kind === "formula" && (
          <div className="space-y-3">
            <div className="min-h-10 border border-border bg-shade/30 p-2" data-testid="formula-chips">
              {formula.trim() ? <FormulaChips formula={formula} /> : <span className="text-sm text-muted">{t("Type the formula below. Press # to pick a value by name.")}</span>}
            </div>
            <FormulaInput value={formula} onChange={(v) => { setFormula(v); }} names={names} placeholder={t("ROUNDDOWN(([Agility] + [Strength Mod] - 10) / 2)")} result={result} testId="value-formula" />
            <div className="space-y-0.5 text-[0.8rem] text-muted">
              <p>{t("Operators: + − * / ^ and ( ). Conditions in If: = != < > <= >=, also and / or.")}</p>
              <p>{t("Round (2 = two decimals), Round up, Round down, If(condition, then, else), Switch(value, case, result, …, else), Max, Min.")}</p>
            </div>

            <div className="space-y-2 border border-line/10 bg-shade/20 p-2" data-testid="saved-formulas">
              <p className="label">{t("Saved formulas")}</p>
              <div className="flex flex-wrap gap-2">
                <select className="input w-auto min-w-40 flex-1 py-1" aria-label={t("Saved formulas")} value={savedId} onChange={(e) => pickSaved(e.target.value)}>
                  <option value="">{t("New formula")}</option>
                  {formulas.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
                <input className="input min-w-40 flex-1 py-1" placeholder={t("Name, e.g. Half the sum")} aria-label={t("Formula name")} value={saveName} maxLength={60} onChange={(e) => setSaveName(e.target.value)} />
                <button type="button" className="btn-ghost px-3 py-1" onClick={saveFormula} disabled={!saveName.trim() || !formula.trim()}>
                  {savedId ? t("Update formula") : t("Save formula")}
                </button>
                {savedId && <button type="button" className="btn-ghost btn-danger px-3 py-1" onClick={deleteFormula}>{t("Delete")}</button>}
              </div>
              <p className="text-[0.8rem] text-muted">{t("Pick a saved formula to use it here. Saved formulas belong to this sheet and are kept when you save the sheet.")}</p>
            </div>
            <p className="text-[0.85rem] text-bad">{t("Careful: if you rename or remove a value that a formula picks with #, that formula stops working.")}</p>
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-t border-line/10 pt-3">
          <button type="button" className="btn" onClick={apply} data-testid="value-apply">{t("Apply")}</button>
          <button type="button" className="btn-ghost" onClick={onClose}>{t("Cancel")}</button>
        </div>
      </div>
    </div>
  );
}
