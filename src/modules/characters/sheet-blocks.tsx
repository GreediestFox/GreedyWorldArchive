"use client";

// Draws a character with a sheet template: the small overview (phone first)
// and the full desktop sheet, which is also what the PDF button prints.
// Each template block is drawn from the character's columns; "fields" and
// "text" blocks read the GM's own values from characters.sheet_data.

import { useState, type ReactNode } from "react";
import { useT } from "@/i18n/client";
import { ABILITIES, abilityMod, signed, type Ability, type Character } from "@/lib/types";
import {
  ABILITY_NAMES, SKILLS, SPELL_LEVELS, carriedWeight, initials, initiative,
  passivePerception, proficiencyBonus, saveBonus, skillBonus, spellAttack, spellSaveDc,
} from "./dnd";
import { BarBlock, ComputedMod, DefenseBlock, RuleAttrsBlock, ComputedValue, EntriesBlock, SheetRulesProvider, SkillBarsBlock, ValuesBlock, isWeightBlock, OverviewStatus, type SheetRulesData } from "./rule-blocks";
import { zoneOf, type SheetBlock, type SheetField, type SheetLayout } from "./templates";

const SHORT: Record<Ability, string> = { str: "STR", dex: "DEX", con: "CON", int: "INT", wis: "WIS", cha: "CHA" };

type Mode = "overview" | "full";

/** Square portrait with a crimson frame; the initials on the token colour when there is no picture. */
export function Portrait({ c, url, className = "size-20" }: { c: Character; url: string | null; className?: string }) {
  return (
    <div
      className={`${className} flex shrink-0 items-center justify-center overflow-hidden border-2 border-crimson font-head text-2xl font-bold text-white`}
      style={{ background: c.token_color }}
    >
      {url ? (
        // Signed URL, changes every hour.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <span aria-hidden>{initials(c.token_label || c.name)}</span>
      )}
    </div>
  );
}

/** "Level 5 | Mountain Dwarf" */
export function LevelLine({ c }: { c: Character }) {
  const t = useT();
  return (
    <>
      {t("Level")} {c.level}
      {c.ancestry && (
        <>
          <span className="mx-1.5 text-crimson" aria-hidden>|</span>
          {c.ancestry}
        </>
      )}
    </>
  );
}

/** "Cleric • Life Domain" */
export function ClassLine({ c }: { c: Character }) {
  const t = useT();
  const parts = [c.class_name && t(c.class_name), c.subclass].filter(Boolean) as string[];
  return (
    <>
      {parts.map((p, i) => (
        <span key={i}>
          {i > 0 && <span className="mx-1.5 text-crimson" aria-hidden>•</span>}
          {p}
        </span>
      ))}
    </>
  );
}

function BlockTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-2 font-sc text-sm uppercase tracking-[0.14em] text-muted">{children}</h2>;
}

function Empty() {
  const t = useT();
  return <p className="text-sm italic text-muted">{t("Nothing written yet.")}</p>;
}

function Prose({ text }: { text: string }) {
  return text.trim() ? <p className="whitespace-pre-wrap text-[0.95rem]">{text}</p> : <Empty />;
}

/** One small stat: big value, small-caps label under it. */
function Stat({ label, value, boxed }: { label: string; value: ReactNode; boxed?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col items-center text-center">
      <span className={`font-head text-2xl font-bold leading-tight ${boxed ? "border border-border px-2" : ""}`}>{value}</span>
      <span className="max-w-full font-sc text-[0.7rem] uppercase leading-tight tracking-[0.1em] text-muted [overflow-wrap:anywhere]">{label}</span>
    </div>
  );
}

function HpBox({ c, compact }: { c: Character; compact?: boolean }) {
  const t = useT();
  return (
    <div className={`border border-crimson bg-crimson/15 text-center ${compact ? "px-2 py-1" : "px-4 py-2"}`} data-testid="hp-box">
      <div className={`font-head font-bold leading-tight ${compact ? "text-lg" : "text-3xl"}`}>
        {c.hp_current}/{c.hp_max}
        {c.hp_temp > 0 && <span className="ml-1 text-sm text-muted">+{c.hp_temp}</span>}
      </div>
      <div className="font-sc text-[0.65rem] uppercase tracking-[0.12em] text-muted">{t("Hit points")}</div>
    </div>
  );
}

