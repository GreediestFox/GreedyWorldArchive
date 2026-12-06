"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import { Icon } from "./icons";

const CAMPAIGN = /^\/campaigns\/([0-9a-f-]{36})(\/.*)?$/;

/**
 * Inside a campaign: Back and Search, small, in the header's top right corner.
 * Back goes to the previous page, or the campaign's home when there is none.
 */
export function CampaignNav() {
  const t = useT();
  const router = useRouter();
  const path = usePathname();
  const match = path.match(CAMPAIGN);
  if (!match) return null;
  const [, id, rest] = match;
  const home = `/campaigns/${id}`;
  const onHome = !rest || rest === "/";

  function back() {
    if (window.history.length > 1) router.back();
    else router.push(onHome ? "/campaigns" : home);
  }

  const cls = "grid h-9 w-9 place-items-center border border-white/20 text-foreground transition hover:border-crimson hover:text-accent";
  return (
    <div className="flex items-center gap-2">
      <button type="button" className={cls} onClick={back} aria-label={t("Back")} title={t("Back")}>
        <Icon name="back" className="h-5 w-5" />
      </button>
      <Link href={`${home}/search`} className={cls} aria-label={t("Search")} title={t("Search")}>
        <Icon name="search" className="h-5 w-5" />
      </Link>
    </div>
  );
}
