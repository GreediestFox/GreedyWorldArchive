/**
 * Site themes. "wulpisch" (near-black + crimson) is the default; the others
 * swap the CSS colour variables in globals.css. The choice lives in this
 * browser's localStorage, not in the account.
 */
export const THEMES = ["wulpisch", "light", "dark", "custom"] as const;
export type Theme = (typeof THEMES)[number];

export type CustomColors = { background: string; panel: string; text: string; accent: string };

export type ThemeChoice = { theme: Theme; custom: CustomColors };

export const THEME_KEY = "gwa-theme";

/** Where the custom colour pickers start: the wulpisch colours. */
export const DEFAULT_CUSTOM: CustomColors = { background: "#0a0506", panel: "#120809", text: "#e9e2d4", accent: "#b3162a" };

/** Small swatches shown next to each theme in the menu: background, text, accent. */
export const SWATCHES: Record<Exclude<Theme, "custom">, [string, string, string]> = {
  wulpisch: ["#0a0506", "#e9e2d4", "#b3162a"],
  light: ["#ffffff", "#111111", "#3a3a3a"],
  dark: ["#15171b", "#e4e6ea", "#4a78c9"],
};

/** Puts a choice on <html> (themeScript below does the same on page load). */
export function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  const vars = ["--background", "--panel", "--foreground", "--crimson", "--line", "--shade", "--on-accent", "--good", "--bad"];
  for (const v of vars) root.style.removeProperty(v);
  if (choice.theme === "wulpisch") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice.theme);
  if (choice.theme !== "custom") {
    root.style.colorScheme = choice.theme === "light" ? "light" : "dark";
    return;
  }
  // Is a colour light? (relative luminance, sRGB)
  const light = (hex: string) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex);
    if (!m) return false;
    const n = parseInt(m[1], 16);
    const ch = [n >> 16, (n >> 8) & 255, n & 255].map((c) => {
      const x = c / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2] > 0.4;
  };
  const c = choice.custom;
  const bgLight = light(c.background);
  root.style.setProperty("--background", c.background);
  root.style.setProperty("--panel", c.panel);
  root.style.setProperty("--foreground", c.text);
  root.style.setProperty("--crimson", c.accent);
  root.style.setProperty("--line", bgLight ? "#000000" : "#ffffff");
  root.style.setProperty("--shade", bgLight ? "#ffffff" : "#000000");
  root.style.setProperty("--on-accent", light(c.accent) ? "#111111" : "#ffffff");
  root.style.setProperty("--good", bgLight ? "#1d7a36" : "#5fd37a");
  root.style.setProperty("--bad", bgLight ? "#c0262d" : "#f26457");
  root.style.colorScheme = bgLight ? "light" : "dark";
}

/** Reads the saved choice; anything missing or broken falls back to the default. */
export function readTheme(raw: string | null): ThemeChoice {
  const fallback: ThemeChoice = { theme: "wulpisch", custom: { ...DEFAULT_CUSTOM } };
  if (!raw) return fallback;
  try {
    const v = JSON.parse(raw) as Partial<ThemeChoice>;
    const hex = (s: unknown, d: string) => (typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s) ? s : d);
    return {
      theme: THEMES.includes(v.theme as Theme) ? (v.theme as Theme) : "wulpisch",
      custom: {
        background: hex(v.custom?.background, DEFAULT_CUSTOM.background),
        panel: hex(v.custom?.panel, DEFAULT_CUSTOM.panel),
        text: hex(v.custom?.text, DEFAULT_CUSTOM.text),
        accent: hex(v.custom?.accent, DEFAULT_CUSTOM.accent),
      },
    };
  } catch {
    return fallback;
  }
}

/**
 * The inline <head> script: applies the saved theme before first paint, so
 * there is no flash of the default. Plain JS by hand (it runs before React);
 * it does the same as readTheme + applyTheme above, keep the two in step.
 */
export const themeScript = `(function(){try{
var v=JSON.parse(localStorage.getItem(${JSON.stringify(THEME_KEY)})||"null");if(!v)return;
var t=v.theme,r=document.documentElement,c=v.custom||{},hx=/^#[0-9a-f]{6}$/i;
if(t==="light"||t==="dark"){r.setAttribute("data-theme",t);r.style.colorScheme=t;return}
if(t!=="custom")return;
var d=${JSON.stringify(DEFAULT_CUSTOM)};
function g(k){return hx.test(c[k])?c[k]:d[k]}
function L(h){var n=parseInt(h.slice(1),16),a=[n>>16,n>>8&255,n&255].map(function(x){x/=255;return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4)});return 0.2126*a[0]+0.7152*a[1]+0.0722*a[2]>0.4}
var bg=g("background"),ac=g("accent"),bl=L(bg),s=r.style;
r.setAttribute("data-theme","custom");
s.setProperty("--background",bg);s.setProperty("--panel",g("panel"));s.setProperty("--foreground",g("text"));s.setProperty("--crimson",ac);
s.setProperty("--line",bl?"#000000":"#ffffff");s.setProperty("--shade",bl?"#ffffff":"#000000");s.setProperty("--on-accent",L(ac)?"#111111":"#ffffff");
s.setProperty("--good",bl?"#1d7a36":"#5fd37a");s.setProperty("--bad",bl?"#c0262d":"#f26457");s.colorScheme=bl?"light":"dark";
}catch(e){}})()`;
