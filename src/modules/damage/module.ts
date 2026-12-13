import type { CampaignModule } from "@/modules/types";
import { DamagePanel } from "./panel";

export const damage: CampaignModule = {
  id: "damage",
  name: "Damage & armor",
  blurb: "EP01 Damage Calculation System: armour with layers, materials and coverage per hit zone, HP apart from the injury tracks, a step-by-step hit calculator and the formula sheet.",
  path: "damage",
  tile: { icon: "shield" },
  roles: ["gm", "observer"],
  gmTools: [
    { label: "Damage & armor", path: "damage", icon: "shield", primary: true },
    { label: "Register a hit", path: "damage/hit" },
    { label: "Formula sheet", path: "damage/formulas" },
  ],
  Panel: DamagePanel,
  migrations: ["0015_damage_system.sql", "0017_ammunition.sql"],
};
