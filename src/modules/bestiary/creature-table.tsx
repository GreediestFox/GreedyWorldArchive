import { textCell, tagsCell, tokenCell, nameCell, val } from "@/components/wiki-cells";
import { WikiTable, type WikiRow } from "@/components/wiki-table";
import { VisibilityBadge } from "@/components/visibility-badge";
import { getT } from "@/i18n/server";
import { CreatureToken } from "./stat-block";
import type { Creature } from "./statblock";

export type CreatureListRow = Pick<Creature, "id" | "name" | "role" | "creature_type" | "challenge" | "description" | "token_image_path" | "token_color" | "token_label" | "visible_to_players"> &
  Partial<Pick<Creature, "size" | "armor_class" | "hp_max" | "tags">>;

/** Enemies and NPCs as a table; values a page didn't load are left out. */
export async function CreatureTable({ rows, campaignId, links, seesAll, label, showRole = false }: {
  rows: CreatureListRow[];
  campaignId: string;
  links: Map<string, string>;
  seesAll: boolean;
  label: string;
  showRole?: boolean;
}) {
  const t = await getT();
  const cells = (c: CreatureListRow): WikiRow["cells"] => {
    const href = `/campaigns/${campaignId}/bestiary/${c.id}`;
    return {
      name: nameCell(c.name, href),
      image: tokenCell(href, <CreatureToken sheet={c} imageUrl={c.token_image_path ? links.get(c.token_image_path) : null} size={88} />),
      role: showRole ? val(c.role === "npc" ? t("NPC") : t("Enemy")) : undefined,
      type: val([c.size && t(c.size), c.creature_type].filter(Boolean).join(" ")),
      ac: val(c.armor_class),
      hp: val(c.hp_max),
      cr: val(c.challenge?.split(" ")[0]),
      tags: tagsCell(c.tags),
      desc: textCell(c.description),
      visible: seesAll ? val(c.visible_to_players ? 0 : 1, <VisibilityBadge visible={c.visible_to_players} />) : undefined,
    };
  };
  return (
    <WikiTable
      label={label}
      cols={[
        { key: "name", label: t("Name"), kind: "name" },
        { key: "image", label: t("Picture"), kind: "pic" },
        { key: "role", label: t("Role") },
        { key: "type", label: t("Type"), wrap: true },
        { key: "ac", label: t("AC") },
        { key: "hp", label: t("HP") },
        { key: "cr", label: t("CR") },
        { key: "tags", label: t("Tags"), wrap: true },
        { key: "desc", label: t("Description"), kind: "text" },
        { key: "visible", label: t("Visibility") },
      ]}
      rows={rows.map((c) => ({ id: c.id, cells: cells(c) }))}
    />
  );
}
