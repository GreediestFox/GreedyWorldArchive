import type { CampaignModule } from "@/modules/types";
import { LorePanel } from "./panel";

export const lore: CampaignModule = {
  id: "lore",
  name: "Lore",
  blurb: "Lore entries written in the site, plus uploaded lore documents from the library.",
  Panel: LorePanel,
  migrations: ["0001_init.sql"],
};
