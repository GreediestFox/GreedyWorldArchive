import type { CampaignModule } from "@/modules/types";

export const notes: CampaignModule = {
  id: "notes",
  name: "Session notes",
  blurb: "The GM's own notes per session. Observers can read them; players never see them.",
  path: "notes",
  roles: ["gm", "observer"],
  migrations: ["0008_roles_and_notes.sql"],
};
