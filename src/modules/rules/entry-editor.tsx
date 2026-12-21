"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { refKey } from "@/lib/formula";
import { createClient } from "@/lib/supabase/client";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import { deleteEntry, saveEntry } from "./actions";
import { ProgressionTrack, SkillBar } from "./bars";
import { computeSheet, GEAR_KINDS, isSelfEffect, TAG_VALUE_KINDS } from "./engine";
import { FormulaInput, type NameOption } from "./formula-input";
import { RuleCard } from "./rule-card";
import { DcsFields } from "@/modules/damage/dcs-fields";
import { APPLY_KINDS, type StatusApply } from "./status";
import { CHOICE_LABELS, DCS_KINDS, hasTag, KIND_FIELDS, REQ_KINDS, RULE_KINDS, newId, type RuleEffect, type RuleEntry, type RuleKind, type RuleMilestone, type RuleReq } from "./types";

type BlockId = "effects" | "progression" | "reqs" | "applies" | "unlocks" | "dcs" | "formula" | "requires" | "desc";

type Draft = Omit<RuleEntry, "campaign_id" | "created_at" | "updated_at" | "sort"> & { full_desc: string; tagsText: string };

/**
 * GM side: edit one rules entry. Icon, names, both descriptions, the base
 * formula, kind values, the condition, bonuses ("+5 Revolver") and, for
 * skills, the progression track with what each step unlocks.
 */
