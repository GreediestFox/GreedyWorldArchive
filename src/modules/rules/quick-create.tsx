"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import { quickCreate, quickCreateMany } from "./actions";
import { CHOICE_LABELS, KIND_FIELDS, RULE_KINDS, type RuleKind } from "./types";

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

/** Puts a picture into the campaign's rules folder; returns its path. */
async function uploadIcon(campaignId: string, file: File): Promise<{ path?: string; error?: string }> {
  const ext = EXT[file.type];
  if (!ext) return { error: "type" };
  if (file.size > 3 * 1024 * 1024) return { error: "size" };
  const path = `${campaignId}/rules/icons/new-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await createClient().storage.from(STORAGE_BUCKET).upload(path, file, { contentType: file.type });
  return error ? { error: error.message } : { path };
}

/** "revolver_m1895-final.png" → "Revolver M1895 final" */
const nameFromFile = (f: File) => {
  const s = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return s.charAt(0).toLocaleUpperCase("de") + s.slice(1);
};

/**
 * GM: make an entry with few clicks. Pick the kind (the folder you are in),
 * drop a picture, type a name and the kind's own values, done. Several
 * pictures dropped at once make one entry each, named after the files.
 */
export function QuickCreate({
  campaignId,
  kind: startKind,
  refOptions,
  allTags,
  folderTag,
}: {
  campaignId: string;
  kind: RuleKind;
  /** Reference names per kind, for fields that point at another entry. */
  refOptions: Partial<Record<RuleKind, string[]>>;
  allTags: string[];
  /** Tags filtered on right now: new entries get them, so they land in view. */
  folderTag?: string[];
}) {
  const t = useT();
  const uid = useId();
  const router = useRouter();
  const [kind, setKind] = useState<RuleKind>(startKind);
  const [name, setName] = useState("");
  const [short, setShort] = useState("");
  const [data, setData] = useState<Record<string, string>>({});
  const [tags, setTags] = useState<string[]>(folderTag ?? []);
  const [tagText, setTagText] = useState("");
  const [icon, setIcon] = useState<{ path: string; url: string } | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok?: React.ReactNode; error?: string } | null>(null);
  const [pending, start] = useTransition();
  const [more, setMore] = useState(false);
  const [moreFields, setMoreFields] = useState(false);

  // The kind changes with the folder (the panel stays mounted between folders).
  const [seenKind, setSeenKind] = useState(startKind);
  if (seenKind !== startKind) { setSeenKind(startKind); setKind(startKind); setData({}); setTags(folderTag ?? []); }

  const fields = KIND_FIELDS[kind];
  const kindInfo = RULE_KINDS.find((k) => k.kind === kind)!;
  const errText = (e: string) => (e === "type" ? t("Use a PNG, JPG, WebP or GIF picture.") : e === "size" ? t("Keep the picture under 3 MB.") : /row-level security/i.test(e) ? t("Only the GM can change the rules. If you are the GM, unlock the GM side with your GM password and reload the page.") : e);

  async function oneIcon(f: File) {
    setMsg(null);
    setBusy(t("Uploading…"));
    const r = await uploadIcon(campaignId, f);
    setBusy(null);
    if (r.error) return setMsg({ error: errText(r.error) });
    setIcon({ path: r.path!, url: URL.createObjectURL(f) });
    if (!name.trim()) setName(nameFromFile(f));
  }

  async function manyIcons(files: File[]) {
    setMsg(null);
    const items: { name: string; icon_path: string }[] = [];
    for (const [i, f] of files.entries()) {
      setBusy(t("Uploading {n} of {total}…", { n: i + 1, total: files.length }));
      const r = await uploadIcon(campaignId, f);
      if (r.error) { setBusy(null); return setMsg({ error: `${f.name}: ${errText(r.error)}` }); }
      items.push({ name: nameFromFile(f), icon_path: r.path! });
    }
    setBusy(t("Creating entries…"));
    const res = await quickCreateMany(campaignId, kind, items, tags);
    setBusy(null);
    if (res.error) return setMsg({ error: res.error });
    setMsg({ ok: t("{n} entries added.", { n: res.added ?? 0 }) });
    router.refresh();
  }

  function onFiles(list: FileList | null) {
    const files = [...(list ?? [])].filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    if (files.length === 1) void oneIcon(files[0]);
    else void manyIcons(files);
  }

  function create(open: boolean) {
    setMsg(null);
    const allTagsNow = [...tags, ...tagText.split(",")].map((s) => s.trim()).filter(Boolean);
    start(async () => {
      const res = await quickCreate(campaignId, { kind, name, ref: name, short_desc: short, data, tags: allTagsNow, icon_path: icon?.path ?? null });
      if (res.error || !res.id) return setMsg({ error: res.error ?? "?" });
      if (open) return router.push(`/gm/${campaignId}/rules/${res.id}`);
      setMsg({ ok: <>{t("{name} added.", { name })} <Link href={`/gm/${campaignId}/rules/${res.id}`} className="text-accent underline">{t("Edit")}</Link></> });
      setName(""); setShort(""); setData({}); setIcon(null); setTagText("");
      router.refresh();
    });
  }

  const pickTag = (tg: string) => setTags((xs) => (xs.includes(tg) ? xs.filter((x) => x !== tg) : [...xs, tg]));

  return (
    <div className="space-y-3" data-testid="quick-create">
      <div>
        <label className="label" htmlFor={`${uid}-kind`}>{t("Kind")}</label>
        <select id={`${uid}-kind`} className="input py-1.5" value={kind} onChange={(e) => { setKind(e.target.value as RuleKind); setData({}); }}>
          {RULE_KINDS.map((k) => <option key={k.kind} value={k.kind}>{t(k.title)}</option>)}
        </select>
      </div>

      {/* Drop zone: one picture = this entry's icon; several = one entry each. */}
      <label
        className={`rules-thumb relative flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1 border-2 border-dashed p-2 text-center text-sm transition ${over ? "border-crimson bg-crimson/10" : "border-line/30 hover:border-crimson"}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(e.dataTransfer.files); }}
        data-testid="quick-drop"
      >
        {icon ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={icon.url} alt="" className="size-20 object-contain" />
        ) : (
          <span className="font-head text-3xl text-muted" aria-hidden>⇩</span>
        )}
        <span className="text-muted">{busy ?? (icon ? t("Drop another picture to change it") : t("Drop a picture here, or click"))}</span>
        <span className="text-[0.8rem] text-muted/80">{t("Several pictures: one entry each, named after the file")}</span>
        <input type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
      </label>

      <div>
        <label className="label" htmlFor={`${uid}-name`}>{t("Name")}</label>
        <input id={`${uid}-name`} className="input py-1.5" maxLength={80} value={name} placeholder={kind === "weapon" ? "Revolver" : kind === "skill" ? "Schleichen" : ""} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && name.trim()) create(false); }} data-testid="quick-name" />
      </div>

      {fields.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {fields.filter((_, i) => moreFields || i < 3).map((f) => (
            <div key={f.key} className={f.type === "ref" || f.type === "text" ? "col-span-2" : ""}>
              <label className="label" htmlFor={`${uid}-f-${f.key}`}>{t(f.label)}</label>
              {f.type === "ref" || f.type === "choice" ? (
                <select id={`${uid}-f-${f.key}`} className="input py-1.5" value={data[f.key] ?? ""} onChange={(e) => setData({ ...data, [f.key]: e.target.value })}>
                  <option value="">—</option>
                  {(f.type === "ref" ? refOptions[f.refKind!] ?? [] : f.options ?? []).filter(Boolean).map((o) => <option key={o} value={o}>{f.type === "choice" ? t(CHOICE_LABELS[o] ?? o) : o}</option>)}
                </select>
              ) : (
                <input id={`${uid}-f-${f.key}`} className="input py-1.5" inputMode={f.type === "number" ? "decimal" : undefined} value={data[f.key] ?? ""} onChange={(e) => setData({ ...data, [f.key]: e.target.value })} />
              )}
            </div>
          ))}
        </div>
      )}

      {fields.length > 3 && !moreFields && (
        <button type="button" className="block text-sm text-accent hover:underline" onClick={() => setMoreFields(true)}>{t("+ {n} more values", { n: fields.length - 3 })}</button>
      )}

      {more ? (
        <>
          <div>
            <label className="label" htmlFor={`${uid}-short`}>{t("Short description")}</label>
            <textarea id={`${uid}-short`} className="input min-h-14 py-1.5" maxLength={500} value={short} onChange={(e) => setShort(e.target.value)} />
          </div>
          <div>
            <p className="label">{t("Tags")}</p>
            <div className="flex flex-wrap gap-1">
              {[...new Set([...allTags, ...tags])].slice(0, 40).map((tg) => (
                <button key={tg} type="button" onClick={() => pickTag(tg)} aria-pressed={tags.includes(tg)} className={`chip cursor-pointer font-sc text-[0.8rem] ${tags.includes(tg) ? "border-crimson bg-crimson text-on-accent" : "hover:border-crimson"}`}>{tg}</button>
              ))}
            </div>
            <input className="input mt-1 py-1" aria-label={t("New tags (comma between)")} placeholder={t("New tags (comma between)")} value={tagText} onChange={(e) => setTagText(e.target.value)} />
          </div>
        </>
      ) : (
        <button type="button" className="text-sm text-accent hover:underline" onClick={() => setMore(true)}>{t("+ Description and tags")}</button>
      )}

      <div className="flex gap-2">
        <button type="button" className="btn flex-1 px-2" disabled={pending || !!busy || !name.trim()} onClick={() => create(false)} data-testid="quick-add">{t("Create")}</button>
        <button type="button" className="btn-ghost flex-1 px-2 text-sm" disabled={pending || !!busy || !name.trim()} onClick={() => create(true)}>{t("Create and edit")}</button>
      </div>
      {msg?.ok && <p className="text-sm text-good" data-testid="quick-ok">{msg.ok}</p>}
      {msg?.error && <p className="text-sm text-bad">{msg.error}</p>}
      <p className="text-[0.8rem] text-muted">{t(kindInfo.hint)}</p>
    </div>
  );
}
