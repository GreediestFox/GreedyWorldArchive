import Link from "next/link";
import type { ReactNode } from "react";
import { TrimmedPicture } from "./trimmed-picture";
import type { WikiCell } from "./wiki-table";

// Cells for WikiTable that several lists share. Plain functions, so server
// pages can build their rows with them.

/** A value; empty text counts as an empty cell. */
export function val(v: string | number | null | undefined, show?: ReactNode): WikiCell {
  return { v: v === undefined || v === "" ? null : v, show };
}

/** The row's title, linked. `after` = small extras behind it. */
export function nameCell(name: string, href: string, after?: ReactNode): WikiCell {
  return {
    v: name,
    show: (
      <>
        <Link href={href} className="text-xl font-bold text-accent hover:underline lg:text-[1em]">{name}</Link>
        {after}
      </>
    ),
  };
}

/** Long text, cut after a few lines. */
export function textCell(text: string | null | undefined): WikiCell {
  return text ? { v: text, show: <span className="line-clamp-4 whitespace-pre-line">{text}</span> } : { v: null };
}

/** Long text that opens in place; `more` is the "Read all" label. */
export function foldText(text: string, more: string): ReactNode {
  if (text.length <= 300) return <span className="block whitespace-pre-wrap">{text}</span>;
  return (
    <details className="group/fold">
      <summary className="cursor-pointer list-none">
        <span className="line-clamp-4 whitespace-pre-wrap group-open/fold:line-clamp-none">{text}</span>
        <span className="text-sm text-accent group-open/fold:hidden">{more}</span>
      </summary>
    </details>
  );
}

export function tagsCell(tags: string[] | null | undefined): WikiCell {
  return val((tags ?? []).join(", "));
}

/** A rule's icon without its empty margins; without one the first letter stands in. */
export function iconCell(name: string, href: string, src: string | null | undefined, wide = false): WikiCell {
  return {
    v: src ? 1 : null,
    show: (
      <Link href={href} tabIndex={-1} aria-hidden className={`block ${wide ? "lg:min-w-44 xl:min-w-72" : "lg:min-w-28"}`}>
        {src ? (
          <TrimmedPicture src={src} className={wide ? "[--pic-h:12rem] lg:[--pic-h:8.5rem]" : "[--pic-h:9rem] lg:[--pic-h:5.5rem]"} />
        ) : (
          <span className="grid h-20 place-items-center font-head text-4xl text-muted/50">{name.slice(0, 1)}</span>
        )}
      </Link>
    ),
  };
}

/** A photo, map or drawing, shown whole. `fallback` when there is no picture ("PDF"). */
export function photoCell(href: string, src: string | null | undefined, fallback?: ReactNode): WikiCell {
  return {
    v: src || fallback ? 1 : null,
    show: (
      <Link href={href} tabIndex={-1} aria-hidden className="block lg:min-w-44 xl:min-w-72">
        {src ? (
          // Signed link: next/image could not cache it.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" loading="lazy" className="mx-auto max-h-60 max-w-full object-contain lg:max-h-40" />
        ) : (
          <span className="grid h-20 place-items-center font-head text-3xl text-muted">{fallback}</span>
        )}
      </Link>
    ),
  };
}

/** A round token or a portrait. */
export function tokenCell(href: string, token: ReactNode): WikiCell {
  return { v: 1, show: <Link href={href} tabIndex={-1} aria-hidden className="flex justify-center py-1 lg:min-w-28">{token}</Link> };
}

/** Lets a wide table use more room than the rest of the site. */
export function Wide({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`relative left-1/2 w-[min(100vw-2rem,100rem)] -translate-x-1/2 sm:w-[min(100vw-3.5rem,100rem)] ${className}`}>{children}</div>;
}
