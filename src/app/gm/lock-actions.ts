"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";

// The GM lock (migration 0010). The database checks the GM password and keeps
// the unlock per login; these only pass the form on and report back.

/** Only go back to a page on this site's GM side. */
function backTo(formData: FormData) {
  const next = String(formData.get("next") ?? "");
  return /^\/gm(\/[0-9a-f-]{36})?$/.test(next) ? next : "/gm";
}

async function waitMessage(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"]) {
  const t = await getT();
  const { data } = await supabase.rpc("gm_lock_state");
  const until = (data as { wait_until?: string | null } | null)?.wait_until;
  const mins = until ? Math.max(1, Math.ceil((new Date(until).getTime() - Date.now()) / 60000)) : 5;
  return mins === 1
    ? t("Too many wrong tries. Try again in 1 minute.")
    : t("Too many wrong tries. Try again in {n} minutes.", { n: mins });
}

export async function unlockGm(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = await getT();
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("unlock_gm", { password: String(formData.get("password") ?? "") });
  if (error) return { error: error.message };
  if (data === "wrong") return { error: t("That is not your GM password.") };
  if (data === "wait") return { error: await waitMessage(supabase) };
  revalidatePath("/", "layout");
  redirect(backTo(formData));
}

export async function setGmPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = await getT();
  const { supabase } = await requireUser();
  const password = String(formData.get("password") ?? "");
  if (password !== String(formData.get("confirm") ?? "")) return { error: t("The two passwords are not the same.") };
  const old = formData.get("old");
  const { data, error } = await supabase.rpc("set_gm_password", {
    new_password: password,
    old_password: old === null ? null : String(old),
  });
  if (error) return { error: error.message };
  if (data === "short") return { error: t("The GM password needs at least 4 characters.") };
  if (data === "wrong") return { error: t("Your current GM password is not right.") };
  if (data === "wait") return { error: await waitMessage(supabase) };
  revalidatePath("/", "layout");
  if (old === null) redirect(backTo(formData));
  return { ok: true };
}

export async function lockGm(formData?: FormData) {
  const { supabase } = await requireUser();
  await supabase.rpc("lock_gm");
  revalidatePath("/", "layout");
  // Locked GM pages would only show the password box, so go to the player side.
  const next = String(formData?.get("next") ?? "");
  const id = next.match(/^\/(?:gm|campaigns)\/([0-9a-f-]{36})/)?.[1];
  redirect(id ? `/campaigns/${id}` : "/campaigns");
}
