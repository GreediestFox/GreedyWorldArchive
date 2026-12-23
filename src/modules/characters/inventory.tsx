"use client";

// The character's equipment and inventory: inventory boxes on the left,
// the body with its slots on the right (stacked on a phone, body first).
// Tapping a piece opens its card: effects, durability, amount, weight and
// what can be done with it. Every change is saved straight away.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { Character } from "@/lib/types";
import { characterBase } from "@/modules/rules/base-values";
import { computeSheet } from "@/modules/rules/engine";
import {
  durabilityOf, GEAR_KINDS, gearWeight, inventoryBoxes, isModEntry, loadOf, MOD_LABELS, MOD_SLOTS,
  newUid, normalizeGear, pieceEffects, pieceName, pieceWeight, placeOf, SLOT_LABELS, slotsFor, twoHanded,
  type EquipSlot, type Owned,
} from "@/modules/rules/gear";
import { CHOICE_LABELS, effectText, gearNeeds, RULE_KINDS, type RuleEntry } from "@/modules/rules/types";
import { handlingFor } from "@/modules/rules/weapons";
import { ConditionLine } from "@/modules/rules/condition-ui";
import { gunCondition, isBallistic, magazineSize } from "@/modules/rules/ammo";
import { factionOf, seenAs } from "@/modules/rules/factions";
import { FactionSymbol, Glyph, ItemTile, SeenAs, StatusIcons, WeightBar, type FactionMark } from "./gear-ui";
import { giveGear, saveCharacterRules } from "./rules-actions";
import { gearStatuses } from "./statuses";
import type { SheetLayout } from "./templates";

const fmt = (v: number) => String(Math.round(v * 100) / 100);
const GLYPH_OF: Record<EquipSlot, string> = { head: "head", body: "body", outfit: "outfit", back: "back", hand_r: "hand", hand_l: "hand" };
const LEFT: EquipSlot[] = ["head", "body"];
const RIGHT: EquipSlot[] = ["outfit", "back"];

type Open = { kind: "piece"; uid: string } | { kind: "slot"; slot: EquipSlot } | null;

