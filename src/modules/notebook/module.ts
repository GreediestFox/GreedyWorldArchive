import type { CampaignModule } from "@/modules/types";

export const notebook: CampaignModule = {
  id: "notebook",
  name: "Notebook",
  blurb: "Each player's private pages: draw and write. Only the owner can open them (enforced in the database).",
  path: "notebook",
  tile: { icon: "notebook" },
  migrations: ["0009_quests_and_notebook.sql"],
};
