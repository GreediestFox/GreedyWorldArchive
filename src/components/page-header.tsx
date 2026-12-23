import Link from "next/link";
import type { ReactNode } from "react";

/** The glowing header at the top of a campaign page: a way back, a small label, the title. */
export function PageHeader({
  back,
  backLabel,
  eyebrow,
  title,
  children,
}: {
  back: string;
  backLabel: string;
  eyebrow?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="page-hero hero-bleed space-y-2 pb-4 sm:space-y-3 sm:pb-6">
      <Link href={back} className="nav-link text-[0.95rem] text-muted hover:text-foreground">
        ← {backLabel}
      </Link>
      {eyebrow && <p className="eyebrow text-sm sm:text-base">{eyebrow}</p>}
      <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{title}</h1>
      {children}
    </section>
  );
}
