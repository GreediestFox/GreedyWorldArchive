"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Icon } from "@/components/icons";
import { useT } from "@/i18n/client";

/** A password field with an eye button that shows what was typed. */
export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const t = useT();
  const [shown, setShown] = useState(false);
  const label = shown ? t("Hide password") : t("Show password");
  return (
    <div className="relative">
      <input {...props} type={shown ? "text" : "password"} className={`${props.className ?? "input"} pr-12`} />
      <button
        type="button"
        className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-muted hover:text-accent"
        onClick={() => setShown((s) => !s)}
        aria-label={label}
        aria-pressed={shown}
        aria-controls={props.id}
        title={label}
      >
        <Icon name={shown ? "eyeOff" : "eye"} className="h-5 w-5" />
      </button>
    </div>
  );
}
