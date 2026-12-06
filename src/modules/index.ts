import { bestiary } from "./bestiary/module";
import { characters } from "./characters/module";
import { library } from "./library/module";
import { lore } from "./lore/module";
import { notes } from "./notes/module";
import { table } from "./table/module";
import type { Role } from "@/lib/types";
import type { CampaignModule } from "./types";

/**
 * Every module of a campaign, in the order they appear in the campaign
 * header and on its home page. To add a module: make its folder in
 * src/modules/, export a CampaignModule from its module.ts, and list it here.
 * To switch one off, take it out of this list.
 */
export const MODULES: CampaignModule[] = [table, library, lore, characters, bestiary, notes];

/** The modules someone with this role gets. */
export function modulesFor(role: Role | null): CampaignModule[] {
  return MODULES.filter((m) => !m.roles || (role !== null && m.roles.includes(role)));
}

export type { CampaignContext, CampaignModule } from "./types";
