"use client";

import { useActionState, useState } from "react";
import { logIn, signUp, type AuthState } from "./actions";

export function LoginForm({ next, initialMode }: { next: string; initialMode: "login" | "signup" }) {
  const [mode, setMode] = useState(initialMode);
  const [loginState, loginAction, loginPending] = useActionState<AuthState, FormData>(logIn, {});
  const [signupState, signupAction, signupPending] = useActionState<AuthState, FormData>(signUp, {});

  const isSignup = mode === "signup";
  const state = isSignup ? signupState : loginState;
  const pending = isSignup ? signupPending : loginPending;

  return (
    <div className="card mx-auto max-w-sm space-y-4">
      <h1 className="text-3xl font-bold">{isSignup ? "Create an account" : "Log in"}</h1>
      <form action={isSignup ? signupAction : loginAction} className="space-y-3">
        <input type="hidden" name="next" value={next} />
        {isSignup && (
          <div>
            <label className="label" htmlFor="display_name">Display name</label>
            <input className="input" id="display_name" name="display_name" required maxLength={50} />
          </div>
        )}
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input className="input" id="email" name="email" type="email" required autoComplete="email" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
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
          {pending ? "Please wait…" : isSignup ? "Sign up" : "Log in"}
        </button>
      </form>
      <button
        type="button"
        className="w-full cursor-pointer text-center italic text-muted hover:text-accent"
        onClick={() => setMode(isSignup ? "login" : "signup")}
      >
        {isSignup ? "Already have an account? Log in" : "New here? Create an account"}
      </button>
    </div>
  );
}
