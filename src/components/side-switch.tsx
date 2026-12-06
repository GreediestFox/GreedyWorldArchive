"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/i18n/client";

/**
 * GMs switch between the GM side (/gm) and the player side (/campaigns).
 * Inside a campaign it keeps you in the same campaign.
 */
export function SideSwitch() {
  const t = useT();
  const path = usePathname();
  const onGmSide = path === "/gm" || path.startsWith("/gm/");
  const campaign = path.match(/^\/(?:gm|campaigns)\/([0-9a-f-]{36})(?:\/|$)/)?.[1];

  if (onGmSide) {
    return (
      <Link href={campaign ? `/campaigns/${campaign}` : "/campaigns"} className="btn-ghost px-3 py-1 text-sm">
        {t("Player side")}
      </Link>
    );
  }
  return (
    <Link href={campaign ? `/gm/${campaign}` : "/gm"} className="btn-ghost border-accent px-3 py-1 text-sm text-accent">
      {t("GM side")}
    </Link>
  );
}
