"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { REMEMBER_COOKIE, rememberCookieOptions } from "@/lib/supabase/remember";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string };

function safeNext(next: FormDataEntryValue | null): string {
  const value = typeof next === "string" ? next : "";
  // Only allow same-site relative paths.
  return value.startsWith("/") && !value.startsWith("//") ? value : "/campaigns";
}

/** Saves the Remember me tick, which decides how long the login cookie lives. */
async function saveRemember(formData: FormData): Promise<boolean> {
  const remember = formData.get("remember") === "on";
  (await cookies()).set(REMEMBER_COOKIE, remember ? "1" : "0", rememberCookieOptions(remember));
  return remember;
}

export async function logIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const remember = await saveRemember(formData);
  const supabase = await createClient({ remember });
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  });
  if (error) return { error: error.message };
  redirect(safeNext(formData.get("next")));
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  // Also kept for the confirmation link, which logs in on this device.
  const remember = await saveRemember(formData);
  const supabase = await createClient({ remember });
  const origin = (await headers()).get("origin") ?? "";
  const next = safeNext(formData.get("next"));

  const { data, error } = await supabase.auth.signUp({
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
    options: {
      data: { display_name: String(formData.get("display_name") ?? "").trim() },
      emailRedirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) return { error: error.message };

  // If email confirmation is turned off in Supabase, we are signed in already.
  if (data.session) redirect(next);
  const t = await getT();
  return { message: t("Check your email for a confirmation link, then come back and log in.") };
}
