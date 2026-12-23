// The condition of a gun (Michael, 2026-12-23): its durability in percent
// puts it on one of seven steps, each with a bonus or penalty on
// Treffsicherheit and its own jam chance. A shared edge (90, 70 …) belongs to
// the worse step. A gun's rules entry can say in what condition it can be
// found at best. Pure.

export type ConditionKey = "new" | "proven" | "used" | "worn" | "heavy" | "rusty" | "unusable";
export type Condition = {
  key: ConditionKey;
  label: string;
  /** Highest and lowest durability in percent on this step. */
  top: number;
  from: number;
  /** Added to Treffsicherheit (% points by range, points on the d20). */
  accuracy: number;
  /** Jam chance in percent per attack. */
  jam: number;
};

export const CONDITIONS: Condition[] = [
  { key: "new", label: "Factory new", top: 100, from: 91, accuracy: 5, jam: 1 },
  { key: "proven", label: "Battle-proven", top: 90, from: 71, accuracy: 2, jam: 5 },
  { key: "used", label: "Well used", top: 70, from: 61, accuracy: 1, jam: 10 },
  { key: "worn", label: "Worn down", top: 60, from: 51, accuracy: -2, jam: 15 },
  { key: "heavy", label: "Heavily worn down", top: 50, from: 31, accuracy: -4, jam: 25 },
  { key: "rusty", label: "Rusty", top: 30, from: 11, accuracy: -5, jam: 50 },
  { key: "unusable", label: "Unusable", top: 10, from: 0, accuracy: -5, jam: 90 },
];

export const isConditionKey = (v: unknown): v is ConditionKey => CONDITIONS.some((c) => c.key === v);

/** The step a durability in (whole) percent is on. */
export const conditionOf = (pct: number): Condition => CONDITIONS.find((c) => Math.round(pct) >= c.from) ?? CONDITIONS.at(-1)!;

/** The best condition a gun can be found in (its rules entry), or null when none is picked. */
export const bestCondition = (dcs: unknown): Condition | null => {
  const k = (dcs as { maxCond?: unknown } | null | undefined)?.maxCond;
  return CONDITIONS.find((c) => c.key === k) ?? null;
};

export const conditionAccuracy = (c: Condition) => `${c.accuracy >= 0 ? "+" : "−"}${Math.abs(c.accuracy)}`;
