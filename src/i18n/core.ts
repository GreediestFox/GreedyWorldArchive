/**
 * The language switch. English is the language the site is written in and
 * always the default: German is opt-in, per browser, with the EN | DE button
 * in the header (or a ?lang=de link). Nothing is detected from the browser.
 *
 * How text gets translated (same idea as the LiF site's i18n.js):
 * the English text itself is the key. Wrap it in t("…"), and add
 * "English text": "Deutscher Text" to the German dictionary. Anything without
 * a German entry simply stays English, so nothing ever breaks.
 *
 * Placeholders: t("Delete {name}?", { name }) with "Delete {name}?": "{name} löschen?".
 *
 * Where the German goes:
 *  - site-wide text (header, login, campaigns, GM side): src/i18n/de/*.ts
 *  - a module's text: src/modules/<id>/de.ts, listed in src/i18n/de.ts
 * `npm run i18n:check` lists every t("…") text that has no German yet.
 */

export const LANGS = ["en", "de"] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = "en";
export const LANG_COOKIE = "lang";

export type Dictionary = Record<string, string>;
export type Vars = Record<string, string | number>;
export type T = (text: string, vars?: Vars) => string;

export function isLang(value: unknown): value is Lang {
  return typeof value === "string" && (LANGS as readonly string[]).includes(value);
}

function fill(text: string, vars?: Vars) {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (all, name: string) => (name in vars ? String(vars[name]) : all));
}

export function makeT(dict: Dictionary | null): T {
  return (text, vars) => fill((dict && Object.hasOwn(dict, text) ? dict[text] : text) || text, vars);
}

/** Dates and numbers in the user's language. */
export function localeOf(lang: Lang) {
  return lang === "de" ? "de-DE" : "en-GB";
}
