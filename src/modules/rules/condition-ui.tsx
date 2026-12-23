"use client";

import { useT } from "@/i18n/client";
import { conditionAccuracy, CONDITIONS, type Condition } from "./condition";

const tone = (c: Condition) => (c.accuracy < 0 ? "text-bad" : "text-good");

/** "Benutzt · Treffsicherheit +1 · Ladehemmung 10 %" */
export function ConditionLine({ c }: { c: Condition }) {
  const t = useT();
  return (
    <span className="block text-sm" data-testid="gun-condition-line">
      <b className={tone(c)}>{t(c.label)}</b>{" "}
      <span className="text-muted">· {t("Accuracy")} <span data-no-i18n>{conditionAccuracy(c)}</span> · {t("Jam chance")} <span data-no-i18n>{c.jam} %</span></span>
    </span>
  );
}

/** The seven steps with what each does. */
export function ConditionTable() {
  const t = useT();
  return (
    <table className="w-full text-sm" data-testid="condition-table">
      <thead>
        <tr className="text-left text-muted">
          <th className="font-normal">{t("Durability")}</th><th className="font-normal">{t("Condition")}</th>
          <th className="font-normal">{t("Accuracy")}</th><th className="font-normal">{t("Jam chance")}</th>
        </tr>
      </thead>
      <tbody>
        {CONDITIONS.map((c) => (
          <tr key={c.key} className="border-b border-line/10">
            <td className="py-0.5 font-mono" data-no-i18n>{c.top}–{c.from} %</td><td>{t(c.label)}</td>
            <td className={`font-mono ${tone(c)}`} data-no-i18n>{conditionAccuracy(c)}</td><td className="font-mono" data-no-i18n>{c.jam} %</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
