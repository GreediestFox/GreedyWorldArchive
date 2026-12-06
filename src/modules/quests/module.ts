import type { CampaignModule } from "@/modules/types";
import { QuestsPanel } from "./panel";

export const quests: CampaignModule = {
  id: "quests",
  name: "Campaign",
  blurb: "The quest log (GM-managed, linked to NPCs), the party, the NPCs met, and each player's own campaign notes.",
  path: "overview",
  tile: { icon: "campaign" },
  Panel: QuestsPanel,
  migrations: ["0009_quests_and_notebook.sql"],
};
