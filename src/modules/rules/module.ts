import type { CampaignModule } from "@/modules/types";
import { RulesPanel } from "./panel";

export const rules: CampaignModule = {
  id: "rules",
  name: "Rules",
  blurb: "The GM's rules database: skills, abilities, weapon, damage and armor types and items, with formulas, bonuses and progression.",
  path: "rules",
  tile: { icon: "rules" },
  Panel: RulesPanel,
  migrations: ["0012_rules_database.sql", "0014_rules_groups.sql", "0018_factions.sql"],
};
