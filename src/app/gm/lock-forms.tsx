"use client";

import { useActionState, useId, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/icons";
import { PasswordInput } from "@/components/password-input";
import { useLang, useT } from "@/i18n/client";
import { localeOf } from "@/i18n/core";
import type { FormState } from "@/lib/form-state";
import { lockGm, setGmPassword, unlockGm } from "./lock-actions";

/** The password box in front of the GM side. */
export function UnlockForm({ next }: { next: string }) {
  const t = useT();
  const uid = useId();
  const [state, action, pending] = useActionState<FormState, FormData>(unlockGm, {});
  return (
    <form action={action} className="card mx-auto max-w-md space-y-4" data-testid="gm-unlock">
      <div className="flex items-center gap-3">
        <Icon name="lock" className="h-7 w-7 text-accent" />
        <h2 className="text-2xl font-bold">{t("The GM side is locked")}</h2>
      </div>
      <p className="text-sm text-muted">
        {t("Type your GM password to open it on this device. It stays open for 8 hours, or until you lock it.")}
      </p>
      <input type="hidden" name="next" value={next} />
      <div>
        <label className="label" htmlFor={`${uid}-p`}>{t("GM password")}</label>
        <PasswordInput id={`${uid}-p`} name="password" required autoComplete="current-password" autoFocus />
      </div>
      {state.error && <p className="text-sm text-bad" role="alert">{state.error}</p>}
      <button className="btn" disabled={pending}>{t("Unlock")}</button>
    </form>
  );
}

/** First visit: the GM picks a GM password before the GM side opens. */
export function SetPasswordForm({ next }: { next: string }) {
  const t = useT();
  const uid = useId();
  const [state, action, pending] = useActionState<FormState, FormData>(setGmPassword, {});
  return (
    <form action={action} className="card mx-auto max-w-md space-y-4" data-testid="gm-set-password">
      <div className="flex items-center gap-3">
        <Icon name="lock" className="h-7 w-7 text-accent" />
        <h2 className="text-2xl font-bold">{t("Set a GM password")}</h2>
      </div>
      <p className="text-sm text-muted">
        {t("The GM side locks itself on every new login, so players on your phone or tablet cannot switch to it. Use a password your players do not know, not your login password.")}
      </p>
      <input type="hidden" name="next" value={next} />
      <div>
        <label className="label" htmlFor={`${uid}-p`}>{t("GM password")}</label>
        <PasswordInput id={`${uid}-p`} name="password" required minLength={4} autoComplete="new-password" />
      </div>
      <div>
        <label className="label" htmlFor={`${uid}-c`}>{t("Repeat the GM password")}</label>
        <PasswordInput id={`${uid}-c`} name="confirm" required minLength={4} autoComplete="new-password" />
      </div>
      {state.error && <p className="text-sm text-bad" role="alert">{state.error}</p>}
      <button className="btn" disabled={pending}>{t("Save and open the GM side")}</button>
    </form>
  );
}

const noSubscribe = () => () => {};

/** Shown on the open GM side: until when it stays open, lock now, change password. */
export function LockBar({ expiresAt }: { expiresAt: string | null }) {
  const t = useT();
  const uid = useId();
  const path = usePathname();
  const [changing, setChanging] = useState(false);
  const locale = localeOf(useLang());
  // The time is shown in the viewer's own time zone, so only the browser writes it.
  const time = useSyncExternalStore(
    noSubscribe,
    () => (expiresAt ? new Date(expiresAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) : ""),
    () => "",
  );
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await setGmPassword(prev, formData);
    if (result.ok) setChanging(false);
    return result;
  }, {});

  return (
    <div className="space-y-3 border border-line/15 bg-panel-2 px-4 py-3 text-sm" data-testid="gm-lock-bar">
      <div className="flex flex-wrap items-center gap-3">
        <Icon name="unlock" className="h-5 w-5 text-accent" />
        <span className="text-muted">
          {time ? t("GM side open on this device until {time}.", { time }) : t("GM side open on this device.")}
        </span>
        <form action={lockGm}>
          <input type="hidden" name="next" value={path} />
          <button className="btn-ghost px-3 py-1 text-sm">{t("Lock now")}</button>
        </form>
        <button type="button" className="nav-link text-sm text-muted hover:text-accent" onClick={() => setChanging((c) => !c)} aria-expanded={changing}>
          {t("Change GM password")}
        </button>
        {state.ok && !changing && <span className="text-good">{t("GM password changed.")}</span>}
      </div>
      {changing && (
        <form action={action} className="grid max-w-md gap-3">
          <div>
            <label className="label" htmlFor={`${uid}-o`}>{t("Current GM password")}</label>
            <PasswordInput id={`${uid}-o`} name="old" required autoComplete="current-password" />
          </div>
          <div>
            <label className="label" htmlFor={`${uid}-p`}>{t("New GM password")}</label>
            <PasswordInput id={`${uid}-p`} name="password" required minLength={4} autoComplete="new-password" />
          </div>
          <div>
            <label className="label" htmlFor={`${uid}-c`}>{t("Repeat the GM password")}</label>
            <PasswordInput id={`${uid}-c`} name="confirm" required minLength={4} autoComplete="new-password" />
          </div>
          {state.error && <p className="text-sm text-bad" role="alert">{state.error}</p>}
          <button className="btn justify-self-start" disabled={pending}>{t("Save")}</button>
        </form>
      )}
    </div>
  );
}
