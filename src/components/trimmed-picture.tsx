"use client";

import { useCallback, useState } from "react";
import { trimBox, type TrimBox } from "@/lib/trim-box";

const WHOLE: TrimBox = { x: 0, y: 0, w: 1, h: 1 };

/** Looks at a small copy of the picture; the picture itself stays as it is. */
function measure(img: HTMLImageElement): { box: TrimBox; ratio: number } {
  const ratio = img.naturalWidth / img.naturalHeight || 1;
  try {
    const k = Math.min(1, 400 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, c.width, c.height);
    return { box: trimBox(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height) ?? WHOLE, ratio };
  } catch {
    return { box: WHOLE, ratio };
  }
}

/**
 * A picture without its empty margins, as large as its place allows: the full
 * width, or `--pic-h` high (set it with className). Only the display is
 * cropped, the uploaded file is not touched.
 */
export function TrimmedPicture({ src, className = "" }: { src: string; className?: string }) {
  // Reading pixels needs the storage to allow it (CORS); if not, show the picture untrimmed.
  const [plain, setPlain] = useState(false);
  const [found, setFound] = useState<{ src: string; box: TrimBox; ratio: number } | null>(null);
  const seen = found?.src === src ? found : null;
  const done = useCallback((img: HTMLImageElement) => setFound({ src, ...measure(img) }), [src]);
  // The picture may be loaded before React takes over the page.
  const ref = useCallback((img: HTMLImageElement | null) => { if (img?.complete && img.naturalWidth) done(img); }, [done]);

  const box = seen?.box ?? WHOLE;
  const ratio = seen ? (seen.ratio * box.w) / box.h : 2.5;
  return (
    <span className={`relative mx-auto block overflow-hidden ${className}`} style={{ aspectRatio: ratio, width: `min(100%, calc(var(--pic-h) * ${ratio}))` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={plain ? "plain" : "cors"}
        ref={ref}
        src={src}
        crossOrigin={plain ? undefined : "anonymous"}
        alt=""
        loading="lazy"
        onLoad={(e) => done(e.currentTarget)}
        onError={() => setPlain(true)}
        className={`absolute max-w-none transition-opacity ${seen ? "" : "opacity-0"}`}
        style={{ width: `${100 / box.w}%`, height: `${100 / box.h}%`, left: `${(-box.x / box.w) * 100}%`, top: `${(-box.y / box.h) * 100}%` }}
      />
    </span>
  );
}
