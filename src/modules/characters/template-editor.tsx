"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { SAMPLE_CHARACTER } from "./sample-character";
import { CharacterOverview, FullSheet } from "./sheet-blocks";
import { deleteTemplate, saveTemplate } from "./template-actions";
import { BLOCK_KINDS, newBlockId, type BlockKind, type SheetBlock, type SheetRules, type SheetTemplate } from "./templates";

/**
 * GM side: design a character sheet template. Blocks in order, each with a
 * title and an "on the overview" switch; "Own values" blocks get their own
 * named fields. A preview with a made-up hero shows the result.
 */
export function TemplateEditor({
  campaignId,
  template,
  usedBy,
  ruleTags = [],
}: {
  campaignId: string;
  template: SheetTemplate;
  usedBy: number;
  /** Tags of the campaign's rules entries, with how many entries carry each. */
  ruleTags?: { tag: string; n: number }[];
}) {
  const t = useT();
  const uid = useId();
  const router = useRouter();
  const [name, setName] = useState(template.name);
  const [description, setDescription] = useState(template.description);
  const [published, setPublished] = useState(template.published);
  const [blocks, setBlocks] = useState<SheetBlock[]>(template.layout.blocks);
  const [rules, setRules] = useState<SheetRules>(template.layout.rules ?? { mode: "all", tags: [] });
  const [adding, setAdding] = useState<BlockKind>("fields");
  const [preview, setPreview] = useState<"overview" | "full">("overview");
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string } | null>(null);
  const [saving, startSaving] = useTransition();
  const kindTitle = (k: BlockKind) => t(BLOCK_KINDS.find((b) => b.kind === k)!.title);

  const dirty = () => setMsg(null);
  function update(i: number, patch: Partial<SheetBlock>) {
    setBlocks((bs) => bs.map((b, j) => (j === i ? { ...b, ...patch } : b)));
    dirty();
  }
  function move(i: number, by: number) {
    setBlocks((bs) => {
      const j = i + by;
      if (j < 0 || j >= bs.length) return bs;
      const next = [...bs];
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });
    dirty();
  }
  function remove(i: number) {
    setBlocks((bs) => bs.filter((_, j) => j !== i));
    dirty();
  }
  function add() {
    const def = BLOCK_KINDS.find((b) => b.kind === adding)!;
    const block: SheetBlock = { id: newBlockId(), kind: adding, title: def.title, overview: false };
    if (adding === "fields") block.fields = [{ id: newBlockId(), label: "", type: "number" }];
    setBlocks((bs) => [...bs, block]);
    dirty();
  }
  function save() {
    startSaving(async () => {
      const res = await saveTemplate(campaignId, template.id, { name, description, published, layout: { blocks, rules } });
      if (res.error) return setMsg({ error: res.error });
      if (res.layout) {
        setBlocks(res.layout.blocks);
        setRules(res.layout.rules ?? { mode: "all", tags: [] });
      }
      setMsg({ ok: true });
      router.refresh();
    });
  }

  const layout = { blocks };
  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        <section className="card space-y-4">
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
        </section>

        <section className="space-y-3">
          <h2 className="text-2xl font-bold">{t("Blocks")}</h2>
          <p className="text-sm text-muted">{t("Top to bottom as they appear. \"Overview\" = also on the small character overview.")}</p>
          {blocks.length === 0 && <p className="text-sm text-muted">{t("No blocks yet. Add one below.")}</p>}
          <ol className="space-y-2">
            {blocks.map((b, i) => (
              <li key={b.id} className="border border-border bg-panel p-3" data-testid="template-block">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="chip text-accent">{kindTitle(b.kind)}</span>
                  <input
                    className="input min-w-40 flex-1 py-1.5"
                    aria-label={t("Title")}
                    value={b.title}
                    maxLength={80}
                    onChange={(e) => update(i, { title: e.target.value })}
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <label className="mr-auto flex items-center gap-2">
                    <input type="checkbox" checked={b.overview} onChange={(e) => update(i, { overview: e.target.checked })} className="size-4 accent-[var(--crimson)]" />
                    {t("Overview")}
                  </label>
                  <button type="button" className="btn-ghost px-2 py-0.5 text-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("Move up")}>↑</button>
                  <button type="button" className="btn-ghost px-2 py-0.5 text-sm" disabled={i === blocks.length - 1} onClick={() => move(i, 1)} aria-label={t("Move down")}>↓</button>
                  <button type="button" className="btn-ghost btn-danger px-2 py-0.5 text-sm" onClick={() => remove(i)}>{t("Remove")}</button>
                </div>
                {b.kind === "fields" && (
                  <div className="mt-3 space-y-2 border-t border-border pt-3">
                    {(b.fields ?? []).map((f, k) => (
                      <div key={f.id} className="flex flex-wrap items-center gap-2">
                        <input
                          className="input min-w-32 flex-1 py-1.5"
                          aria-label={t("Value name")}
                          placeholder={t("e.g. Willpower")}
                          value={f.label}
                          maxLength={60}
                          onChange={(e) => update(i, { fields: b.fields!.map((x, n) => (n === k ? { ...x, label: e.target.value } : x)) })}
                        />
                        <select
                          className="input w-auto py-1.5"
                          aria-label={t("Kind of value")}
                          value={f.type}
                          onChange={(e) => update(i, { fields: b.fields!.map((x, n) => (n === k ? { ...x, type: e.target.value as "number" | "text" } : x)) })}
                        >
                          <option value="number">{t("Number")}</option>
                          <option value="text">{t("Short text")}</option>
                        </select>
                        <button type="button" className="btn-ghost btn-danger px-2 py-0.5 text-sm" onClick={() => update(i, { fields: b.fields!.filter((_, n) => n !== k) })} aria-label={t("Remove value")}>×</button>
                      </div>
                    ))}
                    <button type="button" className="btn-ghost px-3 py-0.5 text-sm" onClick={() => update(i, { fields: [...(b.fields ?? []), { id: newBlockId(), label: "", type: "number" }] })}>
                      {t("+ Value")}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ol>
          <div className="card space-y-2">
            <label className="label" htmlFor={`${uid}-add`}>{t("Add a block")}</label>
            <div className="flex flex-wrap gap-2">
              <select id={`${uid}-add`} className="input w-auto flex-1" value={adding} onChange={(e) => setAdding(e.target.value as BlockKind)}>
                {BLOCK_KINDS.map((k) => <option key={k.kind} value={k.kind}>{t(k.title)}</option>)}
              </select>
              <button type="button" className="btn-ghost" onClick={add}>{t("Add")}</button>
            </div>
            <p className="text-sm text-muted">{t(BLOCK_KINDS.find((k) => k.kind === adding)!.hint)}</p>
          </div>
        </section>

        <section className="card space-y-3" data-testid="sheet-rules">
          <h2 className="text-2xl font-bold">{t("Rules this sheet uses")}</h2>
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
        </section>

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

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-bold">{t("Preview")}</h2>
          <div className="flex gap-1" role="tablist">
            {(["overview", "full"] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={preview === p}
                onClick={() => setPreview(p)}
                className={`chip ${preview === p ? "border-accent text-accent" : "text-muted hover:text-foreground"}`}
              >
                {p === "overview" ? t("Overview") : t("Full sheet")}
              </button>
            ))}
          </div>
        </div>
        <p className="text-sm text-muted">{t("With a made-up hero. Unsaved changes show here right away.")}</p>
        <div className="border border-dashed border-border p-3">
          {preview === "overview"
            ? <CharacterOverview c={SAMPLE_CHARACTER} layout={layout} url={null} />
            : <FullSheet c={SAMPLE_CHARACTER} layout={layout} url={null} templateName={name || template.name} ownerName="—" />}
        </div>
      </section>
    </div>
  );
}
