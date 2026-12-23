"use client";

// One piece of gear on its own page. Weapons: the mod board with four slots
// (Scope, Muzzle, Grip, Ammo) around the weapon; fitting a mod takes it out
// of the inventory, taking it off puts it back. GM: the piece's own name,
// durability and extra effects (any weapon, armour, clothing or item).

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { Character } from "@/lib/types";
import { characterBase } from "@/modules/rules/base-values";
import { computeSheet } from "@/modules/rules/engine";
import {
  durabilityOf, entrySlot, MOD_LABELS, newUid, normalizeGear, pieceEffects, pieceName, pieceWeight, twoHanded,
  type ModSlot, type Owned,
} from "@/modules/rules/gear";
import { CHOICE_LABELS, effectText, newId, RULE_KINDS, type RuleEffect, type RuleEntry } from "@/modules/rules/types";
import { handlingFor } from "@/modules/rules/weapons";
import { ammoFits, ammoInPack, calibers, gunCondition, isBallistic, magazineSize, reload, spend, unload } from "@/modules/rules/ammo";
import { ConditionLine } from "@/modules/rules/condition-ui";
import { DurabilityBar, Glyph, ItemTile } from "./gear-ui";
import { Dialog } from "./inventory";
import { saveCharacterRules } from "./rules-actions";
import type { SheetLayout } from "./templates";

const fmt = (v: number) => String(Math.round(v * 100) / 100);
const signed = (v: number) => `${v >= 0 ? "+" : "−"}${fmt(Math.abs(v))}`;

