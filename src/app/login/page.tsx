import { Suspense } from "react";
import { getT } from "@/i18n/server";
import { LoginForm } from "./login-form";

async function LoginContent({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "/campaigns";
  const mode = params.mode === "signup" ? "signup" : "login";
  const error = typeof params.error === "string" ? params.error : null;
  return (
    <>
      {error && <p className="mb-4 text-center text-sm text-[#f26457]">{error}</p>}
      <LoginForm next={next} initialMode={mode} startOpen={Boolean(error) || params.mode === "signup" || params.mode === "login"} />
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
