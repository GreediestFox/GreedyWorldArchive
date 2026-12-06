"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { parseTags } from "@/modules/library/files";
import {
  ENTRY_SECTIONS,
  SIZES,
  SIZE_CELLS,
  averageHp,
  emptySheet,
  parseStatBlocks,
  sheetFields,
  type CreatureSheet,
  type Entry,
} from "@/modules/bestiary/statblock";
import { createClient } from "@/lib/supabase/client";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import { ABILITIES, abilityModifier } from "@/lib/types";
import { CreatureToken, StatBlock } from "./stat-block";
import { useT } from "@/i18n/client";

const TOKEN_COLORS = ["#b3162a", "#7a1020", "#5d6b2f", "#2f5d6b", "#6b2f5d", "#8a6a2a", "#3a3a3a", "#c9c2b0"];
const IMAGE_TYPES = "image/png,image/jpeg,image/webp";
const MAX_IMAGE = 5 * 1024 * 1024;
const MAX_PDF = 50 * 1024 * 1024;

type Existing = {
  id: string;
  sheet: CreatureSheet;
  visible: boolean;
  tokenImagePath: string | null;
  tokenImageUrl: string | null;
  sourcePdfPath: string | null;
};

export function CreatureEditor({ campaignId, existing }: { campaignId: string; existing?: Existing }) {
  const t = useT();
  const router = useRouter();
  const uid = useId();
  const [sheet, setSheet] = useState<CreatureSheet>(existing?.sheet ?? emptySheet());
  const [visible, setVisible] = useState(existing?.visible ?? false);
  const [tagText, setTagText] = useState((existing?.sheet.tags ?? []).join(", "));
  const [image, setImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(existing?.tokenImageUrl ?? null);
  const [dropImage, setDropImage] = useState(false);
  const [sourcePdf, setSourcePdf] = useState<File | null>(null);
  const [pasted, setPasted] = useState("");
  const [found, setFound] = useState<CreatureSheet[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const set = <K extends keyof CreatureSheet>(key: K, value: CreatureSheet[K]) => setSheet((s) => ({ ...s, [key]: value }));

  // --- Converting -----------------------------------------------------------
  function applySheet(s: CreatureSheet) {
    // Keep the token look already chosen unless the import sets a size.
    setSheet((old) => ({ ...s, role: old.role, token_color: old.token_color, token_label: old.token_label }));
    setTagText(s.tags.join(", "));
    setNote(t("Filled in \"{name}\". Check the sheet and save.", { name: s.name }));
  }

  function convertText(text: string, pdf: File | null) {
    const sheets = parseStatBlocks(text);
    setSourcePdf(pdf);
    if (!sheets.length) {
      setError(t("No stat block found in that text. You can still fill the sheet in by hand."));
      return;
    }
    if (sheets.length === 1) {
      setFound([]);
      applySheet(sheets[0]);
    } else {
      setFound(sheets);
      setNote(t("Found {n} creatures. Pick one to edit, or save them all at once.", { n: sheets.length }));
    }
  }

  async function onPdf(file: File) {
    setError(null);
    setNote(null);
    if (file.size > MAX_PDF) return setError(t("That PDF is over 50 MB."));
    setBusy(t("Reading the PDF…"));
    try {
      const { pdfToText } = await import("@/modules/bestiary/pdf-text");
      const text = await pdfToText(file);
      if (!text) {
        setError(t("This PDF has no text in it (it is probably a scan). Type the stat block into the box instead."));
      } else {
        setPasted(text);
        convertText(text, file);
      }
    } catch (e) {
      console.error(e);
      setError(t("Could not read that PDF."));
    } finally {
      setBusy(null);
    }
  }
  // --- Saving ---------------------------------------------------------------
  async function uploadSource(supabase: ReturnType<typeof createClient>, id: string) {
    if (!sourcePdf) return existing?.sourcePdfPath ?? null;
    const path = `${campaignId}/bestiary/sources/${id}-${Date.now()}.pdf`;
    const { error: e } = await supabase.storage.from(STORAGE_BUCKET).upload(path, sourcePdf, { contentType: "application/pdf" });
    if (e) throw new Error(t("PDF upload failed: {error}", { error: e.message }));
    return path;
  }

  async function save() {
    setError(null);
    setBusy(t("Saving…"));
    const supabase = createClient();
    const id = existing?.id ?? crypto.randomUUID();
    try {
      let tokenPath = dropImage ? null : (existing?.tokenImagePath ?? null);
      if (image) {
        const ext = image.type === "image/png" ? "png" : image.type === "image/webp" ? "webp" : "jpg";
        tokenPath = `${campaignId}/bestiary/tokens/${id}-${Date.now()}.${ext}`;
        const { error: e } = await supabase.storage.from(STORAGE_BUCKET).upload(tokenPath, image, { contentType: image.type });
        if (e) throw new Error(t("Token picture upload failed: {error}", { error: e.message }));
      }
      const sourcePath = await uploadSource(supabase, id);
      const row = {
        ...sheetFields({ ...sheet, tags: parseTags(tagText) }),
        id,
        campaign_id: campaignId,
        visible_to_players: visible,
        token_image_path: tokenPath,
        source_pdf_path: sourcePath,
      };
      const { error: e } = existing
        ? await supabase.from("creatures").update(row).eq("id", id)
        : await supabase.from("creatures").insert(row);
      if (e) throw new Error(e.message);
      // Tidy up pictures and PDFs that were replaced.
      const old = [
        existing?.tokenImagePath !== tokenPath ? existing?.tokenImagePath : null,
        existing?.sourcePdfPath !== sourcePath ? existing?.sourcePdfPath : null,
      ].filter((p): p is string => !!p);
      if (old.length) await supabase.storage.from(STORAGE_BUCKET).remove(old);
      router.push(`/campaigns/${campaignId}/bestiary/${id}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Could not save."));
      setBusy(null);
    }
  }

  async function saveAll() {
    setError(null);
    setBusy(t("Saving {n} creatures…", { n: found.length }));
    const supabase = createClient();
    try {
      const batch = crypto.randomUUID();
      const sourcePath = await uploadSource(supabase, batch);
      const rows = found.map((s) => ({
        ...sheetFields({ ...s, role: sheet.role, token_color: sheet.token_color }),
        campaign_id: campaignId,
        visible_to_players: false,
        source_pdf_path: sourcePath,
      }));
      const { error: e } = await supabase.from("creatures").insert(rows);
      if (e) throw new Error(e.message);
      router.push(`/campaigns/${campaignId}/bestiary`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Could not save."));
      setBusy(null);
    }
  }

  const avg = averageHp(sheet.hit_dice);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_420px]">
      <div className="min-w-0 space-y-6">
        {/* Convert */}
        <section className="card space-y-3 border-l-[3px] border-l-crimson">
          <h2 className="text-2xl font-bold">{t("Convert a stat block")}</h2>
          <p className="text-sm text-muted">
            {t("Upload a PDF of a stat block, or paste its text. 5e layouts (2014 and 2024) are read into the sheet below, where you can fix anything before saving. A PDF with several creatures gives you a list to choose from.")}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor={`${uid}-pdf`} className="btn-ghost cursor-pointer">{t("Choose a PDF…")}</label>
            <input
              id={`${uid}-pdf`}
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                if (f) void onPdf(f);
                e.currentTarget.value = "";
              }}
            />
            {sourcePdf && <span className="text-sm text-muted">{t("Source kept with the sheet:")} {sourcePdf.name}</span>}
          </div>
          <label htmlFor={`${uid}-paste`} className="label">{t("…or paste the text")}</label>
          <textarea
            id={`${uid}-paste`}
            className="input font-mono text-sm"
            rows={5}
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder={"Goblin Skirmisher\nSmall humanoid, neutral evil\nArmor Class 15 (leather armor, shield)\nHit Points 7 (2d6)\n…"}
          />
          <button type="button" className="btn-ghost" disabled={!pasted.trim()} onClick={() => { setError(null); convertText(pasted, sourcePdf); }}>
            {t("Convert the text")}
          </button>
          {found.length > 1 && (
            <div className="space-y-2 border-t border-line/10 pt-3">
              <ul className="space-y-1.5">
                {found.map((s, i) => (
                  <li key={i} className="flex items-center justify-between gap-2 border border-line/10 bg-shade/30 px-3 py-1.5">
                    <span>
                      <b className="font-head">{s.name || t("Unnamed")}</b>{" "}
                      <span className="text-sm text-muted">{t("AC")} {s.armor_class} {t("· HP")} {s.hp_max}{s.challenge ? ` · CR ${s.challenge.split(" ")[0]}` : ""}</span>
                    </span>
                    <button type="button" className="btn-ghost px-3 py-0.5 text-sm" onClick={() => applySheet(s)}>{t("Edit this one")}</button>
                  </li>
                ))}
              </ul>
              {!existing && (
                <button type="button" className="btn w-full" disabled={!!busy} onClick={saveAll}>
                  {t("Save all")} {found.length} {t("to the bestiary")}
                </button>
              )}
            </div>
          )}
        </section>

        {/* Sheet */}
        <section className="card space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <Field label={t("Name")} className="min-w-48 flex-1">
              {(id) => <input id={id} className="input" value={sheet.name} maxLength={100} required onChange={(e) => set("name", e.target.value)} />}
            </Field>
            <div role="radiogroup" aria-label={t("Kind")} className="flex">
              {(["enemy", "npc"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={sheet.role === r}
                  onClick={() => set("role", r)}
                  className={`btn-ghost ${sheet.role === r ? "bg-crimson text-on-accent" : ""}`}
                >
                  {r === "enemy" ? t("Enemy") : t("NPC")}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-[140px_1fr_1fr]">
            <Field label={t("Size")}>
              {(id) => (
                <select
                  id={id}
                  className="input"
                  value={sheet.size}
                  onChange={(e) => setSheet((s) => ({ ...s, size: e.target.value, token_size: SIZE_CELLS[e.target.value] ?? s.token_size }))}
                >
                  {SIZES.map((s) => <option key={s} value={s}>{t(s)}</option>)}
                </select>
              )}
            </Field>
            <Field label={t("Type")}>
              {(id) => <input id={id} className="input" value={sheet.creature_type} placeholder={t("humanoid (goblinoid)")} onChange={(e) => set("creature_type", e.target.value)} />}
            </Field>
            <Field label={t("Alignment")}>
              {(id) => <input id={id} className="input" value={sheet.alignment} placeholder={t("neutral evil")} onChange={(e) => set("alignment", e.target.value)} />}
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-[90px_1fr_90px_1fr]">
            <Field label={t("AC")}>
              {(id) => <input id={id} type="number" className="input" value={sheet.armor_class} onChange={(e) => set("armor_class", Number(e.target.value))} />}
            </Field>
            <Field label={t("Armour")}>
              {(id) => <input id={id} className="input" value={sheet.armor_note} placeholder={t("natural armor")} onChange={(e) => set("armor_note", e.target.value)} />}
            </Field>
            <Field label={t("HP")}>
              {(id) => <input id={id} type="number" className="input" value={sheet.hp_max} onChange={(e) => set("hp_max", Number(e.target.value))} />}
            </Field>
            <Field label={t("Hit dice")}>
              {(id) => (
                <div className="flex gap-1">
                  <input id={id} className="input" value={sheet.hit_dice} placeholder="4d8 + 8" onChange={(e) => set("hit_dice", e.target.value)} />
                  {avg !== null && avg !== sheet.hp_max && (
                    <button type="button" className="btn-ghost shrink-0 px-2 text-sm" title={t("Use the average")} onClick={() => set("hp_max", Math.max(1, avg))}>
                      = {avg}
                    </button>
                  )}
                </div>
              )}
            </Field>
          </div>
          <Field label={t("Speed")}>
            {(id) => <input id={id} className="input" value={sheet.speed} onChange={(e) => set("speed", e.target.value)} />}
          </Field>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {ABILITIES.map((a) => (
              <Field key={a} label={`${t(a.toUpperCase())} ${abilityModifier(sheet.abilities[a])}`}>
                {(id) => (
                  <input
                    id={id}
                    type="number"
                    min={1}
                    max={30}
                    className="input text-center"
                    value={sheet.abilities[a]}
                    onChange={(e) => set("abilities", { ...sheet.abilities, [a]: Number(e.target.value) })}
                  />
                )}
              </Field>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {([
              ["saving_throws", "Saving throws", "Dex +4, Wis +2"],
              ["skills", "Skills", "Perception +4, Stealth +6"],
              ["damage_vulnerabilities", "Damage vulnerabilities", ""],
              ["damage_resistances", "Damage resistances", ""],
              ["damage_immunities", "Damage immunities", ""],
              ["condition_immunities", "Condition immunities", ""],
              ["senses", "Senses", "darkvision 60 ft., passive Perception 12"],
              ["languages", "Languages", "Common, Goblin"],
              ["challenge", "Challenge", "1/4 (50 XP)"],
            ] as const).map(([key, label, ph]) => (
              <Field key={key} label={t(label)}>
                {(id) => <input id={id} className="input" value={sheet[key]} placeholder={ph} onChange={(e) => set(key, e.target.value)} />}
              </Field>
            ))}
          </div>
        </section>

        {ENTRY_SECTIONS.map(([key, title]) => (
          <Entries key={key} title={t(title)} list={sheet[key]} onChange={(list) => set(key, list)} />
        ))}

        <section className="card space-y-3">
          <Field label={t("Notes and description (only on this sheet)")}>
            {(id) => <textarea id={id} className="input" rows={4} value={sheet.description} onChange={(e) => set("description", e.target.value)} />}
          </Field>
          <Field label={t("Tags (comma separated)")}>
            {(id) => <input id={id} className="input" value={tagText} placeholder={t("Northreach, bandits, act I")} onChange={(e) => setTagText(e.target.value)} />}
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /> {t("Players can read this sheet")}
          </label>
        </section>
      </div>

      {/* Token and preview */}
      <aside className="space-y-6 lg:sticky lg:top-20 lg:self-start">
        <section className="card space-y-3">
          <h2 className="text-2xl font-bold">{t("Token")}</h2>
          <div className="flex items-center gap-5">
            <CreatureToken sheet={sheet} imageUrl={dropImage ? null : imagePreview} size={88} />
            <div className="min-w-0 flex-1 space-y-2">
              <label htmlFor={`${uid}-img`} className="btn-ghost w-full cursor-pointer">
                {imagePreview && !dropImage ? t("Change picture…") : t("Upload a picture…")}
              </label>
              <input
                id={`${uid}-img`}
                type="file"
                accept={IMAGE_TYPES}
                className="sr-only"
                onChange={(e) => {
                  const f = e.currentTarget.files?.[0];
                  e.currentTarget.value = "";
                  if (!f) return;
                  if (f.size > MAX_IMAGE) return setError("Token pictures can be up to 5 MB.");
                  setImage(f);
                  if (imagePreview?.startsWith("blob:")) URL.revokeObjectURL(imagePreview);
                  setImagePreview(URL.createObjectURL(f));
                  setDropImage(false);
                }}
              />
              {imagePreview && !dropImage && (
                <button type="button" className="btn-ghost btn-danger w-full text-sm" onClick={() => { setImage(null); setDropImage(true); }}>
                  {t("Use initials instead")}
                </button>
              )}
            </div>
          </div>
          <Field label={t("Label on the map")}>
            {(id) => (
              <input id={id} className="input" value={sheet.token_label} maxLength={40} placeholder={sheet.name || t("Same as the name")} onChange={(e) => set("token_label", e.target.value)} />
            )}
          </Field>
          <div>
            <span className="label">{t("Colour")}</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {TOKEN_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={t("Colour {c}", { c })}
                  aria-pressed={sheet.token_color === c}
                  onClick={() => set("token_color", c)}
                  className={`h-7 w-7 rounded-full border-2 ${sheet.token_color === c ? "border-foreground" : "border-transparent"}`}
                  style={{ background: c }}
                />
              ))}
              <input
                type="color"
                aria-label={t("Any colour")}
                value={sheet.token_color}
                onChange={(e) => set("token_color", e.target.value)}
                className="h-7 w-9 cursor-pointer border border-line/20 bg-transparent"
              />
            </div>
          </div>
          <Field label={t("Size on the grid")}>
            {(id) => (
              <select id={id} className="input" value={sheet.token_size} onChange={(e) => set("token_size", Number(e.target.value))}>
                <option value={0.5}>{t("½ square (Tiny)")}</option>
                <option value={1}>{t("1 square (Small, Medium)")}</option>
                <option value={2}>{t("2×2 squares (Large)")}</option>
                <option value={3}>{t("3×3 squares (Huge)")}</option>
                <option value={4}>{t("4×4 squares (Gargantuan)")}</option>
              </select>
            )}
          </Field>
        </section>

        {error && <p role="alert" className="border border-bad bg-[#7a1020]/30 p-3 text-sm">{error}</p>}
        {note && !error && <p className="border border-line/10 bg-shade/40 p-3 text-sm text-muted" role="status">{note}</p>}
        <button type="button" className="btn w-full" disabled={!!busy || !sheet.name.trim()} onClick={save}>
          {busy ?? (existing ? t("Save changes") : t("Save to the bestiary"))}
        </button>

        <div className="max-h-[60vh] overflow-y-auto">
          <StatBlock sheet={sheet} />
        </div>
      </aside>
    </div>
  );
}

function Field({ label, className, children }: { label: string; className?: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}</label>
      {children(id)}
    </div>
  );
}

function Entries({ title, list, onChange }: { title: string; list: Entry[]; onChange: (l: Entry[]) => void }) {
  const t = useT();
  const update = (i: number, patch: Partial<Entry>) => onChange(list.map((e, k) => (k === i ? { ...e, ...patch } : e)));
  return (
    <section className="card space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">{title}</h2>
        <button type="button" className="btn-ghost text-sm" onClick={() => onChange([...list, { name: "", text: "" }])}>
          {t("+ Add")}
        </button>
      </div>
      {list.length === 0 && <p className="text-sm text-muted">{t("None.")}</p>}
      {list.map((e, i) => (
        <div key={i} className="space-y-1.5 border-l-2 border-crimson/60 pl-3">
          <div className="flex gap-2">
            <input
              className="input py-1.5 font-head font-bold"
              value={e.name}
              placeholder={t("Name (Multiattack, Scimitar, …)")}
              aria-label={t("{section} {n} name", { section: title, n: i + 1 })}
              onChange={(ev) => update(i, { name: ev.target.value })}
            />
            <button type="button" className="btn-ghost btn-danger shrink-0 px-3" aria-label={t("Remove {item}", { item: e.name || t("entry") })} onClick={() => onChange(list.filter((_, k) => k !== i))}>
              ×
            </button>
          </div>
          <textarea
            className="input text-[0.95rem]"
            rows={2}
            value={e.text}
            aria-label={`${title} ${i + 1} text`}
            onChange={(ev) => update(i, { text: ev.target.value })}
          />
        </div>
      ))}
    </section>
  );
}
