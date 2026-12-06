"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { useT } from "@/i18n/client";

/** The Maps tile: asks whether to open the regional maps or the current battlemap. */
export function MapsTile({ campaignId, className }: { campaignId: string; className: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Icon name="maps" className="h-10 w-10 text-accent sm:h-12 sm:w-12" />
        <span className="font-sc text-lg tracking-[0.12em]">{t("Maps")}</span>
      </button>
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          // A tap on the dark backdrop closes it.
          if (e.target === e.currentTarget) setOpen(false);
        }}
        className="m-auto w-[min(92vw,26rem)] border border-crimson bg-panel p-0 text-foreground shadow-[0_0_60px_-10px_var(--glow)] backdrop:bg-black/70"
        aria-labelledby="maps-dialog-title"
      >
        <div className="space-y-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 id="maps-dialog-title" className="text-2xl font-bold">{t("Which map?")}</h2>
            <button type="button" className="text-muted hover:text-accent" onClick={() => setOpen(false)} aria-label={t("Close")}>
              <Icon name="close" className="h-6 w-6" />
            </button>
          </div>
          <Link href={`/campaigns/${campaignId}/maps`} className="card card-hover flex items-center gap-4" onClick={() => setOpen(false)}>
            <Icon name="maps" className="h-9 w-9 shrink-0 text-accent" />
            <span>
              <span className="block font-head text-xl font-bold">{t("Regional map")}</span>
              <span className="block text-sm text-muted">{t("The lands you have charted so far.")}</span>
            </span>
          </Link>
          <Link href={`/campaigns/${campaignId}/session`} className="card card-hover flex items-center gap-4" onClick={() => setOpen(false)}>
            <Icon name="table" className="h-9 w-9 shrink-0 text-accent" />
            <span>
              <span className="block font-head text-xl font-bold">{t("Current battlemap")}</span>
              <span className="block text-sm text-muted">{t("Whatever the GM has on the table right now.")}</span>
            </span>
          </Link>
        </div>
      </dialog>
    </>
  );
}
