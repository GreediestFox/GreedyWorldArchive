import type { ReactNode } from "react";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { getGmLock } from "@/lib/gm-lock";
import { LockBar, SetPasswordForm, UnlockForm } from "./lock-forms";

/**
 * Stands in front of every GM page: asks for a GM password to be set, then for
 * that password on each login. The database enforces the same lock, so this is
 * only the door, not the wall.
 */
export async function GmGate({ next, children }: { next: string; children: ReactNode }) {
  const t = await getT();
  const { supabase } = await requireUser(next);
  const lock = await getGmLock(supabase);
  if (lock.missing) {
    return (
      <>
        <p className="border border-line/15 bg-panel-2 px-4 py-3 text-sm text-muted">
          {t("The GM password lock needs the database update 0010. Until it has been run, the GM side stays open.")}
        </p>
        {children}
      </>
    );
  }
  if (!lock.hasPassword) return <SetPasswordForm next={next} />;
  if (!lock.unlocked) return <UnlockForm next={next} />;
  return (
    <>
      <LockBar expiresAt={lock.expiresAt} />
      {children}
    </>
  );
}
