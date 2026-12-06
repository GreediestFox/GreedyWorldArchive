"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { FIT, MAX_ZOOM, MIN_ZOOM, cleanView, type View } from "@/modules/table/live";
import { useT } from "@/i18n/client";

type Size = { w: number; h: number };
export type Point = { x: number; y: number };

/** What the overlay layer (grid, tokens, pings) gets to draw in image pixels. */
export type Layer = {
  /** Image size in pixels. */
  w: number;
  h: number;
  /** Screen pixels per image pixel. */
  scale: number;
  /** Screen position to a point on the image, as fractions (0..1). */
  toImage: (clientX: number, clientY: number) => Point;
};

/**
 * Shows an image that can be dragged and zoomed (mouse wheel, pinch, or the
 * buttons). The view is controlled: `view` comes in, `onChange` reports the
 * user's moves. Views are stored relative to the image, so every screen size
 * sees the same part of the map.
 */
export function PanZoom({
  src,
  alt,
  view,
  onChange,
  onDrag,
  children,
}: {
  src: string;
  alt: string;
  view: View;
  onChange: (v: View) => void;
  /** When set, dragging with one pointer reports points instead of panning. */
  onDrag?: (phase: "start" | "move" | "end", p: Point) => void;
  children?: (layer: Layer) => ReactNode;
}) {
  const t = useT();
  const [boxEl, setBoxEl] = useState<HTMLDivElement | null>(null);
  const [boxSize, setBoxSize] = useState<Size>({ w: 0, h: 0 });
  const [img, setImg] = useState<Size | null>(null);

  // Latest values for the event handlers below.
  const live = useRef({ view, boxSize, img, onChange, onDrag });
  useLayoutEffect(() => {
    live.current = { view, boxSize, img, onChange, onDrag };
  });

  /** Screen position to fractions of the image (uses this render's view). */
  function toImage(clientX: number, clientY: number): Point {
    const v = view, b = boxSize, i = img;
    const r = boxEl?.getBoundingClientRect();
    if (!i || !r || !b.w) return { x: 0.5, y: 0.5 };
    const s = scaleOf(v, b, i);
    return {
      x: v.x + (clientX - r.left - b.w / 2) / (i.w * s),
      y: v.y + (clientY - r.top - b.h / 2) / (i.h * s),
    };
  }

  useEffect(() => {
    const el = boxEl;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      setBoxSize({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [boxEl]);

  // A new picture: wait for its size again.
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  if (loadedSrc !== null && loadedSrc !== src) {
    setLoadedSrc(null);
    setImg(null);
  }

  function scaleOf(v: View, b: Size, i: Size) {
    return Math.min(b.w / i.w, b.h / i.h) * v.zoom;
  }

  /** Zoom by `factor`, keeping the image point under (mx, my) in place. */
  function zoomAt(factor: number, mx: number, my: number) {
    const { view: v, boxSize: b, img: i, onChange: emit } = live.current;
    if (!i || !b.w) return;
    const s1 = scaleOf(v, b, i);
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * factor));
    const s2 = scaleOf({ ...v, zoom }, b, i);
    const px = v.x + (mx - b.w / 2) / (i.w * s1);
    const py = v.y + (my - b.h / 2) / (i.h * s1);
    emit(cleanView({ x: px - (mx - b.w / 2) / (i.w * s2), y: py - (my - b.h / 2) / (i.h * s2), zoom }));
  }

  function panBy(dx: number, dy: number) {
    const { view: v, boxSize: b, img: i, onChange: emit } = live.current;
    if (!i || !b.w) return;
    const s = scaleOf(v, b, i);
    emit(cleanView({ ...v, x: v.x - dx / (i.w * s), y: v.y - dy / (i.h * s) }));
  }

  // Wheel zoom needs a non-passive listener to stop the page from scrolling.
  useEffect(() => {
    const el = boxEl;
    if (!el) return;
    function onWheel(e: WheelEvent) {
      e.preventDefault();
      const r = el!.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // zoomAt reads everything from the `live` ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boxEl]);

  // Drag with one pointer, pinch with two.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const dragging = useRef(false);
  function onPointerDown(e: React.PointerEvent) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1 && onDrag) {
      dragging.current = true;
      onDrag("start", toImage(e.clientX, e.clientY));
    } else if (dragging.current) {
      // A second finger: this is a pinch, not a drag.
      dragging.current = false;
      onDrag?.("end", toImage(e.clientX, e.clientY));
    }
  }
  function onPointerMove(e: React.PointerEvent) {
    const map = pointers.current;
    const prev = map.get(e.pointerId);
    if (!prev) return;
    if (map.size === 1 && dragging.current) {
      onDrag?.("move", toImage(e.clientX, e.clientY));
    } else if (map.size === 1) {
      panBy(e.clientX - prev.x, e.clientY - prev.y);
    } else if (map.size === 2) {
      const other = [...map.entries()].find(([id]) => id !== e.pointerId)![1];
      const before = Math.hypot(prev.x - other.x, prev.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      const r = e.currentTarget.getBoundingClientRect();
      if (before > 0) zoomAt(after / before, (e.clientX + other.x) / 2 - r.left, (e.clientY + other.y) / 2 - r.top);
    }
    map.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  function onPointerUp(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId);
    if (dragging.current && pointers.current.size === 0) {
      dragging.current = false;
      onDrag?.("end", toImage(e.clientX, e.clientY));
    }
  }

  const ready = img && boxSize.w > 0;
  const s = ready ? scaleOf(view, boxSize, img) : 1;
  const left = ready ? boxSize.w / 2 - view.x * img.w * s : 0;
  const top = ready ? boxSize.h / 2 - view.y * img.h * s : 0;

  return (
    <div className="relative h-full w-full">
      <div
        ref={setBoxEl}
        className={`absolute inset-0 touch-none select-none overflow-hidden bg-black ${onDrag ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={(e) => {
          if (onDrag) return;
          const r = e.currentTarget.getBoundingClientRect();
          zoomAt(2, e.clientX - r.left, e.clientY - r.top);
        }}
      >
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{
            width: img?.w,
            height: img?.h,
            transform: `translate(${left}px, ${top}px) scale(${s})`,
            visibility: ready ? "visible" : "hidden",
          }}
        >
          {/* Signed URLs change every hour, so next/image caching would not help. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            draggable={false}
            onLoad={(e) => {
              setImg({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight });
              setLoadedSrc(src);
            }}
            className="pointer-events-none block h-full w-full max-w-none"
          />
          {ready && children?.({ w: img.w, h: img.h, scale: s, toImage })}
        </div>
        {!ready && <p className="absolute inset-0 grid place-items-center text-muted">{t("Unrolling the map…")}</p>}
      </div>
      <div className="absolute right-3 top-3 flex flex-col items-end gap-1">
        <button type="button" className="btn-ghost h-9 w-9 px-0 text-xl" title={t("Zoom in")}
          onClick={() => zoomAt(1.4, boxSize.w / 2, boxSize.h / 2)}>+</button>
        <button type="button" className="btn-ghost h-9 w-9 px-0 text-xl" title={t("Zoom out")}
          onClick={() => zoomAt(1 / 1.4, boxSize.w / 2, boxSize.h / 2)}>−</button>
        <button type="button" className="btn-ghost h-9 w-9 px-0 text-sm" title={t("Show the whole picture")}
          onClick={() => onChange(FIT)}>{t("Fit")}</button>
        {ready && (
          <span className="chip pointer-events-none bg-black/60 text-muted">{Math.round(view.zoom * 100)}%</span>
        )}
      </div>
    </div>
  );
}