function Vitals({ c, mode }: { c: Character; mode: Mode }) {
  const t = useT();
  const stats = (
    <>
      <Stat label={t("Prof. bonus")} value={signed(proficiencyBonus(c.level))} />
      <Stat label={t("Speed")} value={<>{c.speed}<span className="text-sm" data-no-i18n> ft</span></>} />
      <Stat label={t("Initiative")} value={signed(initiative(c))} boxed />
      <Stat label={t("Armor class")} value={c.armor_class} />
    </>
  );
  if (mode === "overview") return <div className="grid grid-cols-4 gap-1 py-1">{stats}</div>;
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      {stats}
      <Stat label={t("Inspiration")} value={c.inspiration ? "✦" : "—"} />
      <HpBox c={c} />
      {c.conditions?.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {c.conditions.map((x) => <span key={x} className="chip text-accent">{t(x)}</span>)}
        </div>
      )}
    </div>
  );
}

function Abilities({ c, mode }: { c: Character; mode: Mode }) {
  const t = useT();
  return (
    <div className={`grid gap-2 ${mode === "overview" ? "grid-cols-3" : "grid-cols-3 sm:grid-cols-6"}`}>
      {ABILITIES.map((a) => {
        const score = c.abilities?.[a] ?? 10;
        return (
          <div key={a} className="flex flex-col items-center border border-border border-t-2 border-t-crimson bg-shade/30 px-1 pt-1.5 pb-2" data-testid={`ability-${a}`}>
            <span className="w-full truncate text-center font-sc text-[0.68rem] uppercase tracking-[0.1em] text-muted" title={t(ABILITY_NAMES[a])}>
              {mode === "overview" ? t(ABILITY_NAMES[a]) : t(SHORT[a])}
            </span>
            <span className={`my-1 w-full max-w-20 border border-border bg-panel text-center font-head font-bold leading-snug ${mode === "overview" ? "text-2xl" : "text-3xl"}`}>
              {signed(abilityMod(score))}
            </span>
            <span className="-mb-0.5 min-w-9 rounded-full border border-crimson bg-panel px-2 text-center text-sm font-bold">{score}</span>
          </div>
        );
      })}
    </div>
  );
}

function Saves({ c }: { c: Character }) {
  const t = useT();
  return (
    <ul className="grid grid-cols-2 gap-1.5">
      {ABILITIES.map((a) => {
        const prof = c.save_proficiencies?.includes(a);
        return (
          <li key={a} className="flex items-center gap-2 border border-border bg-shade/30 px-2 py-1">
            <span className={`size-2.5 shrink-0 rotate-45 border ${prof ? "border-accent bg-crimson" : "border-line/40"}`} aria-label={prof ? t("Proficient") : undefined} />
            <span className="flex-1 truncate font-sc text-[0.8rem] uppercase tracking-[0.08em]">{t(SHORT[a])}</span>
            <span className="font-head font-bold">{signed(saveBonus(c, a))}</span>
          </li>
        );
      })}
    </ul>
  );
}