export function PieceEditor({
  c,
  layout,
  entries,
  icons,
  uid,
  canEdit,
  isGm,
  base,
}: {
  c: Character;
  layout: SheetLayout;
  entries: RuleEntry[];
  icons: Record<string, string>;
  uid: string;
  canEdit: boolean;
  isGm: boolean;
  base: string;
}) {
  const t = useT();
  const id = useId();
  const router = useRouter();
  const [owned, setOwned] = useState<Owned[]>(() => normalizeGear(c.rule_owned ?? [], entries));
  const [pick, setPick] = useState<ModSlot | null>(null);
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string } | null>(null);
  const [saving, startSaving] = useTransition();
  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const result = useMemo(() => computeSheet(characterBase(c, layout), entries, owned), [c, layout, entries, owned]);
  const piece = owned.find((o) => o.uid === uid);
  const e = piece ? byId.get(piece.entryId) : undefined;
  // GM fields in a draft until Save.
  const [draft, setDraft] = useState(() => ({
    name: piece?.name ?? "",
    dur: piece?.dur !== undefined ? String(piece.dur) : "",
    durMax: piece?.durMax !== undefined ? String(piece.durMax) : "",
    fx: piece?.fx ?? ([] as RuleEffect[]),
  }));
  if (!piece || !e) return <p className="text-muted">{t("This piece is not in the inventory any more.")}</p>;
  const iconOf = (x: RuleEntry | undefined) => (x?.icon_path ? icons[x.icon_path] ?? null : null);

  function commit(next: Owned[]) {
    const prev = owned;
    const fixed = normalizeGear(next, entries);
    setOwned(fixed);
    setMsg(null);
    startSaving(async () => {
      const res = await saveCharacterRules(c.campaign_id, c.id, { owned: fixed, sheetData: c.sheet_data ?? {} });
      if (res.error) { setOwned(prev); setMsg({ error: res.error }); return; }
      setMsg({ ok: true });
      router.refresh();
    });
  }

  /** Fits a mod from the inventory (one of a stack is split off); a mod already there goes back. */
  function fit(slot: ModSlot, modUid: string) {
    const m = owned.find((o) => o.uid === modUid);
    if (!m) return;
    let next = owned.slice();
    const old = piece!.mods?.[slot];
    if (old) next.push({ entryId: old.entryId, uid: newUid(), where: "pack", ...(old.dur !== undefined ? { dur: old.dur } : {}) });
    const qty = m.qty ?? 1;
    next = qty > 1 ? next.map((o) => (o.uid === modUid ? { ...o, qty: qty - 1 } : o)) : next.filter((o) => o.uid !== modUid);
    const fitted = { entryId: m.entryId, uid: qty > 1 ? newUid() : m.uid!, ...(m.dur !== undefined ? { dur: m.dur } : {}) };
    next = next.map((o) => (o.uid === uid ? { ...o, mods: { ...o.mods, [slot]: fitted } } : o));
    commit(next);
    setPick(null);
  }
  function takeOff(slot: ModSlot) {
    const old = piece!.mods?.[slot];
    if (!old) return;
    const next = owned.map((o) => {
      if (o.uid !== uid) return o;
      const mods = { ...o.mods };
      delete mods[slot];
      return { ...o, mods };
    });
    next.push({ entryId: old.entryId, uid: newUid(), where: "pack", ...(old.dur !== undefined ? { dur: old.dur } : {}) });
    commit(next);
    setPick(null);
  }
  function saveGm() {
    const num = (v: string) => (v.trim() === "" ? undefined : Math.max(0, Number(v.replace(",", ".")) || 0));
    commit(owned.map((o) => {
      if (o.uid !== uid) return o;
      const out: Owned = { ...o, name: draft.name.trim() || undefined, dur: num(draft.dur), durMax: num(draft.durMax), fx: draft.fx.filter((f) => f.target.trim()) };
      if (!out.name) delete out.name;
      if (out.dur === undefined) delete out.dur;
      if (out.durMax === undefined) delete out.durMax;
      if (!out.fx?.length) delete out.fx;
      return out;
    }));
  }

  const gun = isBallistic(e);
  const mag = piece.mag;
  const magAmmo = mag ? byId.get(mag.entryId) : undefined;
  const cap = magazineSize(e);
  /** Ammunition in the inventory this gun can load, one line per entry. */
  const loadable = gun
    ? [...new Set(owned.filter((o) => !o.slot && ammoFits(e, byId.get(o.entryId))).map((o) => o.entryId))].map((aid) => ({ entry: byId.get(aid)!, n: ammoInPack(owned, aid) }))
    : [];
  function doReload(ammoId: string) {
    const r = reload(owned, uid, ammoId, byId);
    if (r.error) { setMsg({ error: r.error === "fit" ? t("This ammunition does not fit this gun.") : t("No rounds of it in the inventory.") }); return; }
    commit(r.owned);
  }

  const d = durabilityOf(piece, e);
  const cond = gunCondition(piece, e);
  const isWeapon = e.kind === "weapon";
  const h = isWeapon ? handlingFor(e, result, true, { o: piece, byId }) : null;
  const bare = isWeapon ? handlingFor(e, result, true, { o: { ...piece, mods: {}, fx: [] }, byId }) : null;
  const kindTitle = RULE_KINDS.find((k) => k.kind === e.kind)?.title ?? e.kind;
  const fx = pieceEffects(piece, byId);
  const packMods = (slot: ModSlot) => owned.filter((o) => !o.slot && o.uid && entrySlot(byId.get(o.entryId)) === slot);

  const magButton = () => (
    <button
      type="button"
      disabled={!canEdit}
      onClick={() => setPick("ammo")}
      className={`group flex w-28 flex-col items-center gap-1 border p-2 ${magAmmo ? "border-crimson/70 bg-panel" : "border-dashed border-line/25 bg-shade/30"} hover:border-accent`}
      data-testid="magazine"
    >
      {magAmmo ? (
        <ItemTile name={magAmmo.name} icon={iconOf(magAmmo)} pct={null} size="size-14" />
      ) : (
        <span className="grid size-14 place-items-center text-muted/60 group-hover:text-accent"><Glyph name="ammo" className="size-8" /></span>
      )}
      <span className="font-sc text-[0.75rem] text-muted">{t("Magazine")}</span>
      <span className={`w-full truncate text-center font-head text-[0.95rem] ${mag && mag.n === 0 ? "text-bad" : ""}`} data-testid="magazine-count" data-no-i18n>
        {mag ? `${mag.n}${cap ? ` / ${cap}` : ""}` : t("empty")}
      </span>
      <span className="w-full truncate text-center text-[0.75rem] text-muted">{magAmmo ? magAmmo.name : calibers(e).join(" / ")}</span>
    </button>
  );

  const modButton = (slot: ModSlot) => {
    if (slot === "ammo" && gun) return magButton();
    const m = piece.mods?.[slot];
    const me = m ? byId.get(m.entryId) : undefined;
    return (
      <button
        type="button"
        disabled={!canEdit}
        onClick={() => setPick(slot)}
        className={`group flex w-28 flex-col items-center gap-1 border p-2 ${me ? "border-crimson/70 bg-panel" : "border-dashed border-line/25 bg-shade/30"} hover:border-accent`}
        data-testid={`mod-${slot}`}
      >
        {me ? (
          <ItemTile name={me.name} icon={iconOf(me)} pct={durabilityOf(m ?? {}, me)?.pct ?? null} size="size-14" />
        ) : (
          <span className="grid size-14 place-items-center text-muted/60 group-hover:text-accent"><Glyph name={slot} className="size-8" /></span>
        )}
        <span className="font-sc text-[0.75rem] text-muted">{t(MOD_LABELS[slot])}</span>
        <span className="w-full truncate text-center text-[0.8rem]">{me ? me.name : t("empty")}</span>
      </button>
    );
  };

  return (
    <div className="space-y-5" data-testid="piece-page">
      <div className="flex items-start gap-3">
        <ItemTile name={pieceName(piece, e)} icon={iconOf(e)} pct={d?.pct ?? null} size="size-20" />
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{pieceName(piece, e)}</h1>
          <p className="font-sc text-muted">
            {t(kindTitle)}
            {isWeapon ? ` · ${t(CHOICE_LABELS[twoHanded(e) ? "2" : "1"])}` : e.data?.slot ? ` · ${t(CHOICE_LABELS[String(e.data.slot)] ?? String(e.data.slot))}` : ""}
            {piece.name && piece.name !== e.name ? ` · ${e.name}` : ""}
            {piece.slot ? ` · ${t("equipped")}` : ` · ${t("in the inventory")}`}
          </p>
          {d && (
            <div className="mt-2 max-w-xs">
              <p className="text-sm">{t("Durability")} <span data-no-i18n>{fmt(d.now)} / {fmt(d.max)} ({d.pct} %)</span></p>
              <DurabilityBar pct={d.pct} className="h-2.5" />
              {cond && <ConditionLine c={cond} />}
            </div>
          )}
        </div>
      </div>

      {isWeapon && (
        <section className="space-y-3 border border-border bg-panel p-3" data-testid="mod-board">
          <h2 className="font-sc text-sm uppercase text-muted">{t("Modifications")}</h2>
          <div className="mx-auto grid w-fit grid-cols-[auto_auto_auto] items-center justify-items-center gap-3">
            <span />
            {modButton("scope")}
            <span />
            {modButton("grip")}
            <div className="relative grid size-40 place-items-center border border-crimson/50 bg-shade/40 shadow-[0_0_40px_-10px_var(--glow)] sm:size-48">
              <ItemTile name={pieceName(piece, e)} icon={iconOf(e)} pct={d?.pct ?? null} size="size-32 sm:size-40" />
            </div>
            {modButton("muzzle")}
            <span />
            {modButton("ammo")}
            <span />
          </div>
          {h && bare && (
            <dl className="mx-auto grid max-w-sm grid-cols-[1fr_auto_auto] gap-x-4 gap-y-0.5 text-sm" data-testid="mod-stats">
              <dt className="text-muted">{t("Attack")}</dt>
              <dd className="text-muted" data-no-i18n>{signed(bare.bonus)}</dd>
              <dd className={h.bonus !== bare.bonus ? "font-bold text-accent" : ""} data-no-i18n>{signed(h.bonus)}</dd>
              <dt className="text-muted">{t("Damage")}</dt>
              <dd className="text-muted" data-no-i18n>{gun ? String(magAmmo?.data?.damage ?? "—") : String(e.data?.damage ?? "—")}{bare.damage ? ` ${signed(bare.damage)}` : ""}</dd>
              <dd className={h.damage !== bare.damage ? "font-bold text-accent" : ""} data-no-i18n>{gun ? String(magAmmo?.data?.damage ?? "—") : String(e.data?.damage ?? "—")}{h.damage ? ` ${signed(h.damage)}` : ""}</dd>
              <dt className="text-muted">{t("Weight")}</dt>
              <dd className="text-muted" data-no-i18n>{fmt(Number(e.data?.weight ?? 0) || 0)} kg</dd>
              <dd data-no-i18n>{fmt(pieceWeight({ ...piece, qty: 1 }, byId))} kg</dd>
            </dl>
          )}
        </section>
      )}

      {fx.length > 0 && (
        <section className="space-y-1 border border-border bg-panel p-3" data-testid="piece-effect-list">
          <h2 className="font-sc text-sm uppercase text-muted">{t("Effects of this piece")}</h2>
          <ul className="font-mono text-[0.85rem] text-accent">
            {fx.map((x, i) => <li key={i} data-no-i18n>{effectText(x.effect)} <span className="font-body text-muted">({x.from})</span></li>)}
          </ul>
          {!piece.slot && <p className="text-sm italic text-muted">{t("Only counts while equipped.")}</p>}
        </section>
      )}

      {isGm && (
        <section className="space-y-3 border border-crimson/40 bg-panel p-3" data-testid="gm-piece">
          <h2 className="font-sc text-sm uppercase text-accent">{t("GM: this piece")}</h2>
          <p className="text-[0.8rem] text-muted">{t("Only this one piece changes, not the rules entry {name}.", { name: e.name })}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <label className="label" htmlFor={`${id}-name`}>{t("Own name")}</label>
              <input id={`${id}-name`} className="input" placeholder={e.name} value={draft.name} maxLength={80} onChange={(ev) => setDraft({ ...draft, name: ev.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor={`${id}-dur`}>{t("Durability now")}</label>
              <input id={`${id}-dur`} className="input" inputMode="decimal" placeholder={d ? fmt(d.cap) : "—"} value={draft.dur} onChange={(ev) => setDraft({ ...draft, dur: ev.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor={`${id}-max`}>{t("Durability max")}</label>
              <input id={`${id}-max`} className="input" inputMode="decimal" placeholder={String(e.data?.durability ?? "—")} value={draft.durMax} onChange={(ev) => setDraft({ ...draft, durMax: ev.target.value })} />
            </div>
            <div className="flex items-end">
              <button type="button" className="btn-ghost w-full" onClick={() => setDraft({ ...draft, dur: "" })}>{t("Repair fully")}</button>
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="label">{t("Extra effects")}</p>
            {draft.fx.map((f, i) => {
              const set = (patch: Partial<RuleEffect>) => setDraft({ ...draft, fx: draft.fx.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
              return (
                <div key={f.id} className="flex flex-wrap items-center gap-1.5" data-testid="gm-fx-row">
                  <input aria-label={t("Value it changes")} className="input w-40 flex-1 py-1" placeholder={t("e.g. Treffsicherheit")} value={f.target} onChange={(ev) => set({ target: ev.target.value })} />
                  <select aria-label={t("Operation")} className="input w-16 py-1" value={f.op} onChange={(ev) => set({ op: ev.target.value as RuleEffect["op"] })}>
                    {(["+", "-", "*", "="] as const).map((op) => <option key={op} value={op}>{op}</option>)}
                  </select>
                  <input aria-label={t("Amount or formula")} className="input w-24 py-1" value={f.formula} onChange={(ev) => set({ formula: ev.target.value })} />
                  <input aria-label={t("Shown as")} className="input w-32 py-1" placeholder={t("Shown as")} value={f.label ?? ""} onChange={(ev) => set({ label: ev.target.value })} />
                  <button type="button" className="btn-ghost btn-danger px-2 py-0.5" onClick={() => setDraft({ ...draft, fx: draft.fx.filter((_, j) => j !== i) })} aria-label={t("Remove")}>×</button>
                </div>
              );
            })}
            <button type="button" className="btn-ghost text-sm" onClick={() => setDraft({ ...draft, fx: [...draft.fx, { id: newId(), target: "", op: "+", formula: "1" }] })} data-testid="gm-fx-add">＋ {t("Effect")}</button>
            <p className="text-[0.75rem] text-muted">{t("On a weapon, Treffsicherheit, Schaden and its skill only count for this weapon; everything else counts for the character while the piece is equipped.")}</p>
          </div>
          <button type="button" className="btn" onClick={saveGm} disabled={saving} data-testid="gm-piece-save">{saving ? t("Saving…") : t("Save")}</button>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Link href={`${base}/inventory`} className="btn-ghost">← {t("Inventory")}</Link>
        {msg?.ok && <span className="text-sm text-good">{t("Saved.")}</span>}
        {msg?.error && <span className="text-sm text-bad">{msg.error}</span>}
      </div>

      {pick === "ammo" && gun && (
        <Dialog onClose={() => setPick(null)} title={t("Magazine")}>
          <div className="space-y-3" data-testid="magazine-panel">
            <p className="text-sm text-muted">{t("Calibre")}: <b data-no-i18n>{calibers(e).join(" / ")}</b>{cap ? <> · {t("Magazine size")} <b data-no-i18n>{cap}</b></> : null}</p>
            {mag && magAmmo ? (
              <div className="flex flex-wrap items-center gap-2 border-b border-line/10 pb-2">
                <span className="w-full"><b className="font-head">{magAmmo.name}</b> <span data-no-i18n>· {mag.n}{cap ? ` / ${cap}` : ""}</span></span>
                <button type="button" className="btn-ghost" disabled={mag.n <= 0} onClick={() => commit(spend(owned, uid, 1))} data-testid="mag-shoot">{t("Fire one (−1)")}</button>
                <button type="button" className="btn-ghost" onClick={() => { commit(unload(owned, uid)); setPick(null); }} data-testid="mag-unload">{t("Unload")}</button>
              </div>
            ) : (
              <p className="text-sm text-bad">{t("Nothing loaded: this gun can't fire.")}</p>
            )}
            {loadable.length === 0 ? (
              <p className="text-sm text-muted">{t("No fitting ammunition in the inventory ({cal}).", { cal: calibers(e).join(" / ") })}</p>
            ) : (
              <ul className="space-y-1">
                {loadable.map(({ entry: a, n }) => (
                  <li key={a.id}>
                    <button type="button" className="flex w-full items-center gap-2 border border-transparent p-1 text-left hover:border-crimson" onClick={() => doReload(a.id)} data-testid="mag-load">
                      <ItemTile name={a.name} icon={iconOf(a)} pct={null} qty={n} size="size-10" />
                      <span className="min-w-0 flex-1">
                        <b className="font-head">{a.name}</b>
                        <span className="block font-mono text-[0.8rem] text-muted" data-no-i18n>{String(a.data?.damage ?? "")}{a.data?.caliber ? ` · ${a.data.caliber}` : ""}</span>
                      </span>
                      <span className="btn-ghost px-2 py-0.5 text-sm">{mag?.entryId === a.id ? t("Reload") : mag ? t("Switch to this") : t("Load")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {piece.mods?.ammo && (
              <div className="flex items-center gap-2 border-t border-line/10 pt-2 text-sm">
                <span className="min-w-0 flex-1">{t("Old ammo mod")}: {byId.get(piece.mods.ammo.entryId)?.name}</span>
                <button type="button" className="btn-ghost" onClick={() => takeOff("ammo")}>{t("Take off")}</button>
              </div>
            )}
          </div>
        </Dialog>
      )}

      {pick && !(pick === "ammo" && gun) && (
        <Dialog onClose={() => setPick(null)} title={t(MOD_LABELS[pick])}>
          {piece.mods?.[pick] && (
            <div className="flex items-center gap-2 border-b border-line/10 pb-2">
              <span className="min-w-0 flex-1 font-head">{byId.get(piece.mods[pick]!.entryId)?.name}</span>
              <button type="button" className="btn-ghost" onClick={() => takeOff(pick)} data-testid="mod-take-off">{t("Take off")}</button>
            </div>
          )}
          {packMods(pick).length === 0 ? (
            <p className="text-sm text-muted">{t("No {slot} in the inventory. Mods are items with the slot \"Weapon mod: …\".", { slot: t(MOD_LABELS[pick]) })}</p>
          ) : (
            <ul className="space-y-1">
              {packMods(pick).map((o) => {
                const me = byId.get(o.entryId)!;
                return (
                  <li key={o.uid}>
                    <button type="button" className="flex w-full items-center gap-2 border border-transparent p-1 text-left hover:border-crimson" onClick={() => fit(pick, o.uid!)} data-testid="mod-choice">
                      <ItemTile name={me.name} icon={iconOf(me)} pct={durabilityOf(o, me)?.pct ?? null} qty={o.qty ?? 1} size="size-10" />
                      <span className="min-w-0 flex-1">
                        <b className="font-head">{me.name}</b>
                        {me.effects.length > 0 && <span className="block font-mono text-[0.8rem] text-accent" data-no-i18n>{me.effects.map(effectText).join(", ")}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Dialog>
      )}
    </div>
  );
}
