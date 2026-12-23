"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition, type DragEvent } from "react";
import { useT } from "@/i18n/client";
import { characterBase, sheetValueNames } from "@/modules/rules/base-values";
import { computeSheet } from "@/modules/rules/engine";
import { entriesForLayout } from "@/modules/rules/layout-entries";
import { FormulaInput, type NameOption } from "@/modules/rules/formula-input";
import { RULE_KINDS, type RuleEntry } from "@/modules/rules/types";
import { SAMPLE_CHARACTER } from "./sample-character";
import { CharacterOverview, FullSheet } from "./sheet-blocks";
import { deleteTemplate, saveTemplate } from "./template-actions";
import {
  BLOCK_KINDS, FIELD_KINDS, ZONES, ZONE_OF, newBlockId, zoneOf,
  type BlockKind, type EntryKind, type PaletteGroup, type SavedFormula, type SheetBlock, type SheetField, type SheetRules, type SheetTemplate, type Zone,
} from "./templates";
import { FormulaChips, ValueDialog } from "./value-dialog";

type Drag = { type: "new"; kind: BlockKind } | { type: "move"; id: string };
type Target = { zone: Zone; index: number };

const ZONE_TITLES: Record<Zone, { title: string; hint: string }> = {
  top: { title: "Top strip", hint: "Across the whole sheet, under the name." },
  left: { title: "Left column", hint: "" },
  middle: { title: "Middle column", hint: "" },
  right: { title: "Tabs", hint: "Each block is a tab on the right." },
};

const GROUPS: { group: PaletteGroup; title: string }[] = [
  { group: "rules", title: "From the rules" },
  { group: "own", title: "Your own" },
  { group: "classic", title: "Classic 5e" },
];

/**
 * GM side: build a character sheet template like a board. Drag modules from
 * the palette into the sheet's zones (top strip, three columns / tabs), drag
 * them around, open one to set it up. Previews show the sample hero.
 */
