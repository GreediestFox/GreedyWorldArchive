import type { CampaignModule } from "@/modules/types";
import { SheetTemplatesPanel } from "./templates-panel";

export const characters: CampaignModule = {
  id: "characters",
  name: "Characters",
  blurb: "Character sheets made from the GM's sheet templates: players edit their own, the GM sees all and designs the templates.",
  path: "characters",
  tile: { icon: "characters" },
  Panel: SheetTemplatesPanel,
  migrations: ["0001_init.sql", "0005_character_sheets.sql", "0011_sheet_templates.sql", "0013_character_rules.sql"],
};
