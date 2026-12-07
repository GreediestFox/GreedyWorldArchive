import { cookies } from "next/headers";
import { Suspense } from "react";
import { REMEMBER_COOKIE } from "@/lib/supabase/remember";
import { getT } from "@/i18n/server";
import { LoginForm } from "./login-form";

async function LoginContent({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "/campaigns";
  const mode = params.mode === "signup" ? "signup" : "login";
  const error = typeof params.error === "string" ? params.error : null;
  // Tick Remember me again if they ticked it last time on this device.
  const remember = (await cookies()).get(REMEMBER_COOKIE)?.value === "1";
  return (
    <>
      {error && <p className="mb-4 text-center text-sm text-bad">{error}</p>}
      <LoginForm next={next} remember={remember} initialMode={mode} startOpen={Boolean(error) || params.mode === "signup" || params.mode === "login"} />
    </>
  );
}

export default async function LoginPage(props: PageProps<"/login">) {
  const t = await getT();
  return (
    <Suspense fallback={<div className="card mx-auto max-w-sm">{t("Loading…")}</div>}>
      <LoginContent {...props} />
    </Suspense>
  );
}
