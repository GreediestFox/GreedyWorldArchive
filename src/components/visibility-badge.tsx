"use client";

import { useT } from "@/i18n/client";

/** "Shared" or "GM only" chip, shown to the GM next to anything players may or may not see. */
export function VisibilityBadge({ visible }: { visible: boolean }) {
  const t = useT();
  return (
    <span className={`chip ${visible ? "border-good/40 text-good" : "text-muted"}`}>
      {visible ? t("Shared") : t("GM only")}
    </span>
  );
}
