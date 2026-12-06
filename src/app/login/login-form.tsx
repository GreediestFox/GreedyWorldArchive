"use client";

import { useActionState, useState } from "react";
import { useT } from "@/i18n/client";
import { logIn, signUp, type AuthState } from "./actions";

export function LoginForm({ next, initialMode }: { next: string; initialMode: "login" | "signup" }) {
  const t = useT();
  const [mode, setMode] = useState(initialMode);
  const [loginState, loginAction, loginPending] = useActionState<AuthState, FormData>(logIn, {});
  const [signupState, signupAction, signupPending] = useActionState<AuthState, FormData>(signUp, {});

  const isSignup = mode === "signup";
  const state = isSignup ? signupState : loginState;
  const pending = isSignup ? signupPending : loginPending;

  return (
    <div className="card mx-auto max-w-sm space-y-4">
      <h1 className="text-3xl font-bold">{isSignup ? t("Create an account") : t("Log in")}</h1>
      <form action={isSignup ? signupAction : loginAction} className="space-y-3">
        <input type="hidden" name="next" value={next} />
        {isSignup && (
          <div>
            <label className="label" htmlFor="display_name">{t("Display name")}</label>
            <input className="input" id="display_name" name="display_name" required maxLength={50} />
          </div>
        )}
        <div>
          <label className="label" htmlFor="email">{t("Email")}</label>
          <input className="input" id="email" name="email" type="email" required autoComplete="email" />
        </div>
        <div>
          <label className="label" htmlFor="password">{t("Password")}</label>
          <input
            className="input"
            id="password"
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete={isSignup ? "new-password" : "current-password"}
          />
        </div>
        {state.error && <p className="text-sm text-[#f26457]">{state.error}</p>}
        {state.message && <p className="text-sm text-[#5fd37a]">{state.message}</p>}
        <button className="btn w-full" disabled={pending}>
          {pending ? t("Please wait…") : isSignup ? t("Sign up") : t("Log in")}
        </button>
      </form>
      <button
        type="button"
        className="w-full cursor-pointer text-center italic text-muted hover:text-accent"
        onClick={() => setMode(isSignup ? "login" : "signup")}
      >
        {isSignup ? t("Already have an account? Log in") : t("New here? Create an account")}
      </button>
    </div>
  );
}
