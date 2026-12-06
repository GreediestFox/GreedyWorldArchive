import { bestiary } from "./bestiary/module";
import { characters } from "./characters/module";
import { library } from "./library/module";
import { lore } from "./lore/module";
import { table } from "./table/module";
import type { CampaignModule } from "./types";

/**
 * Every module of a campaign, in the order they appear in the campaign
 * header and on its home page. To add a module: make its folder in
 * src/modules/, export a CampaignModule from its module.ts, and list it here.
 * To switch one off, take it out of this list.
 */
export const MODULES: CampaignModule[] = [table, library, lore, characters, bestiary];

export type { CampaignContext, CampaignModule } from "./types";
