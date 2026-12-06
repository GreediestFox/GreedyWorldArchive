import type { CampaignModule } from "@/modules/types";

export const table: CampaignModule = {
  id: "table",
  name: "The table",
  blurb: "The live session: shared map, tokens, grid, pings, chat and dice.",
  path: "session",
  linkLabel: (isGm) => (isGm ? "Open the table" : "Join the table"),
  primary: true,
  tile: { icon: "table", label: "The table", highlight: true },
  migrations: ["0006_live_session.sql"],
};
