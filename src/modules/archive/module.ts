import type { CampaignModule } from "@/modules/types";

export const archive: CampaignModule = {
  id: "archive",
  name: "Archive",
  blurb: "What the party has found: shared lore and images, the creatures they fought and the NPCs they met.",
  path: "archive",
  tile: { icon: "archive" },
  // Reads the library, lore and bestiary tables; adds none of its own.
  migrations: [],
};
