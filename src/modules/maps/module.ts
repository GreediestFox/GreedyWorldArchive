import type { CampaignModule } from "@/modules/types";

export const maps: CampaignModule = {
  id: "maps",
  name: "Maps",
  blurb: "Asks for the regional maps (shared in the library) or the current battlemap (the live table).",
  path: "maps",
  tile: { icon: "maps" },
  migrations: [],
};
