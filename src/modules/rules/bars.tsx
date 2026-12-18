// Bars for the rules database and (later) the sheets: a skill bar that
// fills from its base and its bonuses, and the progression track beside it.
// Server- and client-safe (no hooks); text comes in already translated.
import { refKey } from "@/lib/formula";
import { countingSteps } from "./engine";
import type { RuleMilestone } from "./types";

const pct = (v: number, max: number) => (max > 0 ? Math.max(0, Math.min(100, (v / max) * 100)) : 0);
const fmt = (v: number) => String(Math.round(v * 100) / 100);

/**
 * A skill bar, lying down: the dark part is the base value, the bright part
 * what bonuses add ("Cowboy +5": 5 → 10). Milestones are ticks.
 */
export function SkillBar({
  value,
  base,
  max,
  milestones = [],
  label,
}: {
  value: number;
  base: number;
  max: number;
  milestones?: Pick<RuleMilestone, "id" | "at" | "title">[];
  label?: string;
}) {
  const top = Math.max(max, value, 1);
  const lo = Math.min(base, value);
  return (
    <div className="space-y-1" data-testid="skill-bar">
      {label && (
        <div className="flex items-baseline justify-between gap-2 font-sc text-[0.95rem] tracking-wide">
          <span className="truncate">{label}</span>
          <span className="shrink-0 text-accent">
            {base !== value && <span className="text-muted">{fmt(base)} → </span>}
            {fmt(value)}
            <span className="text-muted"> / {fmt(max)}</span>
          </span>
        </div>
      )}
      <div className="relative h-4 border border-line/25 bg-shade/50" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
        <div className="absolute inset-y-0 left-0 bg-crimson/55" style={{ width: `${pct(lo, top)}%` }} />
        {value > base && (
          <div
            className="absolute inset-y-0 bg-accent shadow-[0_0_14px_var(--glow)]"
            style={{ left: `${pct(base, top)}%`, width: `${pct(value - base, top)}%` }}
          />
        )}
        {milestones.map((m) => (
          <span
            key={m.id}
            title={`${fmt(m.at)} · ${m.title}`}
            className={`absolute -inset-y-1 w-0.5 ${value >= m.at ? "bg-foreground" : "bg-line/50"}`}
            style={{ left: `calc(${pct(m.at, top)}% - 1px)` }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Standing bar + progression track: highest step on top, the bar fills from
 * the bottom, reached steps are crimson and ticked.
 */
export function ProgressionTrack({
  value,
  base,
  max,
  milestones,
  unlockName,
  reachedText,
  nextText,
  self = [],
  checkText = "Check",
  replacedText = "replaced",
}: {
  value: number;
  base: number;
  max: number;
  milestones: RuleMilestone[];
  /** The skill's own names: a step's effect on these is a check bonus. */
  self?: string[];
  /** "Check" (translated), the label for such a bonus. */
  checkText?: string;
  /** "replaced" (translated): a reached step a later step replaces. */
  replacedText?: string;
  /** Name of an unlocked entry, by id. */
  unlockName: (id: string) => string | null;
  reachedText: string;
  nextText: string;
}) {
  const top = Math.max(max, value, ...milestones.map((m) => m.at), 1);
  const steps = [...milestones].sort((a, b) => b.at - a.at);
  const next = [...milestones].sort((a, b) => a.at - b.at).find((m) => value < m.at);
  const selfKeys = new Set(self.filter((n) => n.trim()).map(refKey));
  const current = steps.find((m) => value >= m.at);
  const reachedSteps = milestones.filter((m) => value >= m.at);
  const counting = new Set(countingSteps(reachedSteps).map((m) => m.id));
  // Each step sits at its own height on the scale: a step's row reaches down to
  // the next lower step (or 0), so its line on the bar and its title line up.
  // The height leaves about 4rem for the closest two steps.
  const lowerOf = (i: number) => Math.max(0, steps[i + 1]?.at ?? 0);
  const gaps = steps.map((m, i) => Math.max(0, m.at - lowerOf(i))).filter((g) => g > 0);
  const minGap = gaps.length ? Math.min(...gaps) : top;
  const H = Math.min(64, Math.max(12, steps.length * 4, (4 * top) / minGap));
  const rem = (part: number) => `${(Math.max(0, part) / top) * H}rem`;
  return (
    <div className="flex gap-4" data-testid="progression">
      <div className="relative w-7 shrink-0 border border-line/25 bg-shade/50" style={{ minHeight: `${H}rem` }}>
        <div className="absolute inset-x-0 bottom-0 bg-crimson/55" style={{ height: `${pct(Math.min(base, value), top)}%` }} />
        {value > base && (
          <div className="absolute inset-x-0 bg-accent shadow-[0_0_14px_var(--glow)]" style={{ bottom: `${pct(base, top)}%`, height: `${pct(value - base, top)}%` }} />
        )}
        {milestones.map((m) => (
          <span key={m.id} className={`absolute -inset-x-1.5 h-0.5 ${value >= m.at ? "bg-foreground" : "bg-line/50"}`} style={{ bottom: `${pct(m.at, top)}%` }} />
        ))}
        <span
          className="absolute -right-2.5 size-0 border-y-[7px] border-r-[9px] border-y-transparent border-r-foreground"
          style={{ bottom: `calc(${pct(value, top)}% - 7px)` }}
          aria-hidden
        />
      </div>
      <ol className="relative min-w-0 flex-1 space-y-0 border-l border-line/25 pl-5" style={{ paddingTop: rem(top - (steps[0]?.at ?? top)) }}>
        {steps.map((m, i) => {
          const done = value >= m.at;
          const unlock = m.unlock ? unlockName(m.unlock) : null;
          return (
            <li key={m.id} className="relative" style={{ minHeight: rem(m.at - lowerOf(i)) }} data-at={m.at}>
              <div className="relative -top-3.5 pb-2">
              <span
                className={`absolute -left-[1.95rem] top-1 grid size-5 place-items-center rounded-full border-2 text-[0.7rem] ${
                  done ? "border-crimson bg-crimson text-on-accent" : next?.id === m.id ? "border-accent bg-background" : "border-line/40 bg-background"
                }`}
                aria-hidden
              >
                {done ? "✓" : ""}
              </span>
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span className={`font-sc text-sm ${done ? "text-accent" : "text-muted"}`}>{fmt(m.at)}</span>
                <span className={`font-head text-xl font-bold ${done ? "" : "text-muted"}`}>{m.title || "—"}</span>
                {done ? (
                  <span className="chip border-good/40 text-[0.75rem] text-good">{reachedText}</span>
                ) : next?.id === m.id ? (
                  <span className="chip text-[0.75rem] text-accent">{nextText}</span>
                ) : null}
              </p>
              {m.text && <p className="whitespace-pre-wrap text-[0.95rem] text-muted">{m.text}</p>}
              {(unlock || m.effect) && (
                <p className="mt-1 flex flex-wrap gap-1.5 text-[0.85rem]">
                  {unlock && <span className="chip text-accent">＋ {unlock}</span>}
                  {m.effect && selfKeys.has(refKey(m.effect.target)) ? (
                    <span
                      className={`chip font-mono text-[0.8rem] ${current?.id === m.id ? "border-accent text-accent" : ""}`}
                      data-testid="step-check"
                    >
                      🎲 {checkText} {m.effect.op === "-" ? "−" : m.effect.op === "=" ? "=" : "+"} {m.effect.formula}
                    </span>
                  ) : m.effect ? (
                    done && !counting.has(m.id) ? (
                      <span className="chip font-mono text-[0.8rem] text-muted" data-testid="step-replaced">
                        <s>{m.effect.target} {m.effect.op} {m.effect.formula}</s> · {replacedText}
                      </span>
                    ) : (
                      <span className="chip font-mono text-[0.8rem]">
                        {m.replaces ? "⇄ " : ""}{m.effect.target} {m.effect.op} {m.effect.formula}
                      </span>
                    )
                  ) : null}
                </p>
              )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** A bar that empties: HP and the like. */
export function DrainBar({ value, max, label, temp = 0 }: { value: number; max: number; label?: string; temp?: number }) {
  const p = pct(value, max);
  const tone = p > 50 ? "bg-good" : p > 25 ? "bg-[#d9a441]" : "bg-bad";
  return (
    <div className="space-y-1" data-testid="drain-bar">
      {label && (
        <div className="flex items-baseline justify-between font-sc text-[0.95rem] tracking-wide">
          <span>{label}</span>
          <span>
            {fmt(value)}
            <span className="text-muted"> / {fmt(max)}</span>
            {temp > 0 && <span className="text-accent"> +{fmt(temp)}</span>}
          </span>
        </div>
      )}
      <div className="relative h-5 border border-line/25 bg-shade/50" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
        <div className={`absolute inset-y-0 left-0 transition-[width] duration-500 ${tone}`} style={{ width: `${p}%` }} />
        {temp > 0 && <div className="absolute inset-y-0 bg-accent/60" style={{ left: `${p}%`, width: `${pct(temp, max)}%` }} />}
      </div>
    </div>
  );
}