export function Inventory({
  c,
  layout,
  entries,
  icons,
  canEdit,
  isGm,
  base,
  others = [],
}: {
  c: Character;
  layout: SheetLayout;
  entries: RuleEntry[];
  icons: Record<string, string>;
  canEdit: boolean;
  isGm: boolean;
  /** Link to the character, e.g. /campaigns/x/characters/y. */
  base: string;
  /** Other characters of the campaign, for "Give to…". */
  others?: { id: string; name: string; player: string }[];
}) {
  const t = useT();
  const router = useRouter();
  const [owned, setOwned] = useState<Owned[]>(() => normalizeGear(c.rule_owned ?? [], entries));
  const [open, setOpen] = useState<Open>(null);
  const [sure, setSure] = useState(false);
  const [giving, setGiving] = useState<{ to: string; amount: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const result = useMemo(() => computeSheet(characterBase(c, layout), entries, owned), [c, layout, entries, owned]);
  const get = (n: string) => result.get(n)?.value;
  const pieces = owned.filter((o) => GEAR_KINDS.has(byId.get(o.entryId)?.kind ?? "") && o.uid);
  const inSlot = new Map<EquipSlot, Owned>();
  for (const o of pieces) if (o.slot) inSlot.set(o.slot, o);
  const pack = pieces.filter((o) => !o.slot);
  const boxes = inventoryBoxes(get, owned, entries);
  const load = loadOf(get, gearWeight(entries, owned).all);
  const statuses = gearStatuses(t, { get, owned, entries, result, load, boxes: boxes.total, packCount: pack.length });
  const iconOf = (e: RuleEntry | undefined) => (e?.icon_path ? icons[e.icon_path] ?? null : null);
  const pctOf = (o: Owned) => durabilityOf(o, byId.get(o.entryId))?.pct ?? null;
  // The faction flag a piece carries, and who the character is taken for.
  const markOf = (f: RuleEntry | undefined): FactionMark | null => (f ? { name: f.name, icon: iconOf(f) } : null);
  const flagOf = (e: RuleEntry | undefined) => markOf(factionOf(e, entries));
  const taken = seenAs(owned, entries).map((x) => ({ mark: markOf(x.faction)!, pieces: x.pieces }));

  function commit(next: Owned[]) {
    const prev = owned;
    const fixed = normalizeGear(next, entries);
    setOwned(fixed);
    setMsg(null);
    startSaving(async () => {
      const res = await saveCharacterRules(c.campaign_id, c.id, { owned: fixed, sheetData: c.sheet_data ?? {} });
      if (res.error) {
        setOwned(prev);
        setMsg(res.error);
        return;
      }
      router.refresh();
    });
  }
  const close = () => { setOpen(null); setSure(false); setGiving(null); };

  function give(uid: string) {
    if (!giving?.to) return;
    const amount = giving.amount.trim() === "" ? null : Number(giving.amount.replace(",", "."));
    setMsg(null);
    startSaving(async () => {
      const res = await giveGear(c.campaign_id, c.id, giving.to, uid, amount);
      if (res.error) { setMsg(res.error); return; }
      const o = owned.find((x) => x.uid === uid);
      const have = o?.qty ?? 1;
      const n = amount === null ? have : Math.min(have, amount);
      setOwned((os) => (n >= have ? os.filter((x) => x.uid !== uid) : os.map((x) => (x.uid === uid ? { ...x, qty: have - n } : x))));
      close();
      router.refresh();
    });
  }

  /** Puts a piece into a body slot; what was there goes back into the inventory. One of a stack is split off. */
  function equip(uid: string, slot?: EquipSlot) {
    const o = owned.find((x) => x.uid === uid);
    const e = o && byId.get(o.entryId);
    if (!o || !e) return;
    const fits = slotsFor(e);
    const target = slot && fits.includes(slot) ? slot : fits.find((s) => !inSlot.has(s) && !(s === "hand_l" && twoHanded(byId.get(inSlot.get("hand_r")?.entryId ?? "")))) ?? fits[0];
    if (!target) return;
    const freeing = new Set<EquipSlot>([target]);
    if (twoHanded(e)) freeing.add("hand_l");
    if (target === "hand_l" && twoHanded(byId.get(inSlot.get("hand_r")?.entryId ?? ""))) freeing.add("hand_r");
    let next = owned.map((x): Owned => (x.slot && freeing.has(x.slot) ? { ...x, slot: undefined, where: "pack" } : x));
    const qty = o.qty ?? 1;
    if (qty > 1) {
      next = next.map((x) => (x.uid === uid ? { ...x, qty: qty - 1 } : x));
      next.push({ entryId: o.entryId, uid: newUid(), slot: target, where: placeOf(target) });
    } else next = next.map((x) => (x.uid === uid ? { ...x, slot: target, where: placeOf(target) } : x));
    commit(next);
    close();
  }
  function unequip(uid: string) {
    commit(owned.map((x) => (x.uid === uid ? { ...x, slot: undefined, where: "pack" } : x)));
    close();
  }
  function use(uid: string) {
    const o = owned.find((x) => x.uid === uid);
    if (!o) return;
    const qty = (o.qty ?? 1) - 1;
    commit(qty > 0 ? owned.map((x) => (x.uid === uid ? { ...x, qty } : x)) : owned.filter((x) => x.uid !== uid));
    if (qty <= 0) close();
  }
  function drop(uid: string) {
    if (!sure) return setSure(true);
    commit(owned.filter((x) => x.uid !== uid));
    close();
  }

  const openPiece = open?.kind === "piece" ? pieces.find((o) => o.uid === open.uid) : undefined;

  const slotView = (slot: EquipSlot, wide?: boolean) => {
    const o = inSlot.get(slot);
    const e = o ? byId.get(o.entryId) : undefined;
    // The left hand under a two-handed weapon.
    const blocked = slot === "hand_l" && twoHanded(byId.get(inSlot.get("hand_r")?.entryId ?? ""));
    const label = t(SLOT_LABELS[slot]);
    if (blocked) {
      return (
        <div className={`grid ${wide ? "h-20 w-full" : "size-16"} place-items-center border border-dashed border-line/20 bg-shade/20 text-center text-[0.7rem] text-muted`} data-testid="slot-blocked">
          {t("Both hands")}
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={() => (o ? setOpen({ kind: "piece", uid: o.uid! }) : canEdit && setOpen({ kind: "slot", slot }))}
        className={`group relative flex ${wide ? "h-20 w-full" : "size-16"} items-center justify-center border ${o ? "border-crimson/70 bg-panel" : "border-line/20 bg-shade/30"} hover:border-accent`}
        title={o ? pieceName(o, e) : label}
        aria-label={o ? `${label}: ${pieceName(o, e)}` : label}
        data-testid={`slot-${slot}`}
      >
        {o && e ? (
          <ItemTile name={pieceName(o, e)} faction={flagOf(e)} icon={iconOf(e)} pct={pctOf(o)} size={wide ? "h-full w-full pt-3" : "size-full"} />
        ) : (
          <span className="flex flex-col items-center text-muted/60 group-hover:text-accent">
            <Glyph name={GLYPH_OF[slot]} className="size-7" />
            <span className="font-sc text-[0.6rem] ">{label}</span>
          </span>
        )}
        {o && wide && slot === "hand_r" && twoHanded(e) && (
          <span className="absolute top-0 left-0 bg-shade/80 px-1 font-sc text-[0.65rem] text-muted">{t("Two-handed")}</span>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-4" data-testid="inventory-page">
      {statuses.length > 0 && <StatusIcons list={statuses} />}
      {msg && <p className="text-sm text-bad" role="alert">{msg}</p>}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto]">
        {/* Inventory boxes (left on a big screen, under the body on a phone). */}
        <section className="order-2 space-y-3 border border-border bg-panel p-3 lg:order-1" data-testid="inventory-boxes">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-sc text-sm uppercase text-muted">{t("Inventory")}</h2>
            <span className={`font-sc text-[0.85rem] ${pack.length > boxes.total ? "text-bad" : "text-muted"}`} data-testid="box-count" title={t("(Strength + Condition) / 2 = {n}; backpack +{extra}", { n: fmt(boxes.avg), extra: boxes.extra })}>
              {pack.length} / {boxes.total} {t("boxes")}
            </span>
          </div>
          <WeightBar weight={load.weight} max={load.max} over={load.over} />
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-1.5">
            {Array.from({ length: Math.max(boxes.total, pack.length) }, (_, i) => {
              const o = pack[i];
              const e = o ? byId.get(o.entryId) : undefined;
              const over = i >= boxes.total;
              return (
                <li key={o?.uid ?? `empty-${i}`} className="aspect-square">
                  {o && e ? (
                    <button
                      type="button"
                      onClick={() => setOpen({ kind: "piece", uid: o.uid! })}
                      className={`block size-full border ${over ? "border-bad" : "border-line/25"} bg-panel-2 hover:border-accent`}
                      title={pieceName(o, e)}
                      aria-label={pieceName(o, e)}
                      data-testid="inventory-item"
                    >
                      <ItemTile name={pieceName(o, e)} faction={flagOf(e)} icon={iconOf(e)} pct={pctOf(o)} qty={o.qty ?? 1} size="size-full" />
                    </button>
                  ) : (
                    <span className="block size-full border border-line/10 bg-shade/30" data-testid="inventory-empty" />
                  )}
                </li>
              );
            })}
          </ul>
          {pack.length > boxes.total && <p className="text-sm text-bad">{t("Not enough boxes: {n} too many.", { n: pack.length - boxes.total })}</p>}
          {canEdit && (
            <Link href={`${base}/rules`} className="btn-ghost inline-flex text-sm">{t("Add items on Skills & items")}</Link>
          )}
        </section>

        {/* The body with its slots. */}
        <section className="order-1 border border-border bg-panel p-3 lg:order-2" data-testid="paperdoll">
          <h2 className="mb-2 font-sc text-sm uppercase text-muted">{t("Equipment")}</h2>
          <div className="mx-auto grid w-fit grid-cols-[4rem_9rem_4rem] gap-x-3 gap-y-2">
            <div className="flex flex-col gap-2">{LEFT.map((s) => <div key={s}>{slotView(s)}</div>)}</div>
            <svg viewBox="0 0 100 220" className="h-full max-h-[17.5rem] w-full text-line/25" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
              <circle cx="50" cy="24" r="15" />
              <path d="M50 39v8M30 52l20-5 20 5 6 52-8 2-6-40v54H38V66l-6 40-8-2z" />
              <path d="M38 120l-3 90h12l3-70 3 70h12l-3-90" />
            </svg>
            <div className="flex flex-col gap-2">{RIGHT.map((s) => <div key={s}>{slotView(s)}</div>)}</div>
            <div className="col-span-3 grid grid-cols-2 gap-2">
              {slotView("hand_r", true)}
              {slotView("hand_l", true)}
            </div>
          </div>
          {taken.length > 0 && <div className="mt-3 border-t border-line/10 pt-2"><SeenAs list={taken} /></div>}
        </section>
      </div>

      {saving && <p className="text-sm text-muted">{t("Saving…")}</p>}

      {open?.kind === "slot" && (
        <Dialog onClose={close} title={t("Equip: {slot}", { slot: t(SLOT_LABELS[open.slot]) })}>
          {(() => {
            const fit = pack.filter((o) => slotsFor(byId.get(o.entryId)).includes(open.slot) || (open.slot === "hand_r" && slotsFor(byId.get(o.entryId)).includes("hand_r")));
            if (!fit.length) return <p className="text-sm text-muted">{t("Nothing in the inventory fits here.")}</p>;
            return (
              <ul className="space-y-1">
                {fit.map((o) => {
                  const e = byId.get(o.entryId)!;
                  const miss = gearNeeds(e, result);
                  return (
                    <li key={o.uid}>
                      <button type="button" className="flex w-full items-center gap-2 border border-transparent p-1 text-left hover:border-crimson disabled:opacity-50" onClick={() => equip(o.uid!, open.slot)} disabled={miss.length > 0 && !isGm} title={miss.length ? t("Needs {list}", { list: miss.map((m) => `${m.ref} ${m.min}`).join(", ") }) : undefined} data-testid="equip-choice">
                        <ItemTile name={pieceName(o, e)} faction={flagOf(e)} icon={iconOf(e)} pct={pctOf(o)} size="size-10" />
                        <span className="font-head">{pieceName(o, e)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            );
          })()}
        </Dialog>
      )}

      {openPiece && (() => {
        const o = openPiece;
        const e = byId.get(o.entryId)!;
        const d = durabilityOf(o, e);
        const fx = [...e.effects.map((x) => ({ effect: x, from: e.name })), ...pieceEffects(o, byId)];
        const h = e.kind === "weapon" ? handlingFor(e, result, true, { o, byId }) : null;
        const miss = gearNeeds(e, result);
        const kindTitle = RULE_KINDS.find((k) => k.kind === e.kind)?.title ?? e.kind;
        const slotWord = e.kind === "weapon" ? CHOICE_LABELS[twoHanded(e) ? "2" : "1"] : e.data?.slot ? CHOICE_LABELS[String(e.data.slot)] : "";
        return (
          <Dialog onClose={close} title={pieceName(o, e)}>
            <div className="flex gap-3">
              <ItemTile name={pieceName(o, e)} faction={flagOf(e)} icon={iconOf(e)} pct={d?.pct ?? null} size="size-24" />
              <div className="min-w-0 flex-1 space-y-0.5 text-sm">
                <p className="font-sc text-muted">{t(kindTitle)}{slotWord ? ` · ${t(slotWord)}` : ""}{o.name && o.name !== e.name ? ` · ${e.name}` : ""}</p>
                {e.short_desc && <p>{e.short_desc}</p>}
                <dl className="grid grid-cols-[auto_1fr] gap-x-3" data-testid="piece-facts">
                  <dt className="text-muted">{t("Amount")}</dt><dd data-no-i18n>{fmt(o.qty ?? 1)}</dd>
                  <dt className="text-muted">{t("Weight")}</dt><dd data-no-i18n>{fmt(pieceWeight(o, byId))} kg</dd>
                  {flagOf(e) && <><dt className="text-muted">{t("Faction")}</dt><dd className="flex items-center gap-1.5" data-testid="piece-faction"><FactionSymbol mark={flagOf(e)!} className="size-5" /><span data-no-i18n>{flagOf(e)!.name}</span></dd></>}
                  {d && <><dt className="text-muted">{t("Durability")}</dt><dd data-no-i18n>{fmt(d.now)} / {fmt(d.max)} ({d.pct} %)</dd></>}
                  {gunCondition(o, e) && <><dt className="text-muted">{t("Condition")}</dt><dd><ConditionLine c={gunCondition(o, e)!} /></dd></>}
                  {isBallistic(e) && <><dt className="text-muted">{t("Magazine")}</dt><dd data-no-i18n data-testid="piece-magazine">{o.mag ? `${byId.get(o.mag.entryId)?.name ?? "?"} · ${o.mag.n}${magazineSize(e) ? ` / ${magazineSize(e)}` : ""}` : t("empty")}</dd></>}
                  {e.kind === "ammo" && e.data?.caliber && <><dt className="text-muted">{t("Calibre")}</dt><dd data-no-i18n>{String(e.data.caliber)}</dd></>}
                  {e.data?.damage && !isBallistic(e) && <><dt className="text-muted">{t("Damage")}</dt><dd data-no-i18n>{String(e.data.damage)}{h && h.damage ? ` ${h.damage > 0 ? "+" : "−"}${fmt(Math.abs(h.damage))}` : ""}</dd></>}
                  {h && <><dt className="text-muted">{t("Attack")}</dt><dd data-no-i18n>{h.bonus >= 0 ? "+" : "−"}{fmt(Math.abs(h.bonus))}</dd></>}
                </dl>
              </div>
            </div>
            {fx.length > 0 && (
              <div data-testid="piece-effects">
                <p className="label">{t("Effects")}</p>
                <ul className="space-y-0.5 font-mono text-[0.8rem] text-accent">
                  {fx.map((x, i) => <li key={i} data-no-i18n>{effectText(x.effect)} <span className="font-body text-muted">({x.from})</span></li>)}
                </ul>
              </div>
            )}
            {e.kind === "weapon" && o.mods && Object.keys(o.mods).length > 0 && (
              <p className="text-sm" data-testid="piece-mods">
                {MOD_SLOTS.filter((s) => o.mods?.[s]).map((s) => `${t(MOD_LABELS[s])}: ${byId.get(o.mods![s]!.entryId)?.name ?? "?"}`).join(" · ")}
              </p>
            )}
            {h && !h.ok && <p className="text-sm text-bad">{t("Needs {skill} {min} to be held in the hands (has {have}).", { skill: h.skill, min: fmt(h.min), have: fmt(h.skillValue) })}</p>}
            {miss.length > 0 && (
              <p className={`text-sm ${o.slot ? "text-bad" : "text-muted"}`} data-testid="piece-needs">
                {t("Needs {list} to be equipped.", { list: miss.map((m) => t("{ref} {min} (has {have})", { ref: m.ref, min: fmt(m.min), have: fmt(m.have) })).join(", ") })}
              </p>
            )}
            {canEdit && (
              <div className="flex flex-wrap gap-2 border-t border-line/10 pt-3">
                {o.slot ? (
                  <button type="button" className="btn-ghost" onClick={() => unequip(o.uid!)} data-testid="act-unequip">{t("Unequip")}</button>
                ) : slotsFor(e).length > 0 ? (
                  <button type="button" className="btn-ghost" onClick={() => equip(o.uid!)} disabled={((!!h && !h.ok) || miss.length > 0) && !isGm} data-testid="act-equip">{t("Equip")}</button>
                ) : null}
                {e.kind === "item" && !isModEntry(e) && (
                  <button type="button" className="btn-ghost" onClick={() => use(o.uid!)} data-testid="act-use">{t("Use")}</button>
                )}
                {e.kind === "weapon" && (
                  <Link href={`${base}/inventory/${o.uid}`} className="btn-ghost" data-testid="act-modify">{isBallistic(e) ? t("Modify / reload") : t("Modify")}</Link>
                )}
                {isGm && e.kind !== "weapon" && (
                  <Link href={`${base}/inventory/${o.uid}`} className="btn-ghost" data-testid="act-edit">{t("Edit piece")}</Link>
                )}
                {others.length > 0 && (
                  <button type="button" className="btn-ghost" onClick={() => setGiving(giving ? null : { to: "", amount: "" })} aria-expanded={!!giving} data-testid="act-give">{t("Give to…")}</button>
                )}
                <button type="button" className={`btn-ghost ${sure ? "border-bad text-bad" : ""}`} onClick={() => drop(o.uid!)} data-testid="act-drop">{sure ? t("Really drop?") : t("Drop")}</button>
              </div>
            )}
            {canEdit && giving && (
              <div className="space-y-2 border border-line/15 p-2" data-testid="give-panel">
                <label className="label" htmlFor="give-to">{t("Give to")}</label>
                <select id="give-to" className="input py-1.5" value={giving.to} onChange={(ev) => setGiving({ ...giving, to: ev.target.value })}>
                  <option value="">{t("Pick a character")}</option>
                  {others.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.player})</option>)}
                </select>
                {(o.qty ?? 1) > 1 && (
                  <input aria-label={t("How many?")} className="input py-1.5" inputMode="decimal" placeholder={t("All ({n})", { n: fmt(o.qty ?? 1) })} value={giving.amount} onChange={(ev) => setGiving({ ...giving, amount: ev.target.value })} />
                )}
                <button type="button" className="btn w-full" disabled={!giving.to || saving} onClick={() => give(o.uid!)} data-testid="give-confirm">{t("Give")}</button>
              </div>
            )}
          </Dialog>
        );
      })()}
    </div>
  );
}

/** A small card over the page; closes on the backdrop, × or Escape. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const t = useT();
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-shade/60 p-2 sm:items-center" onClick={onClose} onKeyDown={(e) => e.key === "Escape" && onClose()} role="presentation">
      <div role="dialog" aria-modal="true" aria-label={title} className="max-h-[90vh] w-full max-w-md space-y-3 overflow-auto border border-crimson/60 bg-panel p-4 shadow-[0_20px_60px_-20px_var(--glow)]" onClick={(e) => e.stopPropagation()} data-testid="piece-dialog">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-head text-xl font-bold leading-tight">{title}</h2>
          <button type="button" className="btn-ghost px-2 py-0" onClick={onClose} aria-label={t("Close")} autoFocus>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

