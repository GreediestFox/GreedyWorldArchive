"use client";

import { useActionState, useState } from "react";
import { Crest } from "@/components/icons";
import { PasswordInput } from "@/components/password-input";
import { useT } from "@/i18n/client";
import { logIn, signUp, type AuthState } from "./actions";

/**
 * The welcome screen: the crest and a "Get started" button on a phone, which
 * opens the log in / sign up form. Wide screens show both side by side.
 */
export function LoginForm({
  next,
  initialMode,
  startOpen,
  remember,
}: {
  next: string;
  initialMode: "login" | "signup";
  startOpen: boolean;
  remember: boolean;
}) {
  const t = useT();
  const [mode, setMode] = useState(initialMode);
  const [started, setStarted] = useState(startOpen);
  const [loginState, loginAction, loginPending] = useActionState<AuthState, FormData>(logIn, {});
  const [signupState, signupAction, signupPending] = useActionState<AuthState, FormData>(signUp, {});

  const isSignup = mode === "signup";
  const state = isSignup ? signupState : loginState;
  const pending = isSignup ? signupPending : loginPending;

  return (
    <div className="mx-auto grid min-h-[calc(100dvh-12rem)] max-w-4xl items-center gap-8 md:grid-cols-2">
      <div className={`${started ? "hidden md:flex" : "flex"} flex-col items-center gap-5 text-center`}>
        <Crest className="h-48 w-48 sm:h-56 sm:w-56" />
        <p className="eyebrow">{t("A tabletop campaign archive")}</p>
        <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight" data-no-i18n>Greedy World Archive</h1>
        <p className="max-w-xs text-muted">{t("Maps, lore and heroes for our table.")}</p>
        <button type="button" className="btn md:hidden" onClick={() => setStarted(true)}>
          {t("Get started")}
        </button>
      </div>
      <div className={`${started ? "block" : "hidden md:block"} card mx-auto w-full max-w-sm space-y-4`}>
      <h2 className="text-3xl font-bold">{isSignup ? t("Create an account") : t("Log in")}</h2>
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
          <PasswordInput
            className="input"
            id="password"
            name="password"
            required
            minLength={6}
            autoComplete={isSignup ? "new-password" : "current-password"}
          />
        </div>
        <label className="flex cursor-pointer flex-wrap items-center gap-x-2.5 gap-y-0.5 py-1 text-[0.95rem]">
          <input type="checkbox" name="remember" defaultChecked={remember} className="h-4 w-4 cursor-pointer accent-crimson" />
          <span>{t("Remember me")}</span>
          <span className="text-sm italic text-muted">{t("(stay logged in on this device)")}</span>
        </label>
        {state.error && <p className="text-sm text-bad">{state.error}</p>}
        {state.message && <p className="text-sm text-good">{state.message}</p>}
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
    </div>
  );
}