export function TemplateEditor({
  campaignId,
  template,
  usedBy,
  ruleTags = [],
  entries = [],
  icons = {},
}: {
  campaignId: string;
  template: SheetTemplate;
  usedBy: number;
  /** Tags of the campaign's rules entries, with how many entries carry each. */
  ruleTags?: { tag: string; n: number }[];
  /** The campaign's rules database. */
  entries?: RuleEntry[];
  icons?: Record<string, string>;
}) {
  const t = useT();
  const uid = useId();
  const router = useRouter();
  const [name, setName] = useState(template.name);
  const [description, setDescription] = useState(template.description);
  const [published, setPublished] = useState(template.published);
  const [blocks, setBlocks] = useState<SheetBlock[]>(template.layout.blocks);
  const [rules, setRules] = useState<SheetRules>(template.layout.rules ?? { mode: "all", tags: [] });
  const [formulas, setFormulas] = useState<SavedFormula[]>(template.layout.formulas ?? []);
  const [valueOf, setValueOf] = useState<{ blockId: string; fieldId: string } | null>(null);
  const [view, setView] = useState<"build" | "overview" | "full">("build");
  const [openId, setOpenId] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [hint, setHint] = useState<string>("");
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string } | null>(null);
  const [saving, startSaving] = useTransition();
  const kindDef = (k: BlockKind) => BLOCK_KINDS.find((b) => b.kind === k)!;

  const layout = useMemo(() => ({ blocks, rules, formulas }), [blocks, rules, formulas]);
  const sheetEntries = useMemo(() => entriesForLayout(entries, layout), [entries, layout]);
  const preview = useMemo(
    () => ({ entries: sheetEntries, icons, owned: sheetEntries.filter((e) => e.kind !== "skill").map((e) => ({ entryId: e.id })) }),
    [sheetEntries, icons],
  );
  const names: NameOption[] = useMemo(() => {
    const out: NameOption[] = sheetValueNames(layout).map((n) => ({ name: n, group: "sheet" }));
    for (const e of sheetEntries) out.push({ name: e.ref || e.name, group: e.kind });
    return out;
  }, [layout, sheetEntries]);
  /** What a formula works out to for the sample hero. */
  const sample = useMemo(() => {
    const base = characterBase(SAMPLE_CHARACTER, layout);
    return (formula: string) => {
      const key = "__preview__";
      const r = computeSheet({ ...base, [key]: formula }, sheetEntries, preview.owned);
      const v = r.get(key)?.value;
      return v === undefined || !Number.isFinite(v) ? null : v;
    };
  }, [layout, sheetEntries, preview]);
  const attrTags = useMemo(() => [...new Set(entries.filter((e) => e.kind === "attribute").flatMap((e) => e.tags))].sort(), [entries]);
  const skillTags = useMemo(() => [...new Set(entries.filter((e) => e.kind === "skill").flatMap((e) => e.tags))].sort(), [entries]);
  const valueTags = useMemo(() => [...new Set(entries.filter((e) => e.kind === "skill" || e.kind === "attribute").flatMap((e) => e.tags))].sort(), [entries]);

  const dirty = () => setMsg(null);
  function update(id: string, patch: Partial<SheetBlock>) {
    setBlocks((bs) => bs.map((b) => (b.id === id ? { ...b, ...patch } : b)));
    dirty();
  }
  function remove(id: string) {
    setBlocks((bs) => bs.filter((b) => b.id !== id));
    dirty();
  }
  function makeBlock(kind: BlockKind): SheetBlock {
    const block: SheetBlock = { id: newBlockId(), kind, title: kindDef(kind).title, overview: false };
    if (kind === "fields") block.fields = [{ id: newBlockId(), label: "", type: "number" }];
    if (kind === "stats") {
      block.title = "Attributes";
      block.overview = true;
      block.mod = "rounddown(([Value] - 10) / 2)";
      block.fields = [{ id: newBlockId(), label: "", type: "number", base: 10 }];
    }
    if (kind === "skilllist") {
      block.title = "Skills";
      block.fields = [{ id: newBlockId(), label: "", type: "number", formula: "" }];
      block.bonuses = [];
    }
    if (kind === "bar") { block.value = "HP"; block.max = "Max HP"; block.title = "Hit points"; block.overview = true; }
    if (kind === "entries") { block.entryKind = "ability"; block.title = "Special abilities"; }
    if (kind === "ruleattrs") { block.title = "Attributes"; block.overview = true; }
    if (kind === "separator") block.title = "Section";
    return block;
  }

  /** Put a new or moved block at a place in a zone. */
  function place(d: Drag, to: Target) {
    const fresh = d.type === "new" ? makeBlock(d.kind) : null;
    if (fresh) setOpenId(fresh.id);
    setBlocks((bs) => {
      let moving: SheetBlock;
      let rest = bs;
      if (d.type === "move") {
        const found = bs.find((b) => b.id === d.id);
        if (!found) return bs;
        moving = found;
        rest = bs.filter((b) => b.id !== d.id);
      } else {
        moving = fresh!;
      }
      // Target indexes count the zone as it was, with the moving block still in it.
      let index = to.index;
      if (d.type === "move" && zoneOf(moving) === to.zone) {
        const was = bs.filter((b) => zoneOf(b) === to.zone).findIndex((b) => b.id === moving.id);
        if (was < index) index -= 1;
      }
      moving = { ...moving, zone: to.zone === ZONE_OF[moving.kind] ? undefined : to.zone };
      const inZone = rest.filter((b) => zoneOf(b) === to.zone);
      const next = [...rest];
      if (index < inZone.length) next.splice(next.indexOf(inZone[index]!), 0, moving);
      else if (inZone.length) next.splice(next.indexOf(inZone[inZone.length - 1]!) + 1, 0, moving);
      else next.push(moving);
      return next;
    });
    dirty();
  }

  // --- drag and drop -------------------------------------------------------
  const onDragStart = (d: Drag) => (e: DragEvent) => {
    setDrag(d);
    e.dataTransfer.effectAllowed = d.type === "new" ? "copy" : "move";
    e.dataTransfer.setData("text/plain", d.type === "new" ? d.kind : d.id);
  };
  const onDragEnd = () => { setDrag(null); setTarget(null); };
  const overItem = (zone: Zone, index: number) => (e: DragEvent) => {
    if (!drag) return;
    e.preventDefault();
    e.stopPropagation();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const i = e.clientY > r.top + r.height / 2 ? index + 1 : index;
    if (target?.zone !== zone || target.index !== i) setTarget({ zone, index: i });
  };
  const overZone = (zone: Zone, count: number) => (e: DragEvent) => {
    if (!drag) return;
    e.preventDefault();
    if (target?.zone !== zone) setTarget({ zone, index: count });
  };
  /** Drop on a block (before or after it, by the pointer) or on a zone's free space. */
  const onDrop = (zone: Zone, index: number, onItem: boolean) => (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (drag) {
      let i = index;
      if (onItem) {
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        if (e.clientY > r.top + r.height / 2) i = index + 1;
      }
      place(drag, { zone, index: i });
    }
    onDragEnd();
  };

  function save() {
    startSaving(async () => {
      const res = await saveTemplate(campaignId, template.id, { name, description, published, layout: { blocks, rules, formulas } });
      if (res.error) return setMsg({ error: res.error });
      if (res.layout) {
        setBlocks(res.layout.blocks);
        setRules(res.layout.rules ?? { mode: "all", tags: [] });
        setFormulas(res.layout.formulas ?? []);
      }
      setMsg({ ok: true });
      router.refresh();
    });
  }

  // --- one block on the board ---------------------------------------------
  function blockCard(b: SheetBlock, zone: Zone, index: number, count: number) {
    const def = kindDef(b.kind);
    const open = openId === b.id;
    const settings = ["fields", "bar", "skillbars", "entries", "values"].includes(b.kind);
    return (
      <li
        key={b.id}
        draggable
        onDragStart={onDragStart({ type: "move", id: b.id })}
        onDragEnd={onDragEnd}
        onDragOver={overItem(zone, index)}
        onDrop={onDrop(zone, index, true)}
        className={`group border bg-panel transition ${drag?.type === "move" && drag.id === b.id ? "opacity-40" : ""} ${b.kind === "separator" ? "border-dashed border-crimson/60" : "border-border"} ${open ? "border-crimson" : ""}`}
        data-testid="template-block"
        data-kind={b.kind}
      >
        <div className="flex items-center gap-2 p-2">
          <span className="cursor-grab select-none px-1 text-lg leading-none text-muted active:cursor-grabbing" title={t("Drag to move")} aria-hidden>⠿</span>
          <span className="grid size-7 shrink-0 place-items-center border border-crimson/60 bg-crimson/15 font-mono text-sm text-accent" title={t(def.title)} aria-hidden>{def.icon}</span>
          <input
            className="input min-w-0 flex-1 py-1 text-[0.95rem]"
            aria-label={t("Title")}
            value={b.title}
            maxLength={80}
            onChange={(e) => update(b.id, { title: e.target.value })}
          />
          <button type="button" className={`btn-ghost px-2 py-0.5 text-sm ${open ? "bg-crimson text-on-accent" : ""}`} onClick={() => setOpenId(open ? null : b.id)} aria-expanded={open} aria-label={t("Settings")} title={t("Settings")}>
            ⚙
          </button>
        </div>
        {open && (
          <div className="space-y-3 border-t border-line/10 p-3 text-sm">
            <p className="text-muted">{t(def.title)} · {t(def.hint)}</p>
            <div className="flex flex-wrap items-center gap-2">
              {b.kind !== "separator" && (
                <label className="mr-auto flex items-center gap-2">
                  <input type="checkbox" checked={b.overview} onChange={(e) => update(b.id, { overview: e.target.checked })} className="size-4 accent-[var(--crimson)]" />
                  {t("Overview")}
                </label>
              )}
              <select
                className="input w-auto py-1 text-sm"
                aria-label={t("Place on the sheet")}
                value={zone}
                onChange={(e) => place({ type: "move", id: b.id }, { zone: e.target.value as Zone, index: 999 })}
              >
                {ZONES.map((z) => <option key={z} value={z}>{t(ZONE_TITLES[z].title)}</option>)}
              </select>
              <button type="button" className="btn-ghost px-2 py-0.5" disabled={index === 0} onClick={() => place({ type: "move", id: b.id }, { zone, index: index - 1 })} aria-label={t("Move up")}>↑</button>
              <button type="button" className="btn-ghost px-2 py-0.5" disabled={index === count - 1} onClick={() => place({ type: "move", id: b.id }, { zone, index: index + 2 })} aria-label={t("Move down")}>↓</button>
              <button type="button" className="btn-ghost btn-danger px-2 py-0.5" onClick={() => remove(b.id)}>{t("Remove")}</button>
            </div>
            {settings && b.kind === "bar" && (
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor={`${uid}-${b.id}-v`}>{t("Value")}</label>
                  <input id={`${uid}-${b.id}-v`} list={`${uid}-names`} className="input py-1" value={b.value ?? ""} onChange={(e) => update(b.id, { value: e.target.value })} />
                </div>
                <div>
                  <label className="label" htmlFor={`${uid}-${b.id}-m`}>{t("Maximum")}</label>
                  <input id={`${uid}-${b.id}-m`} list={`${uid}-names`} className="input py-1" value={b.max ?? ""} onChange={(e) => update(b.id, { max: e.target.value })} />
                </div>
                <p className="text-muted sm:col-span-2">{t("The bar drains as the value drops, green to red.")}</p>
              </div>
            )}
            {b.kind === "skillbars" && (
              <div>
                <label className="label" htmlFor={`${uid}-${b.id}-tag`}>{t("Which skills")}</label>
                <select id={`${uid}-${b.id}-tag`} className="input py-1" value={b.tag ?? ""} onChange={(e) => update(b.id, { tag: e.target.value || undefined })}>
                  <option value="">{t("All skills this sheet uses")}</option>
                  {skillTags.map((tg) => <option key={tg} value={tg}>{t("Only tag {tag}", { tag: tg })}</option>)}
                </select>
              </div>
            )}
            {b.kind === "values" && (
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor={`${uid}-${b.id}-vtag`}>{t("Which values")}</label>
                  <select id={`${uid}-${b.id}-vtag`} className="input py-1" value={b.tag ?? ""} onChange={(e) => update(b.id, { tag: e.target.value || undefined })} data-testid="values-tag">
                    <option value="">{t("All skills and attributes this sheet uses")}</option>
                    {valueTags.map((tg) => <option key={tg} value={tg}>{t("Only tag {tag}", { tag: tg })}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor={`${uid}-${b.id}-unit`}>{t("Unit")}</label>
                  <input id={`${uid}-${b.id}-unit`} className="input py-1" maxLength={20} placeholder={"%, kg"} value={b.unit ?? ""} onChange={(e) => update(b.id, { unit: e.target.value || undefined })} data-testid="values-unit" />
                </div>
                <label className="flex items-center gap-2 sm:col-span-2">
                  <input type="checkbox" checked={Boolean(b.warn)} onChange={(e) => update(b.id, { warn: e.target.checked || undefined })} className="size-4 accent-[var(--crimson)]" data-testid="values-warn" />
                  {t("Warning when above 0 (e.g. kg too much)")}
                </label>
                <p className="text-muted sm:col-span-2">{t("Give the entries a tag in the rules database (e.g. Resistenz) to show only those here.")}</p>
              </div>
            )}
            {b.kind === "ruleattrs" && (
              <div>
                <label className="label" htmlFor={`${uid}-${b.id}-atag`}>{t("Which attributes")}</label>
                <select id={`${uid}-${b.id}-atag`} className="input py-1" value={b.tag ?? ""} onChange={(e) => update(b.id, { tag: e.target.value || undefined })}>
                  <option value="">{t("All attributes this sheet uses")}</option>
                  {attrTags.map((tg) => <option key={tg} value={tg}>{t("Only tag {tag}", { tag: tg })}</option>)}
                </select>
              </div>
            )}
            {b.kind === "entries" && (
              <div>
                <label className="label" htmlFor={`${uid}-${b.id}-k`}>{t("Lists")}</label>
                <select id={`${uid}-${b.id}-k`} className="input py-1" value={b.entryKind ?? "ability"} onChange={(e) => update(b.id, { entryKind: e.target.value as EntryKind })}>
                  {RULE_KINDS.filter((k) => k.kind !== "attribute").map((k) => <option key={k.kind} value={k.kind}>{t(k.plural)}</option>)}
                </select>
              </div>
            )}
            {FIELD_KINDS.has(b.kind) && fieldSettings(b)}
          </div>
        )}
      </li>
    );
  }

  // --- own values: rows with their default value, modifier, bonus list ----
  function setField(b: SheetBlock, k: number, patch: Partial<SheetField>) {
    update(b.id, { fields: b.fields!.map((x, n) => (n === k ? { ...x, ...patch } : x)) });
  }
  function valueSummary(f: SheetField) {
    if (f.type === "text") return <span className="text-muted">{t("Short text")}</span>;
    if (f.formula !== undefined) return f.formula.trim() ? <FormulaChips formula={f.formula} className="line-clamp-2" /> : <span className="text-bad">{t("Formula missing")}</span>;
    return <span>{t("Start value")}: <b className="font-head">{f.base ?? 0}</b></span>;
  }
  /** How often each name is used on this sheet (5e values, own values, rules entries). */
  const nameCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of names) m.set(n.name.toLowerCase(), (m.get(n.name.toLowerCase()) ?? 0) + 1);
    return m;
  }, [names]);
  function fieldSettings(b: SheetBlock) {
    const fields = b.fields ?? [];
    const bonuses = b.bonuses ?? [];
    return (
      <div className="space-y-3">
        <div className="space-y-1.5">
          <p className="label">{b.kind === "skilllist" ? t("Skills and how they are worked out") : t("Values")}</p>
          {fields.map((f, k) => (
            <div key={f.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5 border border-line/10 bg-shade/20 p-1.5" data-testid="field-row">
              <input
                className="input py-1"
                aria-label={t("Value name")}
                placeholder={b.kind === "stats" ? t("e.g. Agility") : b.kind === "skilllist" ? t("e.g. Acrobatics") : t("e.g. Willpower")}
                value={f.label}
                maxLength={60}
                onChange={(e) => setField(b, k, { label: e.target.value.replace(/[[\]#]/g, "") })}
              />
              <button
                type="button"
                className="order-3 col-span-2 min-h-9 border border-border bg-panel px-2 py-1 text-left text-sm hover:border-crimson"
                onClick={() => setValueOf({ blockId: b.id, fieldId: f.id })}
                title={t("Set the default value")}
                aria-label={t("Default value of {name}", { name: f.label || "…" })}
                data-testid="field-value"
              >
                {valueSummary(f)}
              </button>
              {f.type === "number" && f.label.trim() && (nameCount.get(f.label.trim().toLowerCase()) ?? 0) > 1 && (
                <p className="order-4 col-span-full text-[0.8rem] text-bad">{t("This name is used twice on this sheet (maybe in the rules database). Formulas can't tell them apart.")}</p>
              )}
              <span className="flex gap-1">
                <button type="button" className="btn-ghost px-1.5 py-0.5" disabled={k === 0} onClick={() => { const next = [...fields]; [next[k - 1], next[k]] = [next[k]!, next[k - 1]!]; update(b.id, { fields: next }); }} aria-label={t("Move up")}>↑</button>
                <button type="button" className="btn-ghost btn-danger px-2 py-0.5" onClick={() => update(b.id, { fields: fields.filter((_, n) => n !== k) })} aria-label={t("Remove value")}>×</button>
              </span>
            </div>
          ))}
          <button
            type="button"
            className="btn-ghost px-3 py-0.5"
            onClick={() => update(b.id, { fields: [...fields, b.kind === "skilllist" ? { id: newBlockId(), label: "", type: "number", formula: fields.at(-1)?.formula ?? "" } : b.kind === "stats" ? { id: newBlockId(), label: "", type: "number", base: fields.at(-1)?.base ?? 10 } : { id: newBlockId(), label: "", type: "number" }] })}
            data-testid="field-add"
          >
            {t("+ Value")}
          </button>
        </div>

        {b.kind !== "skilllist" && (
          <div className="space-y-1">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={b.mod !== undefined} onChange={(e) => update(b.id, { mod: e.target.checked ? "rounddown(([Value] - 10) / 2)" : undefined })} className="size-4 accent-[var(--crimson)]" />
              <span>{t("Each value has a modifier")}</span>
            </label>
            {b.mod !== undefined && (
              <>
                <FormulaInput
                  value={b.mod}
                  onChange={(v) => update(b.id, { mod: v })}
                  names={[{ name: "Value", group: "sheet" }, ...names]}
                  placeholder={t("rounddown(([Value] - 10) / 2)")}
                  compact
                  testId="mod-formula"
                />
                <p className="text-[0.8rem] text-muted">{t("[Value] stands for the value itself. Formulas then use e.g. [Agility Mod].")}</p>
              </>
            )}
          </div>
        )}

        <div className="space-y-1.5" data-testid="bonus-list">
          <p className="label">{t("Bonus/malus list")}</p>
          <p className="text-[0.8rem] text-muted">{t("Players pick one per row on their sheet, e.g. Trained +4 or Expert +6.")}</p>
          {bonuses.map((x, k) => (
            <div key={x.id} className="flex flex-wrap items-center gap-1.5 border border-line/10 bg-shade/20 p-1.5">
              <input className="input min-w-28 basis-full py-1" aria-label={t("Bonus name")} placeholder={t("e.g. Trained")} value={x.name} maxLength={40}
                onChange={(e) => update(b.id, { bonuses: bonuses.map((y, n) => (n === k ? { ...y, name: e.target.value } : y)) })} />
              <select className="input w-auto py-1" aria-label={t("Operator")} value={x.op}
                onChange={(e) => update(b.id, { bonuses: bonuses.map((y, n) => (n === k ? { ...y, op: e.target.value as "+" | "-" | "*" } : y)) })}>
                <option value="+">+</option>
                <option value="-">−</option>
                <option value="*">×</option>
              </select>
              <input className="input w-20 flex-1 py-1" inputMode="decimal" aria-label={t("Bonus value")} value={String(x.value)}
                onChange={(e) => { const v = Number(e.target.value.replace(",", ".")); update(b.id, { bonuses: bonuses.map((y, n) => (n === k ? { ...y, value: Number.isFinite(v) ? v : 0 } : y)) }); }} />
              <button type="button" className="btn-ghost btn-danger px-2 py-0.5" onClick={() => update(b.id, { bonuses: bonuses.filter((_, n) => n !== k) })} aria-label={t("Remove bonus")}>×</button>
            </div>
          ))}
          <button type="button" className="btn-ghost px-3 py-0.5" onClick={() => update(b.id, { bonuses: [...bonuses, { id: newBlockId(), name: "", op: "+", value: 0 }] })} data-testid="bonus-add">
            {t("+ Bonus")}
          </button>
        </div>
      </div>
    );
  }

  function zoneList(zone: Zone) {
    const list = blocks.filter((b) => zoneOf(b) === zone);
    const showLine = (i: number) => drag && target?.zone === zone && target.index === i;
    return (
      <div
        className={`min-h-24 border border-dashed p-2 transition ${drag ? "border-crimson/60 bg-crimson/5" : "border-line/20"}`}
        onDragOver={overZone(zone, list.length)}
        onDrop={onDrop(zone, list.length, false)}
        data-testid={`zone-${zone}`}
      >
        <p className="mb-2 flex items-baseline justify-between gap-2 font-sc text-[0.8rem] uppercase tracking-[0.12em] text-muted">
          <span>{t(ZONE_TITLES[zone].title)}</span>
          {ZONE_TITLES[zone].hint && <span className="normal-case tracking-normal">{t(ZONE_TITLES[zone].hint)}</span>}
        </p>
        <ol className={`space-y-1.5 ${zone === "top" ? "md:grid md:grid-cols-2 md:gap-1.5 md:space-y-0" : ""}`}>
          {list.map((b, i) => (
            [
              showLine(i) ? <li key={`line-${b.id}`} className="h-1 bg-crimson shadow-[0_0_10px_var(--glow)] md:col-span-2" aria-hidden /> : null,
              blockCard(b, zone, i, list.length),
            ]
          ))}
          {showLine(list.length) && <li className="h-1 bg-crimson shadow-[0_0_10px_var(--glow)] md:col-span-2" aria-hidden />}
        </ol>
        {list.length === 0 && !drag && <p className="py-3 text-center text-sm text-muted">{t("Drag modules here")}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2" role="tablist">
        {(["build", "overview", "full"] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={`btn-ghost ${view === v ? "bg-crimson text-on-accent" : ""}`}
          >
            {v === "build" ? t("Build") : v === "overview" ? t("Preview: overview") : t("Preview: full sheet")}
          </button>
        ))}
        <span className="text-sm text-muted">{view === "build" ? t("Drag modules from the right onto the sheet.") : t("With a made-up hero who has every entry of the sheet. Unsaved changes show here right away.")}</span>
      </div>

      {view === "build" ? (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="min-w-0 space-y-4">
            <details className="card" open={false}>
              <summary className="cursor-pointer font-head text-xl font-bold">{t("Sheet settings")}: {name}</summary>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div className="space-y-3">
                  <div>
                    <label className="label" htmlFor={`${uid}-name`}>{t("Name")}</label>
                    <input id={`${uid}-name`} className="input" value={name} maxLength={80} onChange={(e) => { setName(e.target.value); dirty(); }} />
                  </div>
                  <div>
                    <label className="label" htmlFor={`${uid}-desc`}>{t("Description (players see it when they pick a sheet)")}</label>
                    <textarea id={`${uid}-desc`} className="input min-h-20" value={description} maxLength={2000} onChange={(e) => { setDescription(e.target.value); dirty(); }} />
                  </div>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={published} onChange={(e) => { setPublished(e.target.checked); dirty(); }} className="size-4 accent-[var(--crimson)]" />
                    <span>{t("Players can pick this sheet")}</span>
                  </label>
                </div>
                <div className="space-y-3" data-testid="sheet-rules">
                  <h3 className="text-xl font-bold">{t("Rules this sheet uses")}</h3>
                  <p className="text-sm text-muted">{t("Skills, abilities, items and the rest come from the campaign's rules database. Use all of them, or only entries with certain tags (e.g. a tag per system or class).")}</p>
                  <div className="flex flex-wrap gap-x-6 gap-y-2">
                    <label className="flex items-center gap-2">
                      <input type="radio" name={`${uid}-rules`} checked={rules.mode === "all"} onChange={() => { setRules({ mode: "all", tags: rules.tags }); dirty(); }} className="size-4 accent-[var(--crimson)]" />
                      {t("All entries")}
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="radio" name={`${uid}-rules`} checked={rules.mode === "tags"} onChange={() => { setRules({ mode: "tags", tags: rules.tags }); dirty(); }} className="size-4 accent-[var(--crimson)]" />
                      {t("Only entries with these tags")}
                    </label>
                  </div>
                  {rules.mode === "tags" && (
                    ruleTags.length === 0 ? (
                      <p className="text-sm text-muted">{t("No tags in the rules database yet. Give entries tags there first.")}</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {ruleTags.map(({ tag, n }) => {
                          const on = rules.tags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              aria-pressed={on}
                              onClick={() => { setRules({ mode: "tags", tags: on ? rules.tags.filter((x) => x !== tag) : [...rules.tags, tag] }); dirty(); }}
                              className={`chip cursor-pointer font-sc ${on ? "border-crimson bg-crimson text-on-accent" : "hover:border-crimson"}`}
                            >
                              {tag} <span className="opacity-70">{n}</span>
                            </button>
                          );
                        })}
                      </div>
                    )
                  )}
                  <a href={`/campaigns/${campaignId}/rules`} className="inline-block text-sm text-accent hover:underline">{t("Open the rules database →")}</a>
                </div>
              </div>
            </details>

            <div className="space-y-2" data-testid="sheet-board">
              {zoneList("top")}
              <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)]">
                {zoneList("left")}
                {zoneList("middle")}
                {zoneList("right")}
              </div>
            </div>
          </div>

          <aside className="space-y-4 border border-border bg-panel-2 p-3 xl:sticky xl:top-20" data-testid="palette">
            {GROUPS.map((g) => (
              <div key={g.group}>
                <h3 className="mb-2 text-center font-head text-lg font-bold">{t(g.title)}</h3>
                <div className="grid grid-cols-3 gap-1.5">
                  {BLOCK_KINDS.filter((k) => k.group === g.group).map((k) => (
                    <button
                      key={k.kind}
                      type="button"
                      draggable
                      onDragStart={onDragStart({ type: "new", kind: k.kind })}
                      onDragEnd={onDragEnd}
                      onMouseEnter={() => setHint(`${t(k.title)}: ${t(k.hint)}`)}
                      onFocus={() => setHint(`${t(k.title)}: ${t(k.hint)}`)}
                      onClick={() => place({ type: "new", kind: k.kind }, { zone: ZONE_OF[k.kind], index: 999 })}
                      title={t(k.hint)}
                      className="flex aspect-square cursor-grab flex-col items-center justify-center gap-1 border border-border bg-panel p-1 text-center transition hover:-translate-y-0.5 hover:border-crimson active:cursor-grabbing"
                      data-testid={`palette-${k.kind}`}
                    >
                      <span className="font-mono text-xl text-accent" aria-hidden>{k.icon}</span>
                      <span className="font-sc text-[0.68rem] leading-tight tracking-wide">{t(k.title)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <p className="min-h-16 border-t border-line/10 pt-2 text-[0.85rem] text-muted">{hint || t("Drag a module onto the sheet, or click it to add it to its usual place.")}</p>
          </aside>
        </div>
      ) : (
        <div className="border border-dashed border-border p-3">
          {view === "overview"
            ? <CharacterOverview c={SAMPLE_CHARACTER} layout={layout} url={null} rules={preview} />
            : <FullSheet c={SAMPLE_CHARACTER} layout={layout} url={null} templateName={name || template.name} ownerName="—" rules={preview} />}
        </div>
      )}

      {valueOf && (() => {
        const b = blocks.find((x) => x.id === valueOf.blockId);
        const k = b?.fields?.findIndex((f) => f.id === valueOf.fieldId) ?? -1;
        if (!b || k < 0) return null;
        const f = b.fields![k]!;
        return (
          <ValueDialog
            field={f}
            names={names.filter((n) => n.name !== f.label)}
            formulas={formulas}
            sample={sample}
            onApply={(patch) => setField(b, k, patch)}
            onFormulas={(next) => { setFormulas(next); dirty(); }}
            onClose={() => setValueOf(null)}
          />
        );
      })()}

      <datalist id={`${uid}-names`}>
        {[...new Set(names.map((n) => n.name))].map((n) => <option key={n} value={n} />)}
      </datalist>

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 border border-border bg-panel-2/95 p-3 backdrop-blur">
        <button type="button" className="btn" onClick={save} disabled={saving}>{saving ? t("Saving…") : t("Save sheet")}</button>
        {msg?.ok && <span className="text-sm text-good">{t("Saved.")}</span>}
        {msg?.error && <span className="text-sm text-bad">{msg.error}</span>}
        <form
          action={deleteTemplate.bind(null, campaignId, template.id)}
          className="ml-auto"
          onSubmit={(e) => {
            const q = usedBy > 0
              ? t("Delete {name}? {n} characters use it; they keep their values and show the classic sheet.", { name: template.name, n: usedBy })
              : t("Delete {name} for good?", { name: template.name });
            if (!window.confirm(q)) e.preventDefault();
          }}
        >
          <button className="btn-ghost btn-danger">{t("Delete sheet")}</button>
        </form>
      </div>
    </div>
  );
}
