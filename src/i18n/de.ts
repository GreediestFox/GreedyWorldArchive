import type { Dictionary } from "./core";
import { site } from "./de/site";
import { bestiary } from "../modules/bestiary/de";
import { characters } from "../modules/characters/de";
import { library } from "../modules/library/de";
import { lore } from "../modules/lore/de";
import { notes } from "../modules/notes/de";
import { table } from "../modules/table/de";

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
};
