import { Suspense } from "react";
import { LoginForm } from "./login-form";

async function LoginContent({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "/campaigns";
  const mode = params.mode === "signup" ? "signup" : "login";
  const error = typeof params.error === "string" ? params.error : null;
  return (
    <>
      {error && <p className="mb-4 text-center text-sm text-[#f26457]">{error}</p>}
      <LoginForm next={next} initialMode={mode} />
    </>
  );
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <Suspense fallback={<div className="card mx-auto max-w-sm">Loading…</div>}>
      <LoginContent {...props} />
    </Suspense>
  );
}
