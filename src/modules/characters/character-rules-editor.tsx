"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { Character } from "@/lib/types";
import { SkillBar } from "@/modules/rules/bars";
import { characterBase } from "@/modules/rules/base-values";
import { handlingFor } from "@/modules/rules/weapons";
import { computeSheet, GEAR_KINDS, type Owned } from "@/modules/rules/engine";
import { newUid, normalizeGear, pieceName, SLOT_LABELS } from "@/modules/rules/gear";
import Link from "next/link";
import { ALWAYS_PRESENT, effectText, gearNeeds, PLAYER_PICKS, PLAYER_POINTS, RULE_KINDS, type RuleEntry, type RuleKind } from "@/modules/rules/types";
import { saveCharacterRules } from "./rules-actions";
import type { SheetLayout } from "./templates";

const fmt = (v: number) => String(Math.round(v * 100) / 100);

/**
 * Phone first: put points into skills (the bars fill), add and remove
 * abilities, items and the rest from the sheet's rules, and fill in the
 * sheet's own values. Numbers update while you tap; Save stores them.
 */
export function CharacterRulesEditor({
  c,
  layout,
  entries,
  icons,
  isGm = false,
}: {
  c: Character;
  layout: SheetLayout;
  entries: RuleEntry[];
  icons: Record<string, string>;
  /** The GM may put points into skills and give anything, requirements or not. */
  isGm?: boolean;
}) {
  const t = useT();
  const uid = useId();
  const router = useRouter();
  const [owned, setOwned] = useState<Owned[]>(() => normalizeGear(c.rule_owned ?? [], entries));
  const [sheetData, setSheetData] = useState<Record<string, string | number>>(c.sheet_data ?? {});
  const [addKind, setAddKind] = useState<RuleKind>("perk");
  const [query, setQuery] = useState("");
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string } | null>(null);
  const [saving, startSaving] = useTransition();

  const draft = useMemo(() => ({ ...c, sheet_data: sheetData }), [c, sheetData]);
  const result = useMemo(() => computeSheet(characterBase(draft, layout), entries, owned), [draft, layout, entries, owned]);
  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const mine = new Set(owned.map((o) => o.entryId));
  const unlocked = [...result.owned].filter((id) => !mine.has(id));
  const skills = entries.filter((e) => e.kind === "skill");
  const attributes = entries.filter((e) => e.kind === "attribute");
  // Players add perks and gear; abilities come from perks and skills. The GM may add anything.
  const kinds = RULE_KINDS.filter((k) => !ALWAYS_PRESENT.has(k.kind) && k.kind !== "status" && (isGm || PLAYER_PICKS.has(k.kind)) && entries.some((e) => e.kind === k.kind));
  const addKindShown = kinds.some((k) => k.kind === addKind) ? addKind : kinds[0]?.kind;
  const reqText = (m: { ref: string; min: number; have: number }) => `${m.ref} ${fmt(m.min)} (${fmt(m.have)})`;

  const touch = () => setMsg(null);
  const pointsOf = (id: string) => owned.find((o) => o.entryId === id)?.points ?? 0;
  function setPoints(id: string, points: number) {
    setOwned((os) => {
      const rest = os.filter((o) => o.entryId !== id);
      return points ? [...rest, { entryId: id, points }] : rest;
    });
    touch();
  }
  function setPiece(uid: string, patch: Partial<Owned>) {
    setOwned((os) => os.map((o) => (o.uid === uid ? { ...o, ...patch } : o)));
    touch();
  }
  const hasGear = owned.some((o) => GEAR_KINDS.has(byId.get(o.entryId)?.kind ?? ""));
  const handlingOf = (e: RuleEntry, o?: Owned) => handlingFor(e, result, mine.has(e.id), o ? { o, byId } : undefined);
  function add(id: string) {
    const e = byId.get(id);
    if (e && GEAR_KINDS.has(e.kind)) {
      // Gear goes into the inventory as its own piece; an item already there just counts one more.
      setOwned((os) => {
        const stack = e.kind === "item" || e.kind === "ammo" ? os.find((o) => o.entryId === id && !o.slot && !o.name && !o.fx?.length) : undefined;
        return stack ? os.map((o) => (o === stack ? { ...o, qty: (o.qty ?? 1) + 1 } : o)) : [...os, { entryId: id, uid: newUid(), where: "pack" }];
      });
    } else setOwned((os) => (os.some((o) => o.entryId === id) ? os : [...os, { entryId: id }]));
    touch();
  }
  /** Removes a perk, ability… or one piece of gear. */
  function drop(o: Owned) {
    setOwned((os) => os.filter((x) => (o.uid ? x.uid !== o.uid : x.entryId !== o.entryId)));
    touch();
  }
  function save() {
    startSaving(async () => {
      const res = await saveCharacterRules(c.campaign_id, c.id, { owned, sheetData });
      if (res.error) return setMsg({ error: res.error });
      setMsg({ ok: true });
      router.refresh();
    });
  }

  // Blocks of own values that need the player: a number or text to type in, or a bonus to pick.
  const ownBlocks = layout.blocks
    .map((b) => ({ b, rows: (b.fields ?? []).filter((f) => f.label && (!f.formula || (b.bonuses?.length ?? 0) > 0)) }))
    .filter((x) => x.rows.length > 0);
  const own = ownBlocks.flatMap((x) => x.rows);
  const texts = layout.blocks.filter((b) => b.kind === "text");
  const needle = query.trim().toLocaleLowerCase("de");
  const offer = entries.filter(
    (e) => e.kind === addKindShown && (GEAR_KINDS.has(e.kind) || (!mine.has(e.id) && !result.owned.has(e.id))) && !e.hidden &&
      (!needle || [e.name, e.short_desc, ...e.tags].join(" ").toLocaleLowerCase("de").includes(needle)),
  );
  const Icon = ({ e, size = "size-10" }: { e: RuleEntry; size?: string }) => (
    <span className={`rules-thumb relative ${size} shrink-0 border border-line/10`}>
      {e.icon_path && icons[e.icon_path] ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={icons[e.icon_path]} alt="" loading="lazy" className="absolute inset-0 size-full object-contain p-0.5" />
      ) : (
        <span className="absolute inset-0 grid place-items-center font-head text-muted">{e.name.slice(0, 1)}</span>
      )}
    </span>
  );
  const bonusText = (e: RuleEntry) => e.effects.map(effectText).join(", ");

  const pointButtons = (e: RuleEntry, p: number) => (
    <div className="flex shrink-0 items-center">
      <button type="button" className="btn-ghost size-9 p-0 text-lg" onClick={() => setPoints(e.id, p - 1)} aria-label={t("One point less for {name}", { name: e.name })}>−</button>
      <span className="w-9 text-center font-head text-lg" aria-label={t("Points")}>{p}</span>
      <button type="button" className="btn-ghost size-9 p-0 text-lg" onClick={() => setPoints(e.id, p + 1)} aria-label={t("One point more for {name}", { name: e.name })}>+</button>
    </div>
  );

  if (!entries.length && !own.length && !texts.length) {
    return <p className="text-muted">{t("This sheet has no rules entries or own values yet. The GM sets them up on the GM side.")}</p>;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-24">
      {attributes.length > 0 && (
        <section className="space-y-2 border border-border bg-panel p-3" data-testid="attribute-points">
          <h2 className="font-sc text-sm uppercase text-muted">{t("Attributes")}</h2>
          <p className="text-[0.8rem] text-muted">{t("Raise your attributes with points; your skills grow with them.")}</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {attributes.map((e) => {
              const v = result.get(e.ref || e.name);
              const mod = e.modifier ? result.get(`${e.ref || e.name} Mod`) : undefined;
              const p = pointsOf(e.id);
              return (
                <li key={e.id} className="flex items-center gap-2 border border-line/10 bg-shade/20 p-2" data-testid="attribute-row">
                  <span className="min-w-0 flex-1">
                    <b className="font-head">{e.name}</b>
                    <span className="block text-[0.8rem] text-muted">
                      {fmt(v?.value ?? 0)}
                      {mod && <span className="ml-1 text-accent">({mod.value >= 0 ? "+" : "−"}{fmt(Math.abs(mod.value))})</span>}
                      {p !== 0 && <span className="ml-1">· {t("Points")} {p > 0 ? "+" : ""}{p}</span>}
                    </span>
                  </span>
                  {pointButtons(e, p)}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {skills.length > 0 && (
        <section className="space-y-3 border border-border bg-panel p-3" data-testid="skill-points">
          <h2 className="font-sc text-sm uppercase text-muted">{t("Skills")}</h2>
          {!isGm && <p className="text-[0.8rem] text-muted">{t("Skills grow with your attributes and the perks you pick.")}</p>}
          {skills.map((e) => {
            const v = result.get(e.ref || e.name);
            const max = e.max_value ?? 20;
            const p = pointsOf(e.id);
            const reached = result.reached.get(e.id) ?? [];
            const next = e.milestones.find((m) => (v?.value ?? 0) < m.at);
            return (
              <div key={e.id} className="space-y-1" data-testid="skill-row">
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <SkillBar label={e.name} value={v?.value ?? 0} base={(v?.base ?? 0) - p} max={max} milestones={e.milestones} />
                  </div>
                  {(isGm || PLAYER_POINTS.has(e.kind)) && pointButtons(e, p)}
                </div>
                <p className="flex flex-wrap gap-x-3 text-[0.8rem] text-muted">
                  {v && v.parts.length > 0 && <span>{fmt(v.base - p)} {v.parts.map((x) => `${x.op} ${fmt(x.amount)} ${x.label === "Points" ? t("Points") : x.label}`).join(" ")}</span>}
                  {reached.length > 0 && <span className="text-good">✓ {reached.map((m) => m.title).join(", ")}</span>}
                  {next && <span>{t("Next at {n}: {title}", { n: fmt(next.at), title: next.title })}</span>}
                </p>
              </div>
            );
          })}
        </section>
      )}

      {kinds.length > 0 && (
        <section className="space-y-3 border border-border bg-panel p-3" data-testid="owned-entries">
          <h2 className="font-sc text-sm uppercase text-muted">{t("Has")}</h2>
          {hasGear && (
            <Link href={`/campaigns/${c.campaign_id}/characters/${c.id}/inventory`} className="btn-ghost w-full" data-testid="to-inventory">
              {t("Inventory & equipment")} →
            </Link>
          )}
          {owned.filter((o) => !ALWAYS_PRESENT.has(byId.get(o.entryId)?.kind ?? "skill")).length + unlocked.filter((id) => !ALWAYS_PRESENT.has(byId.get(id)?.kind ?? "skill")).length === 0 && (
            <p className="text-sm italic text-muted">{t("Nothing yet. Add something below.")}</p>
          )}
          <ul className="space-y-2">
            {[...owned.map((o) => ({ o: o as Owned | undefined, e: byId.get(o.entryId) })), ...unlocked.map((id) => ({ o: undefined as Owned | undefined, e: byId.get(id) }))]
              .filter((x): x is { o: Owned | undefined; e: RuleEntry } => !!x.e && !ALWAYS_PRESENT.has(x.e.kind))
              .map(({ o, e }) => {
                const fromStep = !o;
                const off = result.blocked.has(e.id);
                return (
                  <li key={o?.uid ?? e.id} className={`flex items-start gap-2 ${off ? "opacity-60" : ""}`} data-testid="owned-entry">
                    <Icon e={e} />
                    <span className="min-w-0 flex-1">
                      <b className="font-head">{o ? pieceName(o, e) : e.name}</b>
                      <span className="ml-2 font-sc text-[0.75rem] text-muted">{t(RULE_KINDS.find((k) => k.kind === e.kind)!.title)}</span>
                      {e.short_desc && <span className="block text-sm text-muted">{e.short_desc}</span>}
                      {e.effects.length > 0 && <span className="block font-mono text-[0.8rem] text-accent">{bonusText(e)}</span>}
                      {fromStep && <span className="block text-[0.8rem] text-good">{t("Unlocked by progress")}</span>}
                      {off && <span className="block text-[0.8rem] text-bad">{t("Not active right now")}</span>}
                      {o && GEAR_KINDS.has(e.kind) && (() => {
                        const qty = o.qty ?? 1;
                        const w = Number(String(e.data?.weight ?? 0).replace(",", ".")) || 0;
                        const h = e.kind === "weapon" ? handlingOf(e, o) : null;
                        return (
                          <>
                            <span className="mt-1 flex flex-wrap items-center gap-2 text-sm" data-testid="gear-row">
                              <span className={o.slot ? "text-good" : "text-muted"} data-testid="gear-place">{o.slot ? `${t("Equipped")}: ${t(SLOT_LABELS[o.slot])}` : t("In the inventory")}</span>
                              <input aria-label={t("How many {name}?", { name: e.name })} type="number" min={0} className="input w-16 py-1" value={qty} onChange={(ev) => setPiece(o.uid!, { qty: Math.max(0, Number(ev.target.value) || 0) })} />
                              <span className="text-muted" data-no-i18n>× {fmt(w)} = <b className="text-foreground">{fmt(w * qty)}</b></span>
                            </span>
                            {h && (h.skill || h.accuracy !== 0 || h.condition !== 0 || h.tagged.length > 0) && (
                              <span className="mt-1 block text-sm" data-testid="weapon-handling">
                                {h.skill && <>{h.skill} <b>{fmt(h.skillValue)}</b> · </>}
                                {t("Attack")} <b className="text-accent">{h.bonus >= 0 ? "+" : "−"}{fmt(Math.abs(h.bonus))}</b>
                                {h.accuracy !== 0 && h.skill && <span className="text-muted"> ({t("Accuracy")} {fmt(h.accuracy)} + {h.skill} {fmt(h.skillValue)})</span>}
                                {h.condition !== 0 && <span className="text-muted"> ({t("Condition")} {h.condition > 0 ? "+" : "−"}{fmt(Math.abs(h.condition))})</span>}
                                {h.damage !== 0 && <> · {t("Damage")} <b className="text-accent">{h.damage > 0 ? "+" : "−"}{fmt(Math.abs(h.damage))}</b></>}
                              </span>
                            )}
                            {(() => {
                              const gb = result.gearBonuses(e);
                              if (!gb.length) return null;
                              const on = result.equipped(e.id);
                              return (
                                <span className={`mt-0.5 block text-sm ${on ? "text-good" : "text-muted"}`} data-testid="gear-tag-bonus">
                                  {gb.map((b) => <span key={b.from + b.target + b.tag} className="mr-2 inline-block" data-no-i18n>🏷 {b.label}: {b.op === "-" ? "−" : b.op}{fmt(b.amount)} {b.target} <i>({b.tag})</i></span>)}
                                  {!on && <span className="block italic">{t("Only counts while equipped (not in the backpack).")}</span>}
                                </span>
                              );
                            })()}
                            {h && !h.ok && (
                              <span className={`mt-0.5 block text-sm ${o.slot ? "text-bad" : "text-muted"}`} data-testid="weapon-too-hard">
                                {t("Needs {skill} {min} to be held in the hands (has {have}).", { skill: h.skill, min: fmt(h.min), have: fmt(h.skillValue) })}
                              </span>
                            )}
                            {gearNeeds(e, result).length > 0 && (
                              <span className={`mt-0.5 block text-sm ${o.slot ? "text-bad" : "text-muted"}`} data-testid="gear-needs">
                                {t("Needs {list} to be equipped.", { list: gearNeeds(e, result).map((m) => t("{ref} {min} (has {have})", { ref: m.ref, min: fmt(m.min), have: fmt(m.have) })).join(", ") })}
                              </span>
                            )}
                          </>
                        );
                      })()}
                    </span>
                    {o && (
                      <button type="button" className="btn-ghost btn-danger px-2 py-0.5 text-sm" onClick={() => drop(o)} aria-label={t("Remove {name}", { name: e.name })}>×</button>
                    )}
                  </li>
                );
              })}
          </ul>

          <div className="space-y-2 border-t border-line/10 pt-3">
            <p className="label">{t("Add")}</p>
            <div className="flex flex-wrap gap-1">
              {kinds.map((k) => (
                <button key={k.kind} type="button" onClick={() => setAddKind(k.kind)} className={`chip cursor-pointer font-sc ${addKindShown === k.kind ? "border-crimson bg-crimson text-on-accent" : "hover:border-crimson"}`}>
                  {t(k.plural)}
                </button>
              ))}
            </div>
            <label htmlFor={`${uid}-q`} className="sr-only">{t("Search")}</label>
            <input id={`${uid}-q`} className="input py-1.5" placeholder={t("Search")} value={query} onChange={(e) => setQuery(e.target.value)} />
            <ul className="max-h-80 space-y-1 overflow-auto">
              {offer.length === 0 && <li className="text-sm text-muted">{t("Nothing matches.")}</li>}
              {offer.map((e) => {
                const check = result.meets(e);
                const locked = !check.ok && !isGm;
                return (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => add(e.id)}
                      disabled={locked}
                      className={`flex w-full items-start gap-2 border border-transparent p-1.5 text-left ${locked ? "cursor-not-allowed opacity-60" : "hover:border-crimson"}`}
                      data-testid="offer-entry"
                    >
                      <Icon e={e} size="size-9" />
                      <span className="min-w-0 flex-1">
                        <b className="font-head">{e.name}</b>
                        {e.short_desc && <span className="block truncate text-sm text-muted">{e.short_desc}</span>}
                        {e.reqs.length > 0 && (
                          <span className={`block text-[0.8rem] ${check.ok ? "text-good" : "text-bad"}`} data-testid="offer-reqs">
                            {check.ok
                              ? `✓ ${t("Needs")}: ${e.reqs.map((r) => `${r.ref} ${fmt(r.min)}`).join(", ")}`
                              : `${t("Still needs")}: ${check.missing.map(reqText).join(", ")}${isGm ? ` · ${t("you can give it anyway as GM")}` : ""}`}
                          </span>
                        )}
                        {e.requires && <span className="block font-mono text-[0.75rem] text-muted">{t("Only while")}: {e.requires}</span>}
                      </span>
                      <span className="shrink-0 text-xl text-accent" aria-hidden>{locked ? "🔒" : "＋"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}

      {(own.length > 0 || texts.length > 0) && (
        <section className="space-y-3 border border-border bg-panel p-3" data-testid="own-values">
          <h2 className="font-sc text-sm uppercase text-muted">{t("Own values")}</h2>
          {ownBlocks.map(({ b, rows }) => (
            <div key={b.id} className="space-y-1.5" data-testid="own-block">
              {ownBlocks.length > 1 && <p className="label">{t(b.title)}</p>}
              <div className={b.bonuses?.length ? "space-y-1.5" : "grid grid-cols-2 gap-2"}>
                {rows.map((f) => {
                  const v = f.type === "number" ? result.get(f.label) : undefined;
                  const mod = b.mod ? result.get(`${f.label} Mod`) : undefined;
                  const input = !f.formula && (
                    <input
                      id={`${uid}-${f.id}`}
                      className="input py-1.5"
                      inputMode={f.type === "number" ? "decimal" : undefined}
                      placeholder={f.base !== undefined ? String(f.base) : undefined}
                      value={String(sheetData[f.id] ?? "")}
                      onChange={(e) => { setSheetData((d) => ({ ...d, [f.id]: e.target.value })); touch(); }}
                    />
                  );
                  if (!b.bonuses?.length) {
                    return (
                      <div key={f.id}>
                        <label className="label" htmlFor={`${uid}-${f.id}`}>
                          {f.label}
                          {mod && <span className="ml-1 normal-case text-accent">({mod.value >= 0 ? "+" : ""}{fmt(mod.value)})</span>}
                        </label>
                        {input}
                      </div>
                    );
                  }
                  return (
                    <div key={f.id} className="flex flex-wrap items-center gap-2 border-b border-line/10 pb-1.5">
                      <label className="min-w-0 flex-1 font-head" htmlFor={f.formula ? `${uid}-${f.id}-b` : `${uid}-${f.id}`}>{f.label}</label>
                      {input && <span className="w-20">{input}</span>}
                      <select
                        id={`${uid}-${f.id}-b`}
                        className="input w-auto py-1"
                        aria-label={t("Bonus for {name}", { name: f.label })}
                        value={String(sheetData[`${f.id}.bonus`] ?? "")}
                        onChange={(e) => { setSheetData((d) => ({ ...d, [`${f.id}.bonus`]: e.target.value })); touch(); }}
                      >
                        <option value="">{t("No bonus")}</option>
                        {b.bonuses.map((x) => <option key={x.id} value={x.id}>{x.name} {x.op === "*" ? "×" : x.op}{fmt(x.value)}</option>)}
                      </select>
                      {v && <b className="w-10 text-right font-head text-lg" data-testid="own-value">{fmt(v.value)}</b>}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          {texts.map((b) => (
            <div key={b.id}>
              <label className="label" htmlFor={`${uid}-${b.id}`}>{t(b.title)}</label>
              <textarea id={`${uid}-${b.id}`} className="input min-h-24" value={String(sheetData[b.id] ?? "")} maxLength={5000} onChange={(e) => { setSheetData((d) => ({ ...d, [b.id]: e.target.value })); touch(); }} />
            </div>
          ))}
        </section>
      )}

      {result.problems.length > 0 && (
        <p className="text-sm text-bad">{t("Problems in the rules")}: {result.problems.slice(0, 3).join(" · ")}</p>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-panel-2/95 p-3 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <button type="button" className="btn" onClick={save} disabled={saving}>{saving ? t("Saving…") : t("Save")}</button>
          {msg?.ok && <span className="text-sm text-good">{t("Saved.")}</span>}
          {msg?.error && <span className="text-sm text-bad">{msg.error}</span>}
        </div>
      </div>
    </div>
  );
}
