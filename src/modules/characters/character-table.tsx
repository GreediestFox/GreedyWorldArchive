import { nameCell, tokenCell, val } from "@/components/wiki-cells";
import { WikiTable } from "@/components/wiki-table";
import { getT } from "@/i18n/server";
import type { Character } from "@/lib/types";
import { ClassLine, Portrait } from "./sheet-blocks";

/** Characters as a table: portrait, level, ancestry, class and who plays them. */
export async function CharacterTable({ characters, campaignId, urls, playedBy, label }: {
  characters: Character[];
  campaignId: string;
  urls: Map<string, string>;
  playedBy?: (c: Character) => string;
  label: string;
}) {
  const t = await getT();
  return (
    <WikiTable
      label={label}
      cols={[
        { key: "name", label: t("Name"), kind: "name" },
        { key: "image", label: t("Picture"), kind: "pic" },
        { key: "level", label: t("Level") },
        { key: "ancestry", label: t("Ancestry"), wrap: true },
        { key: "class", label: t("Class"), wrap: true },
        { key: "background", label: t("Background"), wrap: true },
        { key: "player", label: t("Player"), wrap: true },
      ]}
      rows={characters.map((c) => {
        const href = `/campaigns/${campaignId}/characters/${c.id}`;
        return {
          id: c.id,
          cells: {
            name: nameCell(c.name, href),
            image: tokenCell(href, <Portrait c={c} url={c.token_image_path ? urls.get(c.token_image_path) ?? null : null} className="size-24" />),
            level: val(c.level),
            ancestry: val(c.ancestry),
            class: val([c.class_name && t(c.class_name), c.subclass].filter(Boolean).join(" "), <span><ClassLine c={c} /></span>),
            background: val(c.background),
            player: val(playedBy?.(c)),
          },
        };
      })}
    />
  );
}
