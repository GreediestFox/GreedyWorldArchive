import type { CampaignModule } from "@/modules/types";
import { CharactersPanel } from "./panel";

export const characters: CampaignModule = {
  id: "characters",
  name: "Characters",
  blurb: "Full 5e-style character sheets: players edit their own, the GM sees all.",
  Panel: CharactersPanel,
  migrations: ["0001_init.sql", "0005_character_sheets.sql"],
};
