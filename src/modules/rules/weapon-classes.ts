// Weapon classes (assault rifles, pistols, melee…): the headings of the
// weapons overview. The GM picks one on the weapon (data.wclass); weapons
// without one are sorted by their name, tags, skill and calibre. Pure.

export const WEAPON_CLASSES = {
  wc_carbine: "Assault carbines",
  wc_assault: "Assault rifles",
  wc_bolt: "Bolt-action rifles",
  wc_dmr: "Marksman rifles",
  wc_smg: "Submachine guns",
  wc_lmg: "Machine guns",
  wc_shotgun: "Shotguns",
  wc_glauncher: "Grenade launchers",
  wc_rlauncher: "Rocket launchers",
  wc_pistol: "Pistols",
  wc_revolver: "Revolvers",
  wc_bow: "Bows and crossbows",
  wc_special: "Special weapons",
  wc_stationary: "Stationary weapons",
  wc_melee: "Melee weapons",
  wc_frag: "Fragmentation grenades",
  wc_smoke: "Smoke grenades",
  wc_stun: "Stun grenades",
  wc_thrown: "Other throwables",
} as const;
export type WeaponClass = keyof typeof WEAPON_CLASSES;

export const WEAPON_CLASS_KEYS = Object.keys(WEAPON_CLASSES) as WeaponClass[];
/** Items (a flashbang kept as an item) can only be throwables. */
export const THROWN_CLASS_KEYS: WeaponClass[] = ["wc_frag", "wc_smoke", "wc_stun", "wc_thrown"];

export const WEAPON_GROUPS: { id: string; title: string; classes: WeaponClass[] }[] = [
  { id: "primary", title: "Primary weapons", classes: ["wc_carbine", "wc_assault", "wc_bolt", "wc_dmr", "wc_smg", "wc_lmg", "wc_shotgun", "wc_glauncher", "wc_rlauncher"] },
  { id: "secondary", title: "Secondary weapons", classes: ["wc_pistol", "wc_revolver"] },
  { id: "special", title: "Special weapons", classes: ["wc_bow", "wc_special", "wc_stationary"] },
  { id: "melee", title: "Melee weapons", classes: ["wc_melee"] },
  { id: "throwable", title: "Throwable weapons", classes: THROWN_CLASS_KEYS },
];

/** First match wins: "Repetierflinte" is a shotgun, "Maschinenpistole" no pistol. */
const WORDS: [RegExp, WeaponClass][] = [
  [/granatwerfer|grenade launcher/, "wc_glauncher"],
  [/raketenwerfer|panzerfaust|rocket|bazooka|\brpg/, "wc_rlauncher"],
  [/blendgranate|blitzgranate|schockgranate|flash ?bang|stun grenade/, "wc_stun"],
  [/rauchgranate|nebelgranate|smoke/, "wc_smoke"],
  [/granate(?!n)|grenade/, "wc_frag"],
  [/molotow|molotov|wurf(messer|axt|stern)|throwing/, "wc_thrown"],
  [/leucht(pistole|fackel)|signal|flare/, "wc_special"],
  [/maschinenpistole|submachine|\bsmg\b|\bmpi?[ -]?\d/, "wc_smg"],
  [/maschinengewehr|machine ?gun|\bs?[lm]mg\b|\bmg[ -]?\d/, "wc_lmg"],
  [/flinte|shotgun|schrot/, "wc_shotgun"],
  [/revolver/, "wc_revolver"],
  [/\bdmr\b|marksman/, "wc_dmr"],
  [/scharfsch|sniper|repetierer|repetiergewehr|bolt/, "wc_bolt"],
  [/karabiner|carbine/, "wc_carbine"],
  [/sturmgewehr|assault/, "wc_assault"],
  [/pistole|pistol/, "wc_pistol"],
  [/\bbogen|langbogen|kurzbogen|armbrust|\bbow\b|crossbow/, "wc_bow"],
];

type W = { kind: string; name: string; tags: string[]; data: Record<string, string | number> };

export const pickedClass = (e: W): WeaponClass | null => {
  const c = String(e.data.wclass ?? "");
  return c in WEAPON_CLASSES ? (c as WeaponClass) : null;
};

/**
 * The weapon's class: the GM's choice, else a guess from its name, then its
 * tags, skill and calibre. Null = it can't be told (or an item that is no
 * throwable).
 */
export function weaponClass(e: W, info: { gun: boolean; bolt: boolean; rapid: boolean; tiles: number }): WeaponClass | null {
  const picked = pickedClass(e);
  if (picked) return picked;
  const guess = (s: string) => WORDS.find(([re]) => re.test(s.toLocaleLowerCase("de")))?.[1] ?? null;
  if (e.kind === "item") {
    const g = e.data.slot ? null : guess(e.name);
    return g && THROWN_CLASS_KEYS.includes(g) ? g : null;
  }
  const g = guess(e.name) ?? guess([...e.tags, e.data.skill ?? "", e.data.caliber ?? ""].join(" · "));
  if (g) return g;
  if (/gewehr|rifle/i.test([e.name, ...e.tags, e.data.skill ?? "", e.data.caliber ?? ""].join(" ")) && info.gun)
    return info.rapid ? "wc_assault" : info.bolt ? "wc_bolt" : "wc_dmr";
  return !info.gun && info.tiles <= 2 ? "wc_melee" : null;
}
