"use client";

import { initials } from "@/modules/table/live";
import { ENTRY_SECTIONS, type CreatureSheet } from "@/modules/bestiary/statblock";
import { ABILITIES, abilityModifier } from "@/lib/types";
import { useT } from "@/i18n/client";

/** The creature's token as it will look on a battlemap. */
export function CreatureToken({
  sheet,
  imageUrl,
  size = 64,
}: {
  sheet: Pick<CreatureSheet, "name" | "token_label" | "token_color">;
  imageUrl?: string | null;
  size?: number;
}) {
  const label = sheet.token_label || sheet.name;
  return (
    <span
      className="grid shrink-0 place-items-center overflow-hidden rounded-full font-head font-bold text-white"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        background: `radial-gradient(circle at 35% 30%, ${sheet.token_color}, #0a0506 120%)`,
        border: `${Math.max(2, size * 0.06)}px solid #0a0506`,
        boxShadow: `0 0 0 1px ${sheet.token_color}, 0 ${size * 0.06}px ${size * 0.18}px #000c`,
      }}
      aria-label={`Token: ${label}`}
      role="img"
    >
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        initials(label || "?")
      )}
    </span>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <p>
      <b className="font-sc tracking-[0.04em] text-accent">{label}</b> {value}
    </p>
  );
}

/** A 5e-style stat block in the site's dark-and-crimson look. */
export function StatBlock({ sheet }: { sheet: CreatureSheet }) {
  const t = useT();
  const kind = [t(sheet.size), sheet.creature_type].filter(Boolean).join(" ");
  return (
    <article className="border-y-4 border-crimson bg-panel px-5 py-4 text-[1rem] leading-snug">
      <h2 className="text-3xl font-bold text-accent [text-shadow:none]">{sheet.name || t("Unnamed creature")}</h2>
      {(kind || sheet.alignment) && (
        <p className="italic text-muted">{[kind, sheet.alignment].filter(Boolean).join(", ")}</p>
      )}
      <Rule />
      <Line label={t("Armor Class")} value={`${sheet.armor_class}${sheet.armor_note ? ` (${sheet.armor_note})` : ""}`} />
      <Line label={t("Hit Points")} value={`${sheet.hp_max}${sheet.hit_dice ? ` (${sheet.hit_dice})` : ""}`} />
      <Line label={t("Speed")} value={sheet.speed} />
      <Rule />
      <div className="grid grid-cols-6 gap-1 text-center">
        {ABILITIES.map((a) => (
          <div key={a}>
            <div className="font-sc text-sm uppercase tracking-[0.1em] text-accent">{t(a.toUpperCase())}</div>
            <div>
              {sheet.abilities[a]} ({abilityModifier(sheet.abilities[a])})
            </div>
          </div>
        ))}
      </div>
      <Rule />
      <div className="space-y-0.5">
        <Line label={t("Saving Throws")} value={sheet.saving_throws} />
        <Line label={t("Skills")} value={sheet.skills} />
        <Line label={t("Damage Vulnerabilities")} value={sheet.damage_vulnerabilities} />
        <Line label={t("Damage Resistances")} value={sheet.damage_resistances} />
        <Line label={t("Damage Immunities")} value={sheet.damage_immunities} />
        <Line label={t("Condition Immunities")} value={sheet.condition_immunities} />
        <Line label={t("Senses")} value={sheet.senses} />
        <Line label={t("Languages")} value={sheet.languages} />
        <Line label={t("Challenge")} value={sheet.challenge} />
      </div>
      {ENTRY_SECTIONS.map(([key, title]) => {
        const list = sheet[key];
        if (!list.length) return null;
        return (
          <section key={key} className="mt-3 space-y-2">
            {key === "traits" ? <Rule /> : <h3 className="border-b border-crimson pb-0.5 text-xl font-bold text-accent">{t(title)}</h3>}
            {list.map((e, i) => (
              <p key={i} className="whitespace-pre-wrap">
                {e.name && <b className="font-bold italic">{e.name}. </b>}
                {e.text}
              </p>
            ))}
          </section>
        );
      })}
    </article>
  );
}

function Rule() {
  return <div className="my-2 h-[2px] bg-gradient-to-r from-crimson to-transparent" />;
}
