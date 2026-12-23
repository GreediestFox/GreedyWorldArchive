import type { CampaignModule } from "@/modules/types";

export const weapons: CampaignModule = {
  id: "weapons",
  name: "Weapons",
  blurb: "Every weapon of the campaign in one overview, a table per weapon class, like a game wiki.",
  path: "weapons",
  tile: { icon: "weapons" },
  // Reads the rules database; adds no tables of its own.
  migrations: [],
};
