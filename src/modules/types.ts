import type { ReactNode } from "react";
import type { IconName } from "@/components/icons";
import type { loadCampaign } from "@/lib/campaign";
import type { Role } from "@/lib/types";

/** Everything a module gets about the campaign it is shown in. */
export type CampaignContext = Awaited<ReturnType<typeof loadCampaign>>;

/**
 * One feature of a campaign: the library, lore, characters, the table…
 *
 * A module keeps all of its code in `src/modules/<id>/`. Its pages are
 * wired up by one-line files under `src/app/campaigns/[id]/<path>/`, and its
 * database changes are the migrations listed in `migrations`.
 */
export type CampaignModule = {
  /** Folder name under src/modules/. */
  id: string;
  name: string;
  /** One line on what the module is for. */
  blurb: string;
  /**
   * URL segment under /campaigns/[id]/ for the module's own page, if it has
   * one. Shown as a button in the campaign header.
   */
  path?: string;
  /** Button text in the campaign header; defaults to `name`. */
  linkLabel?: (isGm: boolean) => string;
  /** Show the header button as the main (filled) button. */
  primary?: boolean;
  /**
   * A big tile on the campaign's home page (the phone-style grid). Modules
   * with a path but no tile get a small link under the grid instead.
   */
  tile?: { icon: IconName; label?: string; highlight?: boolean };
  /** Has a page but no tile or link on the home page (search lives in the header). */
  hidden?: boolean;
  /**
   * Quick buttons in the "At the table" row at the top of the GM side, for
   * the module's pages a GM reaches for mid-session. `path` is under
   * /campaigns/[id]/ ("" for the module's own page).
   */
  gmTools?: { label: string; path: string; icon?: IconName; primary?: boolean }[];
  /** A section on the GM side's campaign page. Fetches its own data. */
  Panel?: (props: { ctx: CampaignContext; number: string }) => Promise<ReactNode> | ReactNode;
  /** Only these roles get the module's button and panel. Default: everyone. */
  roles?: Role[];
  /** Files in supabase/migrations/ that this module needs, in order. */
  migrations: string[];
};
