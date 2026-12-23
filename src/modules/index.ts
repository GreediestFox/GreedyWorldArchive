import { archive } from "./archive/module";
import { bestiary } from "./bestiary/module";
import { characters } from "./characters/module";
import { damage } from "./damage/module";
import { library } from "./library/module";
import { lore } from "./lore/module";
import { maps } from "./maps/module";
import { notebook } from "./notebook/module";
import { notes } from "./notes/module";
import { quests } from "./quests/module";
import { rules } from "./rules/module";
import { search } from "./search/module";
import { table } from "./table/module";
import { weapons } from "./weapons/module";
import type { Role } from "@/lib/types";
import type { CampaignModule } from "./types";

/**
 * Every module of a campaign, in the order their tiles and links appear on
 * the campaign's home page (and their panels on the GM side). To add a module: make its folder in
 * src/modules/, export a CampaignModule from its module.ts, and list it here.
 * To switch one off, take it out of this list.
 */
export const MODULES: CampaignModule[] = [
  characters,
  rules,
  weapons,
  damage,
  maps,
  quests,
  archive,
  notebook,
  table,
  library,
  bestiary,
  notes,
  lore,
  search,
];

/** The modules someone with this role gets. */
export function modulesFor(role: Role | null): CampaignModule[] {
  return MODULES.filter((m) => !m.roles || (role !== null && m.roles.includes(role)));
}

export type { CampaignContext, CampaignModule } from "./types";
