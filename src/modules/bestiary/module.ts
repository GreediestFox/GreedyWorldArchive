import type { CampaignModule } from "@/modules/types";

export const bestiary: CampaignModule = {
  id: "bestiary",
  name: "Bestiary",
  blurb: "Enemies and NPCs with stat blocks, imported from PDF or text.",
  path: "bestiary",
  migrations: ["0007_bestiary.sql"],
};
