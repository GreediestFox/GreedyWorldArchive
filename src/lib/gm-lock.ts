import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";

/**
 * The GM lock (migration 0010). Each login starts locked once the account has
 * a GM password; the database then treats the account like a player
 * everywhere until the GM password is typed on that login.
 */
export type GmLock = {
  /** The account has a GM password. */
  hasPassword: boolean;
  /** This login may use GM powers right now. */
  unlocked: boolean;
  /** When this login locks itself again (ISO time), if unlocked by password. */
  expiresAt: string | null;
  /** Too many wrong tries: unlocking is paused until then (ISO time). */
  waitUntil: string | null;
  /** Migration 0010 has not been run: no lock exists yet. */
  missing: boolean;
};

/** Asked once per page load (header, gate and page share the answer). */
export const getGmLock = cache(async (supabase: SupabaseClient): Promise<GmLock> => {
  const { data, error } = await supabase.rpc("gm_lock_state");
  if (error || !data) {
    return { hasPassword: false, unlocked: true, expiresAt: null, waitUntil: null, missing: true };
  }
  const d = data as { has_password: boolean; unlocked: boolean; expires_at: string | null; wait_until: string | null };
  return {
    hasPassword: !!d.has_password,
    unlocked: !!d.unlocked,
    expiresAt: d.expires_at,
    waitUntil: d.wait_until,
    missing: false,
  };
});
