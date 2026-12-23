import type { Dictionary } from "./core";
import { site } from "./de/site";
import { archive } from "../modules/archive/de";
import { bestiary } from "../modules/bestiary/de";
import { characters } from "../modules/characters/de";
import { damage } from "../modules/damage/de";
import { library } from "../modules/library/de";
import { lore } from "../modules/lore/de";
import { maps } from "../modules/maps/de";
import { notebook } from "../modules/notebook/de";
import { notes } from "../modules/notes/de";
import { quests } from "../modules/quests/de";
import { rules } from "../modules/rules/de";
import { search } from "../modules/search/de";
import { table } from "../modules/table/de";
import { weapons } from "../modules/weapons/de";

/**
 * Everything in German, keyed by the English text. A new module adds its own
 * src/modules/<id>/de.ts and one line here.
 */
export const de: Dictionary = {
  ...site,
  ...library,
  ...lore,
  ...characters,
  ...bestiary,
  ...table,
  ...notes,
  ...quests,
  ...archive,
  ...notebook,
  ...maps,
  ...search,
  ...rules,
  ...damage,
  ...weapons,
};
