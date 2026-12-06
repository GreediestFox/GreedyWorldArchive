import type { CampaignModule } from "@/modules/types";

export const search: CampaignModule = {
  id: "search",
  name: "Search",
  blurb: "Searches characters, quests, lore, files, the bestiary and your own notebook. Opened from the header.",
  path: "search",
  hidden: true,
  migrations: [],
};
