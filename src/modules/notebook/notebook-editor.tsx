"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { useT } from "@/i18n/client";
import { createClient } from "@/lib/supabase/client";
import type { NotebookPage } from "@/lib/types";
import { deleteNotebookPage, notebookSaved } from "./actions";

// The drawing is kept at this size whatever the screen; a portrait page fits a phone.
const W = 900;
const H = 1200;
const INKS = ["#e9e2d4", "#e0432f", "#f2c14e", "#5fd37a", "#6fa8dc", "#a98bd9"];
const SIZES = [3, 7, 16];
const UNDO_STEPS = 25;
const AUTOSAVE_MS = 1500;

type Status = "saved" | "dirty" | "saving" | "error";

/** One notebook page: a drawing on top and text underneath. Saves itself. */
export function NotebookEditor({ campaignId, page }: { campaignId: string; page: NotebookPage }) {
  const t = useT();
  const uid = useId();
  const supabase = useMemo(() => createClient(), []);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [title, setTitle] = useState(page.title);
  const [body, setBody] = useState(page.body);
  const [ink, setInk] = useState(INKS[0]);
  const [size, setSize] = useState(SIZES[1]);
  const [erasing, setErasing] = useState(false);
  const [status, setStatus] = useState<Status>("saved");
  const [error, setError] = useState<string | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const undo = useRef<ImageData[]>([]);
  const drawingChanged = useRef(false);
  const drawing = useRef<{ id: number; x: number; y: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load the saved drawing once.
  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx || !page.drawing) return;
    const img = new Image();
    img.onload = () => ctx.drawImage(img, 0, 0, W, H);
    img.src = page.drawing;
  }, [page.drawing]);

  const save = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    setStatus("saving");
    const patch: Partial<NotebookPage> = { title: title.slice(0, 200), body, updated_at: new Date().toISOString() };
    if (drawingChanged.current && canvasRef.current) {
      patch.drawing = isBlank(canvasRef.current) ? null : canvasRef.current.toDataURL("image/png");
    }
    const { error: err } = await supabase.from("notebook_pages").update(patch).eq("id", page.id);
    if (err) {
      setStatus("error");
      setError(err.message);
      return;
    }
    drawingChanged.current = false;
    setError(null);
    setStatus((s) => (s === "saving" ? "saved" : s));
    void notebookSaved(campaignId);
  }, [supabase, page.id, title, body, campaignId]);

  // Save a moment after the last change.
  const touch = useCallback(() => setStatus("dirty"), []);
  useEffect(() => {
    if (status !== "dirty") return;
    timer.current = setTimeout(() => void save(), AUTOSAVE_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [status, save]);

  // Warn before leaving with changes that are not saved yet.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (status === "dirty" || status === "saving") e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [status]);

  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }

  function pen(ctx: CanvasRenderingContext2D) {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = erasing ? size * 3 : size;
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.globalCompositeOperation = erasing ? "destination-out" : "source-over";
  }

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    const ctx = e.currentTarget.getContext("2d");
    if (!ctx || drawing.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    undo.current.push(ctx.getImageData(0, 0, W, H));
    if (undo.current.length > UNDO_STEPS) undo.current.shift();
    setCanUndo(true);
    const p = point(e);
    pen(ctx);
    ctx.beginPath();
    ctx.arc(p.x, p.y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    drawing.current = { id: e.pointerId, ...p };
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    const last = drawing.current;
    const ctx = e.currentTarget.getContext("2d");
    if (!last || last.id !== e.pointerId || !ctx) return;
    pen(ctx);
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
    let from = last;
    for (const ev of events.length ? events : [e.nativeEvent]) {
      const r = e.currentTarget.getBoundingClientRect();
      const to = { id: last.id, x: ((ev.clientX - r.left) / r.width) * W, y: ((ev.clientY - r.top) / r.height) * H };
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      from = to;
    }
    drawing.current = from;
  }

  function up(e: React.PointerEvent<HTMLCanvasElement>) {
    if (drawing.current?.id !== e.pointerId) return;
    drawing.current = null;
    drawingChanged.current = true;
    touch();
  }

  function undoStep() {
    const ctx = canvasRef.current?.getContext("2d");
    const prev = undo.current.pop();
    if (!ctx || !prev) return;
    ctx.putImageData(prev, 0, 0);
    setCanUndo(undo.current.length > 0);
    drawingChanged.current = true;
    touch();
  }

  function clear() {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    undo.current.push(ctx.getImageData(0, 0, W, H));
    setCanUndo(true);
    ctx.clearRect(0, 0, W, H);
    drawingChanged.current = true;
    touch();
  }

  const statusText = {
    saved: t("Saved"),
    dirty: t("Unsaved changes"),
    saving: t("Saving…"),
    error: t("Could not save"),
  }[status];

  const tool = "grid h-10 w-10 place-items-center border transition";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="sr-only" htmlFor={`${uid}-title`}>{t("Title")}</label>
        <input
          id={`${uid}-title`}
          className="input min-w-0 flex-1 font-head text-xl"
          value={title}
          maxLength={200}
          placeholder={t("Untitled page")}
          onChange={(e) => {
            setTitle(e.target.value);
            touch();
          }}
        />
        <span
          role="status"
          className={`text-sm ${status === "error" ? "text-[#f26457]" : status === "saved" ? "text-[#5fd37a]" : "text-muted"}`}
        >
          {statusText}
        </span>
        <button type="button" className="btn-ghost" onClick={() => void save()} disabled={status === "saving"}>
          {t("Save")}
        </button>
      </div>
      {error && <p className="text-sm text-[#f26457]">{error}</p>}

      <div className="sticky top-[52px] z-10 -mx-4 flex flex-wrap items-center gap-2 border-y border-white/10 bg-panel-2/95 px-4 py-2 backdrop-blur sm:mx-0 sm:border-x md:top-[62px]" role="toolbar" aria-label={t("Drawing tools")}>
        {INKS.map((c) => (
          <button
            key={c}
            type="button"
            className={`h-8 w-8 rounded-full border-2 ${!erasing && ink === c ? "border-white" : "border-transparent"}`}
            style={{ background: c }}
            aria-label={t("Ink {color}", { color: c })}
            aria-pressed={!erasing && ink === c}
            onClick={() => {
              setInk(c);
              setErasing(false);
            }}
          />
        ))}
        <span className="mx-1 h-6 w-px bg-white/15" />
        {SIZES.map((s) => (
          <button
            key={s}
            type="button"
            className={`${tool} ${size === s ? "border-crimson text-accent" : "border-white/15"}`}
            aria-label={t("Line width {n}", { n: s })}
            aria-pressed={size === s}
            onClick={() => setSize(s)}
          >
            <span className="rounded-full bg-current" style={{ width: Math.min(s + 2, 20), height: Math.min(s + 2, 20) }} />
          </button>
        ))}
        <span className="mx-1 h-6 w-px bg-white/15" />
        <button type="button" className={`${tool} ${erasing ? "border-crimson text-accent" : "border-white/15"}`}
          aria-pressed={erasing} aria-label={t("Eraser")} title={t("Eraser")} onClick={() => setErasing((x) => !x)}>
          <Icon name="eraser" className="h-5 w-5" />
        </button>
        <button type="button" className={`${tool} border-white/15 disabled:opacity-40`} disabled={!canUndo}
          aria-label={t("Undo")} title={t("Undo")} onClick={undoStep}>
          <Icon name="undo" className="h-5 w-5" />
        </button>
        <button type="button" className={`${tool} border-white/15`} aria-label={t("Clear the drawing")} title={t("Clear the drawing")} onClick={clear}>
          <Icon name="trash" className="h-5 w-5" />
        </button>
      </div>

      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        className="mx-auto block w-full max-w-2xl cursor-crosshair touch-none border border-white/15 bg-[#120809] [background-image:radial-gradient(#ffffff14_1px,transparent_1px)] [background-size:24px_24px]"
        aria-label={t("Drawing area")}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />

      <div className="mx-auto max-w-2xl">
        <label className="label" htmlFor={`${uid}-body`}>{t("Notes")}</label>
        <textarea
          id={`${uid}-body`}
          className="input min-h-56"
          value={body}
          maxLength={50000}
          placeholder={t("What happened this session…")}
          onChange={(e) => {
            setBody(e.target.value);
            touch();
          }}
        />
      </div>

      <div className="mx-auto flex max-w-2xl justify-end gap-2">
        {confirmDelete ? (
          <>
            <span className="self-center text-sm text-muted">{t("Delete this page for good?")}</span>
            <button type="button" className="btn-ghost" onClick={() => setConfirmDelete(false)}>{t("Cancel")}</button>
            <form action={deleteNotebookPage.bind(null, campaignId, page.id)}>
              <button className="btn-ghost btn-danger">{t("Delete")}</button>
            </form>
          </>
        ) : (
          <button type="button" className="btn-ghost btn-danger" onClick={() => setConfirmDelete(true)}>{t("Delete page")}</button>
        )}
      </div>
    </div>
  );
}

/** True when nothing is drawn (every pixel transparent). */
function isBlank(canvas: HTMLCanvasElement) {
  const data = canvas.getContext("2d")?.getImageData(0, 0, W, H).data;
  if (!data) return true;
  for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) return false;
  return true;
}
