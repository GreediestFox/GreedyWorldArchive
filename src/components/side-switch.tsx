"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { lockGm } from "@/app/gm/lock-actions";
import { useT } from "@/i18n/client";
import { Icon } from "./icons";

/**
 * GMs switch between the GM side (/gm) and the player side (/campaigns).
 * Inside a campaign it keeps you in the same campaign. With a GM password set,
 * the GM side shows a lock while it is locked on this login, and a lock button
 * while it is open.
 */
export function SideSwitch({ locked = false, canLock = false }: { locked?: boolean; canLock?: boolean }) {
  const t = useT();
  const path = usePathname();
  const onGmSide = path === "/gm" || path.startsWith("/gm/");
  const campaign = path.match(/^\/(?:gm|campaigns)\/([0-9a-f-]{36})(?:\/|$)/)?.[1];

  const lockButton = canLock && (
    <form action={lockGm}>
      <input type="hidden" name="next" value={path} />
      <button className="btn-ghost flex items-center gap-1.5 px-3 py-1 text-sm" title={t("Lock the GM side on this device")} aria-label={t("Lock the GM side on this device")}>
        <Icon name="lock" className="h-4 w-4" />
        {t("Lock")}
      </button>
    </form>
  );

  if (onGmSide) {
    return (
      <div className="flex items-center gap-2">
        <Link href={campaign ? `/campaigns/${campaign}` : "/campaigns"} className="btn-ghost px-3 py-1 text-sm">
          {t("Player side")}
        </Link>
        {lockButton}
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <Link
        href={campaign ? `/gm/${campaign}` : "/gm"}
        className="btn-ghost flex items-center gap-1.5 border-accent px-3 py-1 text-sm text-accent"
        title={locked ? t("Locked: needs the GM password") : undefined}
      >
        {locked && <Icon name="lock" className="h-4 w-4" />}
        {t("GM side")}
      </Link>
      {lockButton}
    </div>
  );
}
