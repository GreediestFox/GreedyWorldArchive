"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useT } from "@/i18n/client";
import { VIEW_COOKIE, type RuleView } from "./views";

const VIEWS: { view: RuleView; label: string; icon: React.ReactNode }[] = [
  { view: "cards", label: "Cards", icon: <svg viewBox="0 0 16 16" className="size-4" aria-hidden><path fill="currentColor" d="M1 1h6v8H1zM9 1h6v8H9zM1 11h6v4H1zM9 11h6v4H9z" /></svg> },
  { view: "pics", label: "Pictures only", icon: <svg viewBox="0 0 16 16" className="size-4" aria-hidden><path fill="currentColor" d="M1 1h4v4H1zM6 1h4v4H6zM11 1h4v4h-4zM1 6h4v4H1zM6 6h4v4H6zM11 6h4v4h-4zM1 11h4v4H1zM6 11h4v4H6zM11 11h4v4h-4z" /></svg> },
  { view: "small", label: "Small pictures", icon: <svg viewBox="0 0 16 16" className="size-4" aria-hidden><path fill="currentColor" d="M1 2h3v3H1zM5 3h3v1H5zM9 2h3v3H9zM13 3h2v1h-2zM1 7h3v3H1zM5 8h3v1H5zM9 7h3v3H9zM13 8h2v1h-2zM1 12h3v3H1zM5 13h3v1H5zM9 12h3v3H9zM13 13h2v1h-2z" /></svg> },
  { view: "text", label: "Bigger text", icon: <svg viewBox="0 0 16 16" className="size-4" aria-hidden><path fill="currentColor" d="M1 2h14v2H1zM1 6h10v1.5H1zM1 10h14v2H1zM1 14h10v1.5H1z" /></svg> },
  { view: "list", label: "Name list", icon: <svg viewBox="0 0 16 16" className="size-4" aria-hidden><path fill="currentColor" d="M1 2h2v2H1zM5 2.5h10v1H5zM1 7h2v2H1zM5 7.5h10v1H5zM1 12h2v2H1zM5 12.5h10v1H5z" /></svg> },
];

function saveView(v: RuleView) {
  document.cookie = `${VIEW_COOKIE}=${v}; path=/; max-age=31536000; samesite=lax`;
}

/** The view buttons above the rules: kept per browser in a cookie. */
export function ViewSwitch({ view }: { view: RuleView }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  function pick(v: RuleView) {
    saveView(v);
    start(() => router.refresh());
  }
  return (
    <div className={`flex border border-line/20 ${pending ? "opacity-60" : ""}`} role="group" aria-label={t("View")} data-testid="view-switch">
      {VIEWS.map((v) => (
        <button
          key={v.view}
          type="button"
          onClick={() => pick(v.view)}
          title={t(v.label)}
          aria-label={t(v.label)}
          aria-pressed={view === v.view}
          className={`grid size-8 place-items-center border-l border-line/20 first:border-l-0 ${view === v.view ? "bg-crimson text-on-accent" : "text-muted hover:text-accent"}`}
          data-testid={`view-${v.view}`}
        >
          {v.icon}
        </button>
      ))}
    </div>
  );
}