export function EntryEditor({
  campaignId,
  entry,
  fullDesc,
  iconUrl,
  others,
  sheetNames,
  sampleBase,
}: {
  campaignId: string;
  entry: RuleEntry;
  fullDesc: string;
  iconUrl: string | null;
  /** Every other entry of the campaign (for names, unlocks and the preview). */
  others: RuleEntry[];
  /** The sheet's own values (HP, Strength, own fields…). */
  sheetNames: string[];
  /** The sample hero's values, to show what formulas work out to. */
  sampleBase: Record<string, number | string>;
}) {
  const t = useT();
  const uid = useId();
  const router = useRouter();
  const [d, setD] = useState<Draft>({ ...entry, full_desc: fullDesc, tagsText: entry.tags.join(", ") });
  const [icon, setIcon] = useState<{ path: string | null; url: string | null }>({ path: entry.icon_path, url: iconUrl });
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string } | null>(null);
  const [saving, startSaving] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [tryValue, setTryValue] = useState<number | null>(null);
  const [testOwned, setTestOwned] = useState<string[]>([]);
  const [opened, setOpened] = useState<BlockId[]>([]);
  const [dropOver, setDropOver] = useState(false);
  const [refOpen, setRefOpen] = useState(false);

  const set = (patch: Partial<Draft>) => { setD((x) => ({ ...x, ...patch })); setMsg(null); };
  const kindInfo = RULE_KINDS.find((k) => k.kind === d.kind)!;

  const names: NameOption[] = useMemo(() => {
    const out: NameOption[] = sheetNames.map((n) => ({ name: n, group: "sheet" }));
    for (const e of others) out.push({ name: e.ref || e.name, group: e.kind });
    out.push({ name: d.ref || d.name, group: d.kind });
    const seen = new Set<string>();
    return out.filter((n) => n.name && !seen.has(n.name.toLowerCase()) && seen.add(n.name.toLowerCase()));
  }, [sheetNames, others, d.ref, d.name, d.kind]);

  // The draft as an entry, worked out with the sample hero who has it.
  const asEntry: RuleEntry = useMemo(
    () => ({ ...entry, ...d, tags: d.tagsText.split(",").map((s) => s.trim()).filter(Boolean), icon_path: icon.path }),
    [entry, d, icon.path],
  );
  const result = useMemo(
    () => computeSheet(sampleBase, [...others, asEntry], [{ entryId: entry.id }, ...testOwned.map((entryId) => ({ entryId }))]),
    [sampleBase, others, asEntry, entry.id, testOwned],
  );
  // Entries whose bonuses change this one: tick them to try them out.
  const myKeys = new Set([refKey(d.ref || d.name), refKey(d.name)]);
  const draftTags = { tags: d.tagsText.split(",").map((s) => s.trim()).filter(Boolean) };
  const reaches = (x: RuleEffect) => (x.on === "values" ? TAG_VALUE_KINDS.has(d.kind) && hasTag(draftTags, x.tag) : !x.on && myKeys.has(refKey(x.target)));
  const affecting = others.filter((o) => o.kind !== "skill" && o.effects.some(reaches));
  const me = result.get(d.ref || d.name);
  const calcOf = (src: string) => {
    if (!src.trim()) return null;
    const r = computeSheet(sampleBase, [...others, { ...asEntry, formula: src, effects: [], milestones: [], requires: "" }], [{ entryId: entry.id }]);
    return r.get(d.ref || d.name)?.value ?? null;
  };

  const calcMod = (src: string) => {
    if (!src.trim()) return null;
    const r = computeSheet(sampleBase, [...others, { ...asEntry, modifier: src }], [{ entryId: entry.id }]);
    return r.get(`${d.ref || d.name} Mod`)?.value ?? null;
  };

  async function upload(file: File) {
    setMsg(null);
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : file.type === "image/jpeg" ? "jpg" : file.type === "image/gif" ? "gif" : null;
    if (!ext) return setMsg({ error: t("Use a PNG, JPG, WebP or GIF picture.") });
    if (file.size > 3 * 1024 * 1024) return setMsg({ error: t("Keep the picture under 3 MB.") });
    setUploading(true);
    const path = `${campaignId}/rules/icons/${entry.id}-${Date.now()}.${ext}`;
    const supabase = createClient();
    const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file, { contentType: file.type });
    setUploading(false);
    if (error) return setMsg({ error: /row-level security/i.test(error.message) ? t("Only the GM can change the rules. If you are the GM, unlock the GM side with your GM password and reload the page.") : error.message });
    setIcon({ path, url: URL.createObjectURL(file) });
  }

  function save() {
    startSaving(async () => {
      const { applies, ...rest } = d;
      const res = await saveEntry(campaignId, entry.id, {
        ...rest,
        // Only sent when used, so other entries still save before migration 0019.
        ...(applies.length || entry.applies.length ? { applies } : {}),
        tags: d.tagsText.split(","),
        icon_path: icon.path,
      });
      if (res.error) return setMsg({ error: res.error });
      setMsg({ ok: true });
      router.refresh();
    });
  }

  // --- bonuses and milestones -------------------------------------------
  const setEffect = (i: number, patch: Partial<RuleEffect>) => set({ effects: d.effects.map((e, j) => (j === i ? { ...e, ...patch } : e)) });
  const setApply = (i: number, patch: Partial<StatusApply>) => set({ applies: d.applies.map((a, j) => (j === i ? { ...a, ...patch } : a)) });
  const statuses = others.filter((o) => o.kind === "status");
  const setReq = (i: number, patch: Partial<RuleReq>) => set({ reqs: d.reqs.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const setMs = (i: number, patch: Partial<RuleMilestone>) => set({ milestones: d.milestones.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  const max = d.max_value ?? 20;
  const shownValue = tryValue ?? me?.value ?? 0;
  const unlockName = (id: string) => others.find((o) => o.id === id)?.name ?? null;

  // --- building blocks: only the parts an entry uses are shown ------------
  const valueKind = d.kind === "skill" || d.kind === "attribute";
  const BLOCKS: { id: BlockId; title: string; hint: string; can: boolean; has: boolean; clear: Partial<Draft> }[] = [
    { id: "effects", title: t("Bonuses and penalties"), hint: t("+5 Revolver, +2 for weapons with a tag…"), can: true, has: d.effects.length > 0, clear: { effects: [] } },
    { id: "progression", title: t("Progression"), hint: t("Steps on the skill's bar"), can: d.kind === "skill", has: d.milestones.length > 0, clear: { milestones: [] } },
    { id: "reqs", title: t("Requirements"), hint: d.kind === "perk" ? t("e.g. Revolver 15 before it can be picked") : t("e.g. Stärke 13 before it can be equipped"), can: REQ_KINDS.has(d.kind), has: d.reqs.length > 0, clear: { reqs: [] } },
    { id: "applies", title: t("Causes status effects"), hint: t("Blinded for 2 rounds, Bleeding…"), can: APPLY_KINDS.has(d.kind), has: d.applies.length > 0, clear: { applies: [] } },
    { id: "unlocks", title: t("Unlocks"), hint: t("Entries a character gets with it"), can: !valueKind, has: d.unlocks.length > 0, clear: { unlocks: [] } },
    { id: "dcs", title: t("Armour and damage values (EP01)"), hint: t("Layers, coverage, penetration, resistances"), can: DCS_KINDS.has(d.kind), has: Object.keys(d.dcs ?? {}).length > 0, clear: { dcs: {} } },
    { id: "formula", title: t("Value (formula)"), hint: t("A number or formula for this entry"), can: !valueKind, has: !!d.formula, clear: { formula: "" } },
    { id: "requires", title: t("Condition"), hint: t("Only works while…"), can: true, has: !!d.requires, clear: { requires: "" } },
    { id: "desc", title: t("Full description"), hint: t("Long text, GM-only unless shared"), can: true, has: !!d.full_desc, clear: { full_desc: "", full_public: false } },
  ];
  const isOpen = (id: BlockId) => { const b = BLOCKS.find((x) => x.id === id)!; return b.can && (b.has || opened.includes(id)); };
  const addBlock = (id: BlockId) => {
    setOpened((xs) => (xs.includes(id) ? xs : [...xs, id]));
    // Scroll the new block into view once it is drawn.
    setTimeout(() => document.querySelector(`[data-block="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  };
  const removeBlock = (id: BlockId) => {
    const b = BLOCKS.find((x) => x.id === id)!;
    if (b.has && !window.confirm(t("Remove {name} and what is in it?", { name: b.title }))) return;
    setOpened((xs) => xs.filter((x) => x !== id));
    if (b.has) set(b.clear);
  };
  const free = BLOCKS.filter((b) => b.can && !isOpen(b.id));
  const shell = (id: BlockId, children: React.ReactNode, testId?: string) => {
    const b = BLOCKS.find((x) => x.id === id)!;
    return (
      <section className="card space-y-3" data-block={id} data-testid={testId}>
        <div className="flex items-start gap-2">
          <h2 className="min-w-0 flex-1 text-2xl font-bold">{b.title}</h2>
          <button type="button" className="btn-ghost btn-danger px-2 py-0.5 text-sm" onClick={() => removeBlock(id)} aria-label={t("Remove {name}", { name: b.title })} title={t("Remove {name}", { name: b.title })}>×</button>
        </div>
        {children}
      </section>
    );
  };

  const OPS: { op: RuleEffect["op"]; label: string }[] = [
    { op: "+", label: "+ add" },
    { op: "-", label: "− take away" },
    { op: "*", label: "× multiply" },
    { op: "=", label: "= set to" },
  ];

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-6">
        {/* --- name, kind, icon ------------------------------------------ */}
        <section className="card space-y-4">
          <div className="flex flex-wrap gap-4">
            <div className="w-32 shrink-0 space-y-2">
              <div className="rules-thumb relative aspect-square border border-line/15">
                {icon.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={icon.url} alt="" className="absolute inset-0 size-full object-contain p-2" />
                ) : (
                  <span className="absolute inset-0 grid place-items-center font-head text-4xl text-muted">{(d.name || "?").slice(0, 1)}</span>
                )}
              </div>
              <label className="btn-ghost w-full cursor-pointer px-2 text-sm">
                {uploading ? t("Uploading…") : icon.path ? t("Change icon") : t("Upload icon")}
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
              </label>
              {icon.path && (
                <button type="button" className="btn-ghost btn-danger w-full px-2 text-sm" onClick={() => { setIcon({ path: null, url: null }); setMsg(null); }}>
                  {t("Remove icon")}
                </button>
              )}
            </div>
            <div className="min-w-56 flex-1 space-y-3">
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
                <div>
                  <label className="label" htmlFor={`${uid}-name`}>{t("Name")}</label>
                  <input id={`${uid}-name`} className="input" value={d.name} maxLength={80} onChange={(e) => set({ name: e.target.value, ...(d.ref === d.name ? { ref: e.target.value } : {}) })} />
                </div>
                <div>
                  <label className="label" htmlFor={`${uid}-kind`}>{t("Kind")}</label>
                  <select id={`${uid}-kind`} className="input" value={d.kind} onChange={(e) => set({ kind: e.target.value as RuleKind })}>
                    {RULE_KINDS.map((k) => <option key={k.kind} value={k.kind}>{t(k.title)}</option>)}
                  </select>
                </div>
              </div>
              {refOpen || d.ref !== d.name ? (
                <div>
                  <label className="label" htmlFor={`${uid}-ref`}>{t("Reference name")}</label>
                  <input id={`${uid}-ref`} className="input font-mono" value={d.ref} maxLength={80} onChange={(e) => set({ ref: e.target.value })} data-testid="ref-input" />
                  <p className="mt-1 text-[0.85rem] text-muted">
                    {t("Formulas use it as")} <code className="font-mono text-accent">[{d.ref || d.name}]</code>. {t("Renaming it breaks formulas that use the old name.")}
                  </p>
                </div>
              ) : (
                <p className="text-[0.85rem] text-muted">
                  {t("Formulas use it as")} <code className="font-mono text-accent">[{d.ref || d.name}]</code>{" "}
                  <button type="button" className="text-accent hover:underline" onClick={() => setRefOpen(true)} data-testid="ref-edit">{t("Change")}</button>
                </p>
              )}
              <div>
                <label className="label" htmlFor={`${uid}-short`}>{t("Short description (players see it)")}</label>
                <textarea id={`${uid}-short`} className="input min-h-16" value={d.short_desc} maxLength={500} onChange={(e) => set({ short_desc: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor={`${uid}-tags`}>{t("Tags (comma between)")}</label>
                <input id={`${uid}-tags`} className="input" value={d.tagsText} maxLength={600} placeholder={t("e.g. Combat, Europunk")} onChange={(e) => set({ tagsText: e.target.value })} />
                {(() => {
                  const have = new Set(draftTags.tags.map((x) => x.toLocaleLowerCase("de")));
                  const rest = [...new Set(others.flatMap((o) => o.tags))].filter((x) => !have.has(x.toLocaleLowerCase("de"))).sort((a, b) => a.localeCompare(b, "de"));
                  return rest.length ? (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1" data-testid="tag-suggestions">
                      <span className="text-[0.85rem] text-muted">{t("Add a tag:")}</span>
                      {rest.slice(0, 30).map((tg) => (
                        <button key={tg} type="button" className="chip cursor-pointer font-sc text-[0.8rem] hover:border-crimson" onClick={() => set({ tagsText: [...draftTags.tags, tg].join(", ") })}>+ {tg}</button>
                      ))}
                    </div>
                  ) : null;
                })()}
                <p className="mt-1 text-[0.85rem] text-muted">{t("Tags work like classes: perks can boost every attribute and skill, or every equipped weapon, armour and item, with a tag.")}</p>
              </div>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="size-4 accent-[var(--crimson)]" checked={d.hidden} onChange={(e) => set({ hidden: e.target.checked })} />
                {t("Leave it off the players' list")}
              </label>
              <p className="text-sm text-muted">{t(kindInfo.hint)}</p>
            </div>
          </div>
        </section>

        {/* --- values ---------------------------------------------------- */}
        {(valueKind || KIND_FIELDS[d.kind].length > 0) && (
          <section className="card space-y-4" data-testid="values">
            <h2 className="text-2xl font-bold">{t("Values")}</h2>
            {valueKind && (
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
                <FormulaInput
                  label={t("Starting value (formula)")}
                  value={d.formula}
                  onChange={(v) => set({ formula: v })}
                  names={names}
                  placeholder={"rounddown(([Dexterity] + [Strength Mod] - 10) / 2)"}
                  result={calcOf(d.formula)}
                  testId="formula-input"
                />
                <div>
                  <label className="label" htmlFor={`${uid}-max`}>{t("Bar maximum")}</label>
                  <input id={`${uid}-max`} type="number" className="input" value={d.max_value ?? ""} onChange={(e) => set({ max_value: e.target.value === "" ? null : Number(e.target.value) })} />
                </div>
              </div>
            )}
            {KIND_FIELDS[d.kind].length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {KIND_FIELDS[d.kind].map((f) => (
                  <div key={f.key}>
                    <label className="label" htmlFor={`${uid}-k-${f.key}`}>{t(f.label)}</label>
                    {f.type === "ref" || f.type === "choice" ? (
                      <select id={`${uid}-k-${f.key}`} className="input" value={String(d.data[f.key] ?? "")} onChange={(e) => set({ data: { ...d.data, [f.key]: e.target.value } })}>
                        <option value="">—</option>
                        {f.type === "ref"
                          ? others.filter((o) => o.kind === f.refKind).map((o) => <option key={o.id} value={o.ref || o.name}>{o.name}</option>)
                          : [...(f.options ?? []), ...(d.data[f.key] && !(f.options ?? []).includes(String(d.data[f.key])) ? [String(d.data[f.key])] : [])].filter(Boolean).map((o) => <option key={o} value={o}>{t(CHOICE_LABELS[o] ?? o)}</option>)}
                      </select>
                    ) : (
                      <input
                        id={`${uid}-k-${f.key}`}
                        className="input"
                        inputMode={f.type === "number" ? "decimal" : undefined}
                        value={String(d.data[f.key] ?? "")}
                        onChange={(e) => set({ data: { ...d.data, [f.key]: e.target.value } })}
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          {d.kind === "attribute" && (
            <div className="space-y-1" data-testid="modifier">
              <FormulaInput
                label={t("Modifier (optional)")}
                value={d.modifier}
                onChange={(v) => set({ modifier: v })}
                names={[{ name: "Value", group: "sheet" }, ...names]}
                placeholder={t("rounddown(([Value] - 10) / 2)")}
                result={calcMod(d.modifier)}
                compact
              />
              <p className="text-[0.8rem] text-muted">{t("[Value] stands for the attribute. Formulas then use [{name} Mod].", { name: d.ref || d.name || "…" })}</p>
            </div>
          )}
          </section>
        )}

        {/* --- full description, value, condition (blocks) --------------- */}
        {isOpen("desc") && shell("desc", (
          <>
            <textarea id={`${uid}-full`} aria-label={t("Full description")} className="input min-h-48" value={d.full_desc} maxLength={20000} onChange={(e) => set({ full_desc: e.target.value })} />
            <label className="flex items-center gap-2">
              <input type="checkbox" className="size-4 accent-[var(--crimson)]" checked={d.full_public} onChange={(e) => set({ full_public: e.target.checked })} />
              {t("Players can read the full description too")}
            </label>
          </>
        ))}
        {isOpen("formula") && shell("formula", (
          <FormulaInput
            label={t("Value (formula, optional)")}
            value={d.formula}
            onChange={(v) => set({ formula: v })}
            names={names}
            placeholder={"rounddown(([Dexterity] + [Strength Mod] - 10) / 2)"}
            result={calcOf(d.formula)}
            testId="formula-input"
          />
        ))}
        {isOpen("requires") && shell("requires", (
            <FormulaInput
              label={t("Only works while (condition, optional)")}
              value={d.requires}
              onChange={(v) => set({ requires: v })}
              names={names}
            placeholder={'[Revolver] >= 10 and has("Cowboy")'}
            compact
          />
        ))}

        {/* --- EP01 values (block; the damage module draws its own card) - */}
        {isOpen("dcs") && (
          <div className="relative" data-block="dcs">
            <button type="button" className="btn-ghost btn-danger absolute right-4 top-4 z-[1] px-2 py-0.5 text-sm" onClick={() => removeBlock("dcs")} aria-label={t("Remove {name}", { name: t("Armour and damage values (EP01)") })}>×</button>
            <DcsFields kind={d.kind} name={d.ref || d.name} value={d.dcs ?? {}} data={d.data} others={others} onChange={(dcs) => set({ dcs })} />
          </div>
        )}

        {/* --- requirements (perks) -------------------------------------- */}

        {isOpen("reqs") && shell("reqs", (
          <>
            <p className="text-sm text-muted">{d.kind === "perk"
              ? t("A player can only pick this perk once every value here is reached, e.g. Revolver 15 and Dexterity 13. The GM can always give it.")
              : t("A player can carry it, but only equip it or take it in hand once every value here is reached, e.g. Stärke 13. The GM can always equip it.")}</p>
            {d.reqs.map((r, i) => (
              <div key={r.id} className="flex flex-wrap items-end gap-2 border border-line/15 bg-shade/20 p-2" data-testid="req-row">
                <div className="min-w-40 flex-1">
                  <label className="label" htmlFor={`${uid}-rr-${r.id}`}>{t("Value")}</label>
                  <select id={`${uid}-rr-${r.id}`} className="input py-1.5" value={r.ref} onChange={(x) => setReq(i, { ref: x.target.value })}>
                    <option value="">—</option>
                    {(["attribute", "skill"] as const).map((k) => {
                      const list = others.filter((o) => o.kind === k);
                      return list.length ? (
                        <optgroup key={k} label={t(RULE_KINDS.find((x) => x.kind === k)!.plural)}>
                          {list.map((o) => <option key={o.id} value={o.ref || o.name}>{o.name}</option>)}
                        </optgroup>
                      ) : null;
                    })}
                    <optgroup label={t("Sheet values")}>
                      {sheetNames.map((n) => <option key={n} value={n}>{n}</option>)}
                    </optgroup>
                    {r.ref && !names.some((n) => n.name.toLowerCase() === r.ref.toLowerCase()) && <option value={r.ref}>{r.ref}</option>}
                  </select>
                </div>
                <div className="w-28">
                  <label className="label" htmlFor={`${uid}-rm-${r.id}`}>{t("At least")}</label>
                  <input id={`${uid}-rm-${r.id}`} type="number" className="input py-1.5" value={r.min} onChange={(x) => setReq(i, { min: Number(x.target.value) })} />
                </div>
                <button type="button" className="btn-ghost btn-danger px-2 py-1 text-sm" onClick={() => set({ reqs: d.reqs.filter((_, j) => j !== i) })} aria-label={t("Remove")}>×</button>
              </div>
            ))}
            <button type="button" className="btn-ghost text-sm" onClick={() => set({ reqs: [...d.reqs, { id: newId(), ref: "", min: 10 }] })} data-testid="req-add">
              {t("+ Requirement")}
            </button>
          </>
        ), "reqs")}

        {/* --- status effects it causes (weapons, ammunition, items) ------- */}
        {isOpen("applies") && shell("applies", (
          <>
            <p className="text-sm text-muted">{t("What a hit or use of this causes, e.g. a flashbang: Blinded for 2 rounds unless the target makes a Reflex save. Empty fields use the status's own values.")}</p>
            {statuses.length === 0 && <p className="text-sm text-bad">{t("There are no status effects yet. Make one first (kind: Status effect).")}</p>}
            {d.applies.map((a, i) => (
              <div key={a.id} className="grid gap-2 border border-line/15 bg-shade/20 p-2 sm:grid-cols-[minmax(0,1.4fr)_6rem_6rem_minmax(0,1fr)_5rem_auto] sm:items-end" data-testid="apply-row">
                <div>
                  <label className="label" htmlFor={`${uid}-as-${a.id}`}>{t("Status effect")}</label>
                  <select id={`${uid}-as-${a.id}`} className="input py-1.5" value={a.status} onChange={(x) => setApply(i, { status: x.target.value })}>
                    <option value="">—</option>
                    {statuses.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor={`${uid}-ar-${a.id}`}>{t("Rounds")}</label>
                  <input id={`${uid}-ar-${a.id}`} type="number" min={0} className="input py-1.5" value={a.rounds ?? ""} placeholder={String(statuses.find((o) => o.id === a.status)?.data?.rounds ?? "")} onChange={(x) => setApply(i, { rounds: x.target.value === "" ? null : Number(x.target.value) })} />
                </div>
                <div>
                  <label className="label" htmlFor={`${uid}-aa-${a.id}`}>{t("Per round")}</label>
                  <input id={`${uid}-aa-${a.id}`} type="number" min={0} className="input py-1.5" value={a.amount ?? ""} placeholder={String(statuses.find((o) => o.id === a.status)?.data?.damage ?? "")} onChange={(x) => setApply(i, { amount: x.target.value === "" ? null : Number(x.target.value) })} />
                </div>
                <div>
                  <label className="label" htmlFor={`${uid}-av-${a.id}`}>{t("Save with")}</label>
                  <select id={`${uid}-av-${a.id}`} className="input py-1.5" value={a.save} onChange={(x) => setApply(i, { save: x.target.value })}>
                    <option value="">{t("No save")}</option>
                    {(["attribute", "skill"] as const).map((k) => {
                      const list = others.filter((o) => o.kind === k);
                      return list.length ? (
                        <optgroup key={k} label={t(RULE_KINDS.find((x) => x.kind === k)!.plural)}>
                          {list.map((o) => <option key={o.id} value={o.ref || o.name}>{o.name}</option>)}
                        </optgroup>
                      ) : null;
                    })}
                    <optgroup label={t("Sheet values")}>
                      {sheetNames.map((n) => <option key={n} value={n}>{n}</option>)}
                    </optgroup>
                    {a.save && !names.some((n) => n.name.toLowerCase() === a.save.toLowerCase()) && <option value={a.save}>{a.save}</option>}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor={`${uid}-ad-${a.id}`}>{t("DC")}</label>
                  <input id={`${uid}-ad-${a.id}`} type="number" className="input py-1.5" value={a.dc} disabled={!a.save} onChange={(x) => setApply(i, { dc: Number(x.target.value) })} />
                </div>
                <button type="button" className="btn-ghost btn-danger px-2 py-1 text-sm" onClick={() => set({ applies: d.applies.filter((_, j) => j !== i) })} aria-label={t("Remove")}>×</button>
              </div>
            ))}
            {d.applies.some((a) => a.save) && <p className="text-[0.85rem] text-muted">{t("Save: d20 + ROUNDDOWN((value − 10) / 2) ≥ DC avoids the status.")}</p>}
            <button type="button" className="btn-ghost text-sm" onClick={() => set({ applies: [...d.applies, { id: newId(), status: statuses[0]?.id ?? "", rounds: null, amount: null, save: "", dc: 15 }] })} disabled={!statuses.length} data-testid="apply-add">
              {t("+ Status effect")}
            </button>
          </>
        ), "applies")}

        {/* --- unlocks ---------------------------------------------------- */}
        {isOpen("unlocks") && shell("unlocks", (
          <>
            <p className="text-sm text-muted">{t("Entries a character gets while it has this one, e.g. a perk that unlocks an ability. Skills unlock things through their progression steps.")}</p>
            <div className="flex flex-wrap gap-1.5">
              {d.unlocks.map((id) => (
                <span key={id} className="chip gap-1">
                  {unlockName(id) ?? "?"}
                  <button type="button" className="text-bad" onClick={() => set({ unlocks: d.unlocks.filter((x) => x !== id) })} aria-label={t("Remove {name}", { name: unlockName(id) ?? "?" })}>×</button>
                </span>
              ))}
              {d.unlocks.length === 0 && <span className="text-sm italic text-muted">{t("Nothing yet.")}</span>}
            </div>
            <select
              className="input max-w-sm py-1.5"
              aria-label={t("Add an unlock")}
              value=""
              onChange={(x) => x.target.value && set({ unlocks: [...d.unlocks, x.target.value] })}
              data-testid="unlock-add"
            >
              <option value="">{t("+ Unlock…")}</option>
              {(["ability", "perk", "item", "weapon", "armor"] as const).map((k) => {
                const list = others.filter((o) => o.kind === k && !d.unlocks.includes(o.id));
                return list.length ? (
                  <optgroup key={k} label={t(RULE_KINDS.find((x) => x.kind === k)!.plural)}>
                    {list.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                  </optgroup>
                ) : null;
              })}
            </select>
          </>
        ), "unlocks")}

        {/* --- bonuses --------------------------------------------------- */}
        {isOpen("effects") && shell("effects", (
          <>
          <p className="text-sm text-muted">{t("While a character has this entry, it changes other values. The amount can be a formula, e.g. if([Revolver] >= 10, 5, 2).")}</p>
          {d.effects.map((e, i) => (
            <div key={e.id} className="space-y-2 border border-line/15 bg-shade/20 p-3" data-testid="effect-row">
              <div className="flex flex-wrap items-end gap-2">
                <div>
                  <label className="label" htmlFor={`${uid}-ew-${e.id}`}>{t("Applies to")}</label>
                  <select
                    id={`${uid}-ew-${e.id}`}
                    className="input w-auto py-1.5"
                    value={e.on ?? ""}
                    data-testid="effect-scope"
                    onChange={(x) => {
                      const on = (x.target.value || undefined) as RuleEffect["on"];
                      setEffect(i, { on, tag: on ? e.tag ?? "" : undefined, target: on === "values" ? "" : e.target });
                    }}
                  >
                    <option value="">{t("One value")}</option>
                    <option value="values">{t("Every attribute and skill with a tag")}</option>
                    <option value="gear">{t("Equipped gear with a tag")}</option>
                  </select>
                </div>
                {e.on && (
                  <div className="min-w-40 flex-1">
                    <label className="label" htmlFor={`${uid}-eg-${e.id}`}>{t("Tag")}</label>
                    <input id={`${uid}-eg-${e.id}`} list={`${uid}-taglist`} className="input py-1.5" value={e.tag ?? ""} maxLength={40} placeholder={e.on === "gear" ? "Sowjetische Waffe" : "Fernkampf"} onChange={(x) => setEffect(i, { tag: x.target.value })} data-testid="effect-tag" />
                  </div>
                )}
                {e.on !== "values" && (
                  <div className="min-w-40 flex-1">
                    <label className="label" htmlFor={`${uid}-et-${e.id}`}>{t("Changes")}</label>
                    <input id={`${uid}-et-${e.id}`} list={`${uid}-names`} className="input py-1.5" value={e.target} placeholder={e.on === "gear" ? "Treffsicherheit" : "Revolver"} onChange={(x) => setEffect(i, { target: x.target.value })} />
                  </div>
                )}
                <div>
                  <label className="label" htmlFor={`${uid}-eo-${e.id}`}>{t("How")}</label>
                  <select id={`${uid}-eo-${e.id}`} className="input w-auto py-1.5" value={e.op} onChange={(x) => setEffect(i, { op: x.target.value as RuleEffect["op"] })}>
                    {OPS.map((o) => <option key={o.op} value={o.op}>{t(o.label)}</option>)}
                  </select>
                </div>
                <div className="min-w-32 flex-1">
                  <label className="label" htmlFor={`${uid}-el-${e.id}`}>{t("Shown as (optional)")}</label>
                  <input id={`${uid}-el-${e.id}`} className="input py-1.5" value={e.label ?? ""} placeholder={d.name} onChange={(x) => setEffect(i, { label: x.target.value })} />
                </div>
                <button type="button" className="btn-ghost btn-danger px-2 py-1 text-sm" onClick={() => set({ effects: d.effects.filter((_, j) => j !== i) })} aria-label={t("Remove")}>×</button>
              </div>
              <FormulaInput value={e.formula} onChange={(v) => setEffect(i, { formula: v })} names={names} placeholder="5" compact />
              {e.on === "values" && (
                <p className="text-sm text-muted" data-testid="effect-tag-hint">
                  {e.tag?.trim()
                    ? t("Reaches now: {list}", { list: [...others, asEntry].filter((o) => TAG_VALUE_KINDS.has(o.kind) && hasTag(o, e.tag)).map((o) => o.name).join(", ") || "—" })
                    : t("Give attributes or skills a tag, then pick it here. Every one with that tag changes.")}
                </p>
              )}
              {e.on === "gear" && (
                <p className="text-sm text-muted" data-testid="effect-tag-hint">
                  {t("Only for the character's weapons, armour and items with this tag that are not in the backpack. For weapons: Treffsicherheit (attack), the weapon's Fertigkeit, or Schaden (added to the damage roll). For armour: AR %, RES %, <Schadensart>resistenz (e.g. Schnittresistenz), Abdeckung %, Zustandsverlust %.")}
                  {e.tag?.trim() && <> {t("Tagged now: {list}", { list: [...others, asEntry].filter((o) => GEAR_KINDS.has(o.kind) && hasTag(o, e.tag)).map((o) => o.name).join(", ") || "—" })}</>}
                </p>
              )}
            </div>
          ))}
          <datalist id={`${uid}-taglist`}>
            {[...new Set([...others, asEntry].flatMap((o) => o.tags))].sort((a, b) => a.localeCompare(b, "de")).map((tg) => <option key={tg} value={tg} />)}
          </datalist>
          <button type="button" className="btn-ghost text-sm" onClick={() => set({ effects: [...d.effects, { id: newId(), target: "", op: "+", formula: "" }] })}>
            {t("+ Bonus or penalty")}
          </button>
          </>
        ))}

        {/* --- progression ----------------------------------------------- */}
        {isOpen("progression") && shell("progression", (
          <>
            <p className="text-sm text-muted">{t("Steps on the skill's bar. When the value reaches a step, its text shows as reached, and it can unlock another entry or an extra calculation.")}</p>
            {d.milestones.map((m, i) => (
              <div key={m.id} className="space-y-2 border border-line/15 bg-shade/20 p-3" data-testid="milestone-row">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="w-24">
                    <label className="label" htmlFor={`${uid}-ma-${m.id}`}>{t("At value")}</label>
                    <input id={`${uid}-ma-${m.id}`} type="number" className="input py-1.5" value={m.at} onChange={(x) => setMs(i, { at: Number(x.target.value) })} />
                  </div>
                  <div className="min-w-40 flex-1">
                    <label className="label" htmlFor={`${uid}-mt-${m.id}`}>{t("Title")}</label>
                    <input id={`${uid}-mt-${m.id}`} className="input py-1.5" value={m.title} maxLength={80} onChange={(x) => setMs(i, { title: x.target.value })} />
                  </div>
                  <button type="button" className="btn-ghost btn-danger px-2 py-1 text-sm" onClick={() => set({ milestones: d.milestones.filter((_, j) => j !== i) })} aria-label={t("Remove")}>×</button>
                </div>
                <textarea className="input min-h-16 py-1.5" aria-label={t("What it means")} placeholder={t("What it means")} value={m.text} maxLength={1000} onChange={(x) => setMs(i, { text: x.target.value })} />
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor={`${uid}-mu-${m.id}`}>{t("Unlocks entry")}</label>
                    <select id={`${uid}-mu-${m.id}`} className="input py-1.5" value={m.unlock ?? ""} onChange={(x) => setMs(i, { unlock: x.target.value || null })}>
                      <option value="">—</option>
                      {RULE_KINDS.map((k) => {
                        const list = others.filter((o) => o.kind === k.kind);
                        return list.length ? (
                          <optgroup key={k.kind} label={t(k.plural)}>
                            {list.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                          </optgroup>
                        ) : null;
                      })}
                    </select>
                  </div>
                  <div>
                    <p className="label">{t("Extra calculation")}</p>
                    {m.effect ? (
                      <div className="flex gap-1">
                        <input list={`${uid}-names`} className="input min-w-0 flex-1 py-1.5" aria-label={t("Changes")} placeholder={"Armor"} value={m.effect.target} onChange={(x) => setMs(i, { effect: { ...m.effect!, target: x.target.value } })} />
                        <select className="input w-auto py-1.5" aria-label={t("How")} value={m.effect.op} onChange={(x) => setMs(i, { effect: { ...m.effect!, op: x.target.value as RuleEffect["op"] } })}>
                          {OPS.map((o) => <option key={o.op} value={o.op}>{o.op}</option>)}
                        </select>
                        <button type="button" className="btn-ghost btn-danger px-2 py-1 text-sm" onClick={() => setMs(i, { effect: null })} aria-label={t("Remove")}>×</button>
                      </div>
                    ) : (
                      <button type="button" className="btn-ghost text-sm" onClick={() => setMs(i, { effect: { id: newId(), target: "", op: "+", formula: "" } })}>{t("+ Calculation")}</button>
                    )}
                  </div>
                </div>
                {m.effect && <FormulaInput value={m.effect.formula} onChange={(v) => setMs(i, { effect: { ...m.effect!, formula: v } })} names={names} placeholder="1" compact />}
                {m.effect && !isSelfEffect({ name: d.name, ref: d.ref }, m.effect) && (
                  <label className="flex items-start gap-2 text-sm" data-testid="milestone-replaces">
                    <input type="checkbox" className="mt-1" checked={!!m.replaces} onChange={(x) => setMs(i, { replaces: x.target.checked || undefined })} />
                    <span>
                      {t("Replaces earlier steps")}
                      <span className="block text-[0.8rem] text-muted">
                        {m.replaces
                          ? t("Once reached, the earlier steps on {target} stop counting: only this one does.", { target: m.effect.target || "—" })
                          : t("Off: this adds up with the earlier steps on {target}.", { target: m.effect.target || "—" })}
                      </span>
                    </span>
                  </label>
                )}
                {m.effect && d.kind === "skill" && ["treffsicherheit", "treffersicherheit", "accuracy", "schaden", "damage"].includes(m.effect.target.trim().toLowerCase())
                  && others.some((o) => o.kind === "weapon" && [d.ref, d.name].some((n) => n.trim() && String(o.data?.skill ?? "").trim().toLowerCase() === n.trim().toLowerCase())) && (
                  <p className="text-[0.8rem] text-accent" data-testid="milestone-weapon-hint">
                    {t("Treffsicherheit / Schaden from this weapon skill's steps count only for weapons that use it as their Fertigkeit, on every range tile.")}
                  </p>
                )}
                {m.effect && isSelfEffect({ name: d.name, ref: d.ref }, m.effect) && (
                  <p className="text-[0.8rem] text-accent" data-testid="milestone-check-hint">
                    {t("🎲 Points at this skill itself: added to its check roll while this is the highest step reached (the value stays as it is).")}
                  </p>
                )}
              </div>
            ))}
            <button
              type="button"
              className="btn-ghost text-sm"
              onClick={() => {
                const last = d.milestones.reduce((a, m) => Math.max(a, m.at), 0);
                set({ milestones: [...d.milestones, { id: newId(), at: Math.min(max, last + 5), title: "", text: "", unlock: null, effect: null }] });
              }}
            >
              {t("+ Step")}
            </button>
          </>
        ))}

        {/* --- drop zone: drag a building block here (or click it) -------- */}
        {free.length > 0 && (
          <div
            className={`border-2 border-dashed p-4 text-center transition ${dropOver ? "border-crimson bg-crimson/10" : "border-line/25"}`}
            onDragOver={(e) => { const ty = [...e.dataTransfer.types]; if (ty.includes("application/x-gwa-block") || ty.includes("text/plain")) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; setDropOver(true); } }}
            onDragLeave={() => setDropOver(false)}
            onDrop={(e) => { e.preventDefault(); setDropOver(false); const id = (e.dataTransfer.getData("application/x-gwa-block") || e.dataTransfer.getData("text/plain").replace(/^gwa-block:/, "")) as BlockId; if (BLOCKS.some((b) => b.id === id)) addBlock(id); }}
            data-testid="block-drop"
          >
            <p className="font-sc text-muted">{t("Drag a building block here to add it")}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5 xl:hidden">
              {free.map((b) => <button key={b.id} type="button" className="chip cursor-pointer font-sc hover:border-crimson" onClick={() => addBlock(b.id)}>+ {b.title}</button>)}
            </div>
          </div>
        )}

        <datalist id={`${uid}-names`}>
          {names.map((n) => <option key={n.name} value={n.name} />)}
        </datalist>

        <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 border border-border bg-panel-2/95 p-3 backdrop-blur">
          <button type="button" className="btn" onClick={save} disabled={saving || uploading}>{saving ? t("Saving…") : t("Save entry")}</button>
          {msg?.ok && <span className="text-sm text-good">{t("Saved.")}</span>}
          {msg?.error && <span className="text-sm text-bad">{msg.error}</span>}
          <form
            action={deleteEntry.bind(null, campaignId, entry.id)}
            className="ml-auto"
            onSubmit={(e) => { if (!window.confirm(t("Delete {name} for good?", { name: entry.name }))) e.preventDefault(); }}
          >
            <button className="btn-ghost btn-danger">{t("Delete entry")}</button>
          </form>
        </div>
      </div>

      {/* --- preview -------------------------------------------------- */}
      <aside className="space-y-4 xl:sticky xl:top-20 xl:self-start">
        {free.length > 0 && (
          <div className="hidden border border-border bg-panel-2 p-3 xl:block" data-testid="block-palette">
            <h2 className="font-sc text-lg tracking-wider text-muted">{t("Building blocks")}</h2>
            <p className="mb-2 text-[0.8rem] text-muted">{t("Drag into the entry, or click. Only what you add is shown.")}</p>
            <ul className="space-y-1.5">
              {free.map((b) => (
                <li key={b.id}>
                  <button
                    type="button"
                    draggable
                    onDragStart={(e) => { e.dataTransfer.setData("application/x-gwa-block", b.id); e.dataTransfer.setData("text/plain", `gwa-block:${b.id}`); e.dataTransfer.effectAllowed = "copy"; }}
                    onClick={() => addBlock(b.id)}
                    className="flex w-full cursor-grab items-start gap-2 border border-line/15 bg-panel px-2 py-1.5 text-left transition hover:border-crimson active:cursor-grabbing"
                    data-testid={`block-${b.id}`}
                  >
                    <span className="text-muted" aria-hidden>⠿</span>
                    <span className="min-w-0">
                      <b className="block font-head leading-tight">{b.title}</b>
                      <small className="block text-[0.8rem] text-muted">{b.hint}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <h2 className="text-2xl font-bold">{t("Preview")}</h2>
        <div className="max-w-56">
          <RuleCard entry={asEntry} iconUrl={icon.url} kindLabel={t(kindInfo.title)} />
        </div>
        {d.kind === "skill" && (
          <div className="card space-y-3">
            <SkillBar label={d.name || "—"} value={shownValue} base={tryValue ?? me?.base ?? 0} max={max} milestones={d.milestones} />
            {affecting.length > 0 && (
              <div className="space-y-1">
                <p className="label">{t("The sample hero has")}</p>
                {affecting.map((o) => (
                  <label key={o.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--crimson)]"
                      checked={testOwned.includes(o.id)}
                      onChange={(e) => { setTryValue(null); setTestOwned((xs) => (e.target.checked ? [...xs, o.id] : xs.filter((x) => x !== o.id))); }}
                    />
                    {o.name}
                    <span className="font-mono text-[0.8rem] text-muted">
                      {o.effects.filter(reaches).map((x) => `${x.op}${x.formula}${x.on ? ` 🏷 ${x.tag}` : ""}`).join(" ")}
                    </span>
                  </label>
                ))}
              </div>
            )}
            <label className="block text-sm">
              <span className="label">{t("Try a value")}</span>
              <input type="range" min={0} max={max} step={1} value={shownValue} onChange={(e) => setTryValue(Number(e.target.value))} className="w-full accent-[var(--crimson)]" />
            </label>
            {d.milestones.length > 0 && (
              <ProgressionTrack
                value={shownValue}
                base={tryValue ?? me?.base ?? 0}
                max={max}
                milestones={[...d.milestones].sort((a, b) => a.at - b.at)}
                unlockName={unlockName}
                reachedText={t("Reached")}
                replacedText={t("replaced")}
                nextText={t("Next")}
                self={[d.name, d.ref]}
                checkText={t("Check")}
              />
            )}
          </div>
        )}
        {me && me.parts.length > 0 && (
          <div className="card space-y-1 text-sm">
            <p className="label">{t("Sample hero: how the value is made")}</p>
            <p>{t("Base")} <b>{Math.round(me.base * 100) / 100}</b></p>
            {me.parts.map((p, i) => <p key={i}>{p.op} {Math.round(p.amount * 100) / 100} <span className="text-muted">({p.label})</span></p>)}
            <p className="border-t border-line/15 pt-1">= <b>{Math.round(me.value * 100) / 100}</b></p>
          </div>
        )}
        {result.problems.length > 0 && (
          <div className="card space-y-1 border-bad/50 text-sm">
            <p className="label text-bad">{t("Problems in the rules")}</p>
            {result.problems.slice(0, 8).map((p) => <p key={p} className="text-bad">{p}</p>)}
          </div>
        )}
      </aside>
    </div>
  );
}
