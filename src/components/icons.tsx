import type { ReactNode, SVGProps } from "react";

/**
 * Line icons drawn for this site (no icon font, no game art): thin strokes in
 * the text colour, so they pick up crimson on hover like the rest.
 */
export type IconName =
  | "search"
  | "back"
  | "menu"
  | "close"
  | "characters"
  | "maps"
  | "campaign"
  | "archive"
  | "notebook"
  | "table"
  | "library"
  | "bestiary"
  | "rules"
  | "weapons"
  | "notes"
  | "shield"
  | "crown"
  | "pen"
  | "eraser"
  | "undo"
  | "trash"
  | "palette"
  | "eye"
  | "eyeOff"
  | "lock"
  | "unlock"
  | "install";

const PATHS: Record<IconName, ReactNode> = {
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 5 5" />
    </>
  ),
  back: <path d="M15 4 7 12l8 8" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  // a helmet with a plume
  characters: (
    <>
      <path d="M6 20v-7a6 6 0 0 1 12 0v7" />
      <path d="M6 15h12M12 13v7" />
      <path d="M12 7c0-2.5 1.5-4 4-4" />
    </>
  ),
  // a folded map with a route
  maps: (
    <>
      <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" />
      <path d="M9 4v14M15 6v14" />
    </>
  ),
  // a scroll
  campaign: (
    <>
      <path d="M7 4h11a2 2 0 0 1 0 4h-1v10a2 2 0 0 1-2 2H6a2 2 0 0 1 0-4h1z" />
      <path d="M7 16V4M10 9h4M10 12h4" />
    </>
  ),
  // a closed tome with a clasp
  archive: (
    <>
      <path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z" />
      <path d="M5 18a2 2 0 0 1 2-2h12M9 8h6" />
    </>
  ),
  // a quill
  notebook: (
    <>
      <path d="M20 4C12 4 7 9 5 19" />
      <path d="M20 4c0 6-4 10-11 11M8 12h5" />
    </>
  ),
  // a twenty-sided die
  table: (
    <>
      <path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z" />
      <path d="M12 3 7.5 14h9zM4 7.5l3.5 6.5M20 7.5 16.5 14M7.5 14 12 21l4.5-7" />
    </>
  ),
  library: (
    <>
      <path d="M4 20V5M8 20V5M12 20V8M16 20l-2-15 4-.5L20 20" />
      <path d="M3 20h18" />
    </>
  ),
  // a fanged skull, simplified
  // an open book with a rune
  rules: (
    <>
      <path d="M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13c-3-.5-6 0-8 1.5z" />
      <path d="M12 6v13" />
      <path d="M7 9l1.5 3L7 15M17 9l-1.5 3 1.5 3" />
    </>
  ),
  // two crossed swords
  weapons: (
    <>
      <path d="M5 4l11 11M19 4 8 15M5 4v3l9.5 9.5M19 4v3l-9.5 9.5" />
      <path d="M13 18l5-5M11 18l-5-5M16 16l4 4M8 16l-4 4" />
    </>
  ),
  bestiary: (
    <>
      <path d="M6 16v-5a6 6 0 0 1 12 0v5l-2 1v3h-8v-3z" />
      <circle cx="9.5" cy="11.5" r="1.3" />
      <circle cx="14.5" cy="11.5" r="1.3" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6z" />
      <path d="M12 3v18M5 11h14" />
    </>
  ),
  notes: (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M15 3v4h4M9 11h7M9 15h7" />
    </>
  ),
  crown: <path d="M4 18h16M5 18 4 8l5 4 3-6 3 6 5-4-1 10" />,
  pen: <path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3" />,
  eraser: (
    <>
      <path d="M8 20h12M5 15l9-9 5 5-8 8H8z" />
      <path d="M10 10l5 5" />
    </>
  ),
  undo: <path d="M9 7 4 12l5 5M4 12h11a5 5 0 0 1 0 10h-3" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  // an arrow down into a tray: install the app
  install: (
    <>
      <path d="M12 3v11" />
      <path d="M7.5 9.5 12 14l4.5-4.5" />
      <path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
    </>
  ),
  // a painter's palette
  palette: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.6-2.1-.5-1.3.3-2.4 1.7-2.4H18a3 3 0 0 0 3-3C21 7 17 3 12 3z" />
      <circle cx="7.5" cy="11" r="1.1" />
      <circle cx="10" cy="7" r="1.1" />
      <circle cx="14.5" cy="7" r="1.1" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  lock: <path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 15v2" />,
  unlock: <path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 6.8-1.2M12 15v2" />,
  eyeOff: (
    <>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      <path d="M4 20 20 4" />
    </>
  ),
};

export function Icon({ name, className = "h-6 w-6", ...rest }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}

/** The site's crest for the welcome screen: a shield with a key over two crossed quills, our own drawing. */
export function Crest({ className = "h-40 w-40" }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={className} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <defs>
        <radialGradient id="crest-glow" cx="50%" cy="45%" r="55%">
          <stop offset="0" stopColor="#b3162a" stopOpacity="0.55" />
          <stop offset="1" stopColor="#b3162a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="100" cy="92" r="92" fill="url(#crest-glow)" />
      {/* two crossed quills behind the shield: a feather vane with a shaft */}
      {[-38, 38].map((deg) => (
        <g key={deg} transform={`rotate(${deg} 100 120)`}>
          <path d="M100 18c13 18 15 46 6 82l-6 10-6-10c-9-36-7-64 6-82z" fill="#2a1a1b" stroke="#a89f8f" strokeWidth="2" />
          <path d="M100 24v150" stroke="#a89f8f" strokeWidth="2" />
          <path d="M100 40l-7 6M100 54l-8 7M100 68l-8 7M100 40l7 6M100 54l8 7M100 68l8 7" stroke="#a89f8f" strokeWidth="1.2" />
        </g>
      ))}
      {/* the shield */}
      <path d="M100 40 146 54v42c0 32-20 52-46 64-26-12-46-32-46-64V54z" fill="#120809" stroke="#b3162a" strokeWidth="4" />
      <path d="M100 52 136 63v33c0 25-15 42-36 52-21-10-36-27-36-52V63z" stroke="#e0432f" strokeOpacity="0.5" strokeWidth="1.5" />
      {/* a key: the archive */}
      <g stroke="#e9e2d4" strokeWidth="4">
        <circle cx="100" cy="80" r="11" />
        <path d="M100 91v38M100 112h10M100 122h8" />
      </g>
      <circle cx="100" cy="80" r="3" fill="#e0432f" />
    </svg>
  );
}
