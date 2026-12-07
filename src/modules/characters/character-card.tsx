import Link from "next/link";
import { getT } from "@/i18n/server";
import type { Character } from "@/lib/types";
import { ClassLine, LevelLine, Portrait } from "./sheet-blocks";

/**
 * One character in a list: portrait, name, "Level 5 | Dwarf", class line.
 * Also used by the campaign overview's party list.
 */
export async function CharacterCard({ c, href, playedBy, url = null }: {
  c: Character;
  href: string;
  playedBy?: string;
  url?: string | null;
}) {
  const t = await getT();
  return (
    <Link href={href} className="group flex items-center gap-4 border border-border bg-panel p-3 transition hover:border-accent" data-testid="character-card">
      <Portrait c={c} url={url} className="size-16 sm:size-[4.5rem]" />
      <div className="min-w-0 flex-1 leading-snug">
        <div className="truncate font-head text-xl font-bold group-hover:text-accent">{c.name}</div>
        <div className="truncate text-[0.95rem] text-muted"><LevelLine c={c} /></div>
        {(c.class_name || c.subclass) && <div className="truncate text-[0.95rem] text-muted"><ClassLine c={c} /></div>}
        {playedBy && <div className="truncate text-sm text-muted">{t("played by")} {playedBy}</div>}
      </div>
    </Link>
  );
}