function Skills({ c }: { c: Character }) {
  const t = useT();
  return (
    <table className="w-full text-[0.95rem]">
      <thead>
        <tr className="font-sc text-[0.7rem] uppercase tracking-[0.1em] text-muted">
          <th className="w-12 text-left font-normal">{t("Prof")}</th>
          <th className="w-10 text-left font-normal">{t("Mod")}</th>
          <th className="text-left font-normal">{t("Skill")}</th>
          <th className="text-right font-normal">{t("Bonus")}</th>
        </tr>
      </thead>
      <tbody>
        {SKILLS.map((s) => {
          const rank = c.skills?.[s.key] ?? 0;
          return (
            <tr key={s.key} className="border-t border-line/10">
              <td className="py-0.5">
                <span className={`inline-block size-2.5 rotate-45 border ${rank ? "border-accent bg-crimson" : "border-line/40"} ${rank === 2 ? "outline outline-1 outline-offset-2 outline-accent" : ""}`} />
              </td>
              <td className="font-sc text-[0.75rem] uppercase text-muted">{t(SHORT[s.ability])}</td>
              <td>{t(s.name)}</td>
              <td className="text-right font-head font-bold">{signed(skillBonus(c, s.key, s.ability))}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Senses({ c }: { c: Character }) {
  const t = useT();
  const rows: [string, number][] = [
    [t("Passive perception"), passivePerception(c)],
    [t("Passive investigation"), 10 + skillBonus(c, "investigation", "int")],
    [t("Passive insight"), 10 + skillBonus(c, "insight", "wis")],
  ];
  return (
    <ul className="space-y-1.5">
      {rows.map(([label, v]) => (
        <li key={label} className="flex items-center gap-3 border border-border bg-shade/30 px-2 py-1">
          <span className="min-w-8 border-r border-border pr-2 text-center font-head text-lg font-bold">{v}</span>
          <span className="font-sc text-[0.8rem] uppercase tracking-[0.08em]">{label}</span>
        </li>
      ))}
    </ul>
  );
}

function Attacks({ c }: { c: Character }) {
  const t = useT();
  if (!c.attacks?.length) return <Empty />;
  return (
    <table className="w-full text-[0.95rem]">
      <thead>
        <tr className="font-sc text-[0.7rem] uppercase tracking-[0.1em] text-muted">
          <th className="text-left font-normal">{t("Attack")}</th>
          <th className="text-left font-normal">{t("Hit")}</th>
          <th className="text-left font-normal">{t("Damage")}</th>
        </tr>
      </thead>
      <tbody>
        {c.attacks.map((a) => (
          <tr key={a.id} className="border-t border-line/10">
            <td className="py-0.5">{a.name}</td>
            <td className="font-head font-bold">{a.bonus}</td>
            <td>{a.damage}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Inventory({ c }: { c: Character }) {
  const t = useT();
  const items = c.inventory ?? [];
  const money = (["pp", "gp", "ep", "sp", "cp"] as const).filter((k) => (c.currency?.[k] ?? 0) > 0);
  return (
    <div className="space-y-2">
      {items.length === 0 ? <Empty /> : (
        <ul className="divide-y divide-line/10">
          {items.map((i) => (
            <li key={i.id} className="flex justify-between gap-3 py-0.5">
              <span>{i.qty > 1 && <span className="text-muted">{i.qty}× </span>}{i.name}{i.equipped && <span className="ml-1 text-accent" title={t("Equipped")}>◆</span>}</span>
              {i.weight > 0 && <span className="text-sm text-muted" data-no-i18n>{i.weight * i.qty} lb</span>}
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-muted">
        {money.length > 0 ? money.map((k) => `${c.currency[k]} ${k}`).join(" · ") : t("No money")}
        {" · "}{t("Carried: {n} lb", { n: carriedWeight(c) })}
      </p>
    </div>
  );
}

function Spells({ c }: { c: Character }) {
  const t = useT();
  const dc = spellSaveDc(c);
  const atk = spellAttack(c);
  const slots = SPELL_LEVELS.filter((l) => (c.spell_slots?.[l]?.max ?? 0) > 0);
  return (
    <div className="space-y-2">
      {dc !== null && atk !== null && (
        <div className="flex gap-6">
          <Stat label={t("Spell save DC")} value={dc} />
          <Stat label={t("Spell attack")} value={signed(atk)} />
        </div>
      )}
      {slots.length > 0 && (
        <p className="text-sm">
          {slots.map((l) => {
            const s = c.spell_slots[l]!;
            return <span key={l} className="mr-3">{t("Level {n}:", { n: l })} {s.max - s.used}/{s.max}</span>;
          })}
        </p>
      )}
      <Prose text={c.spells ?? ""} />
    </div>
  );
}

function Fields({ c, block }: { c: Character; block: SheetBlock }) {
  const t = useT();
  const fields = block.fields ?? [];
  if (!fields.length) return <p className="text-sm italic text-muted">{t("No values set up yet.")}</p>;
  const shown = (f: SheetField) => {
    if (f.type === "number") return <ComputedValue label={f.label} />;
    const v = c.sheet_data?.[f.id];
    return v === undefined || v === "" ? "—" : String(v);
  };
  const bonusOf = (f: SheetField) => {
    const pick = c.sheet_data?.[`${f.id}.bonus`];
    return pick ? block.bonuses?.find((x) => x.id === pick) : undefined;
  };

  if (block.kind === "skilllist") {
    return (
      <ul className="divide-y divide-line/10" data-testid="own-skill-list">
        {fields.map((f) => {
          const bonus = bonusOf(f);
          return (
            <li key={f.id} className="flex items-baseline gap-2 py-1">
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{f.label}</span>
              {bonus && <span className="chip text-[0.75rem] text-accent">{bonus.name}</span>}
              <b className="w-10 text-right font-head text-lg">{shown(f)}</b>
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <ul className={`grid gap-1.5 ${block.kind === "stats" ? "grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))]" : "grid-cols-2 sm:grid-cols-3"}`}>
      {fields.map((f) => {
        const bonus = bonusOf(f);
        return (
          <li key={f.id} className="flex min-w-0 flex-col items-center border border-border bg-shade/30 px-2 py-1 text-center">
            <span className="max-w-full hyphens-auto break-words font-sc text-[0.7rem] uppercase tracking-[0.04em] text-muted">{f.label}</span>
            <span className={`font-head font-bold ${f.type === "number" ? "text-2xl" : "text-base"}`}>{shown(f)}</span>
            {block.mod && f.type === "number" && (
              <span className="border border-line/20 px-2 text-sm text-accent"><ComputedMod label={`${f.label} Mod`} /></span>
            )}
            {bonus && <span className="text-[0.7rem] text-accent">{bonus.name}</span>}
          </li>
        );
      })}
    </ul>
  );
}

function BlockBody({ c, block, mode }: { c: Character; block: SheetBlock; mode: Mode }) {
  switch (block.kind) {
    case "vitals": return <Vitals c={c} mode={mode} />;
    case "abilities": return <Abilities c={c} mode={mode} />;
    case "saves": return <Saves c={c} />;
    case "skills": return <Skills c={c} />;
    case "senses": return <Senses c={c} />;
    case "proficiencies": return <Prose text={c.proficiencies_text ?? ""} />;
    case "attacks": return <Attacks c={c} />;
    case "features": return <Prose text={c.features ?? ""} />;
    case "inventory": return <Inventory c={c} />;
    case "spells": return <Spells c={c} />;
    case "notes": return <Prose text={c.notes ?? ""} />;
    case "fields":
    case "stats":
    case "skilllist":
      return <Fields c={c} block={block} />;
    case "text": return <Prose text={String(c.sheet_data?.[block.id] ?? "")} />;
    case "bar": return <BarBlock block={block} />;
    case "skillbars": return <SkillBarsBlock block={block} mode={mode} />;
    case "ruleattrs": return <RuleAttrsBlock block={block} />;
    case "entries": return <EntriesBlock block={block} />;
    case "values": return <ValuesBlock block={block} mode={mode} />;
    case "defense": return <DefenseBlock />;
    case "separator": return null;
  }
}

function Block({ c, block, mode, bare }: { c: Character; block: SheetBlock; mode: Mode; bare?: boolean }) {
  const t = useT();
  if (block.kind === "separator") {
    return (
      <div className="flex items-center gap-3 pt-2" data-block="separator">
        <span className="h-px flex-1 bg-crimson/50" />
        <span className="font-head text-xl font-bold">{t(block.title)}</span>
        <span className="h-px flex-1 bg-crimson/50" />
      </div>
    );
  }
  return (
    <section className={bare ? "" : "border border-border bg-panel p-3"} data-block={block.kind}>
      {!(mode === "overview" && block.kind === "vitals") && <BlockTitle>{t(block.title)}</BlockTitle>}
      <BlockBody c={c} block={block} mode={mode} />
    </section>
  );
}

/**
 * The small overview: portrait, name, HP, then the blocks the GM marked for
 * the overview (by default the vitals, abilities and saving throws).
 */
export function CharacterOverview({ c, layout, url, rules }: { c: Character; layout: SheetLayout; url: string | null; rules?: SheetRulesData }) {
  return (
    <SheetRulesProvider c={c} layout={layout} data={rules}>
      <OverviewInner c={c} layout={layout} url={url} />
    </SheetRulesProvider>
  );
}

function OverviewInner({ c, layout, url }: { c: Character; layout: SheetLayout; url: string | null }) {
  const t = useT();
  const blocks = layout.blocks.filter((b) => b.overview && !isWeightBlock(b));
  const hasVitals = layout.blocks.some((b) => b.kind === "vitals");
  return (
    <div className="mx-auto max-w-md space-y-3" data-testid="character-overview">
      <div className="flex items-center gap-3 border border-border bg-panel p-3">
        <Portrait c={c} url={url} className="size-16" />
        <div className="min-w-0 flex-1">
          <h1 className="break-words font-head text-2xl font-bold leading-tight">{c.name}</h1>
          <p className="truncate text-sm text-muted"><LevelLine c={c} /></p>
          {(c.class_name || c.subclass) && <p className="truncate text-sm text-muted"><ClassLine c={c} /></p>}
        </div>
        {hasVitals && <HpBox c={c} compact />}
      </div>
      <OverviewStatus />
      {c.conditions?.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {c.conditions.map((x) => <span key={x} className="chip text-accent">{t(x)}</span>)}
        </div>
      )}
      {blocks.map((b) => <Block key={b.id} c={c} block={b} mode="overview" />)}
      {blocks.length === 0 && <p className="text-sm text-muted">{t("This sheet shows nothing on the overview. Open the full sheet.")}</p>}
    </div>
  );
}

/**
 * The full sheet, laid out like a paper sheet on a desk: a top strip with
 * the abilities and vitals, then saves / skills / the rest in tabs. When
 * printed (the PDF), every tab is shown one after the other.
 */
export function FullSheet(props: {
  c: Character;
  layout: SheetLayout;
  url: string | null;
  templateName: string;
  ownerName: string;
  rules?: SheetRulesData;
}) {
  return (
    <SheetRulesProvider c={props.c} layout={props.layout} data={props.rules}>
      <FullInner {...props} />
    </SheetRulesProvider>
  );
}

function FullInner({ c, layout, url, templateName, ownerName }: {
  c: Character;
  layout: SheetLayout;
  url: string | null;
  templateName: string;
  ownerName: string;
}) {
  const t = useT();
  const zone = (z: string) => layout.blocks.filter((b) => zoneOf(b) === z);
  const top = zone("top");
  const left = zone("left");
  const middle = zone("middle");
  const right = zone("right");
  const [tab, setTab] = useState(0);
  const cols = [left, middle, right].filter((z) => z.length).length;
  const grid = cols === 3 ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.6fr)] print:grid-cols-[1fr_1fr_1.6fr]"
    : cols === 2 ? "lg:grid-cols-2 print:grid-cols-2" : "";

  return (
    <article className="space-y-3" data-testid="full-sheet">
      <header className="flex flex-wrap items-center gap-4 border border-border bg-panel p-3">
        <Portrait c={c} url={url} className="size-20" />
        <div className="min-w-0 flex-1">
          <h1 className="font-head text-3xl font-bold leading-tight">{c.name}</h1>
          <p className="text-muted">
            <LevelLine c={c} />
            {(c.class_name || c.subclass) && <span className="mx-1.5 text-crimson">|</span>}
            <ClassLine c={c} />
          </p>
          <p className="text-sm text-muted">
            {[c.background, c.alignment && t(c.alignment)].filter(Boolean).join(" · ")}
            {(c.background || c.alignment) && " · "}{t("played by")} {ownerName}
          </p>
        </div>
        <span className="chip text-accent">{templateName}</span>
      </header>

      {top.length > 0 && (
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] print:grid-cols-[1.3fr_1fr]">
          {top.map((b) => <Block key={b.id} c={c} block={b} mode="full" />)}
        </div>
      )}

      <div className={`grid gap-3 ${grid}`}>
        {left.length > 0 && <div className="space-y-3">{left.map((b) => <Block key={b.id} c={c} block={b} mode="full" />)}</div>}
        {middle.length > 0 && <div className="space-y-3">{middle.map((b) => <Block key={b.id} c={c} block={b} mode="full" />)}</div>}
        {right.length > 0 && (
          <div className="border border-border bg-panel p-3">
            <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 border-b border-border print:hidden" role="tablist">
              {right.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === i}
                  onClick={() => setTab(i)}
                  className={`-mb-px border-b-2 pb-1 font-sc text-sm uppercase tracking-[0.1em] transition ${tab === i ? "border-crimson text-foreground" : "border-transparent text-muted hover:text-foreground"}`}
                >
                  {t(b.title)}
                </button>
              ))}
            </div>
            {right.map((b, i) => (
              <div key={b.id} role="tabpanel" className={`${tab === i ? "" : "hidden"} print:mb-3 print:block`}>
                <Block c={c} block={b} mode="full" bare />
              </div>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
