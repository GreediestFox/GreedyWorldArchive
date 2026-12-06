import type { CampaignModule } from "@/modules/types";
import { LorePanel } from "./panel";

export const lore: CampaignModule = {
  id: "lore",
  name: "Lore",
  blurb: "Lore entries written in the site. The GM writes them on the GM side; players read them in the archive.",
  Panel: LorePanel,
  migrations: ["0001_init.sql"],
};
