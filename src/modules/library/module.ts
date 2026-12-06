import type { CampaignModule } from "@/modules/types";
import { LibraryPanel } from "./panel";

export const library: CampaignModule = {
  id: "library",
  name: "Library",
  blurb: "Uploads: maps, battlemaps, lore documents and handouts, with tags, search and GM-only visibility.",
  path: "library",
  Panel: LibraryPanel,
  migrations: ["0001_init.sql", "0002_file_library.sql"],
};
