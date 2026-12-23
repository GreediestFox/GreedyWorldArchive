import Link from "next/link";
import type { RuleEntry } from "./types";

/**
 * A square card like the recipe book on the wulpische Lande site: icon on a
 * checkered ground, the kind in the corner, the skill's maximum on the left.
 */
export function RuleCard({
  entry,
  iconUrl,
  kindLabel,
  href,
  dim,
}: {
  entry: Pick<RuleEntry, "name" | "short_desc" | "kind" | "max_value" | "hidden">;
  iconUrl: string | null;
  kindLabel: string;
  href?: string;
  dim?: boolean;
}) {
  const body = (
    <>
      <span className="rules-thumb relative block aspect-square">
        {iconUrl ? (
          // Signed URL, changes every hour.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={iconUrl} alt="" loading="lazy" className="absolute inset-0 size-full object-contain p-2.5" />
        ) : (
          <span className="absolute inset-0 grid place-items-center font-head text-5xl text-muted/60" aria-hidden>
            {entry.name.slice(0, 1)}
          </span>
        )}
        {entry.kind === "skill" && entry.max_value !== null && (
          <span className="absolute left-1.5 top-1.5 grid h-7 min-w-7 place-items-center border border-crimson bg-shade/80 px-1 font-sc text-[0.9rem]">
            {entry.max_value}
          </span>
        )}
        {kindLabel && <span className="absolute right-1.5 top-1.5 bg-crimson px-1.5 font-sc text-[0.75rem] tracking-wider text-on-accent">{kindLabel}</span>}
        {entry.hidden && <span className="absolute bottom-1.5 left-1.5 chip bg-shade/80 text-[0.7rem] text-muted">⊘</span>}
      </span>
      <span className="grid gap-0.5 px-3 pb-3 pt-2">
        <b className="font-head text-xl leading-tight [overflow-wrap:anywhere]">{entry.name || "—"}</b>
        {entry.short_desc && <small className="font-sc text-[0.85rem] tracking-wide text-accent [overflow-wrap:anywhere]">{entry.short_desc}</small>}
      </span>
    </>
  );
  const cls = `group relative flex min-w-0 flex-col border border-line/10 bg-panel transition duration-200 ${dim ? "opacity-60" : ""}`;
  return href ? (
    <Link href={href} className={`${cls} hover:-translate-y-[3px] hover:border-crimson hover:shadow-[0_10px_30px_-14px_var(--glow)] focus-visible:border-crimson`} data-testid="rule-card">
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
