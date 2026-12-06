"use client";

/**
 * Reads the text out of a PDF in the browser (pdf.js), line by line, in
 * reading order. Two-column pages (as in most rulebooks and stat block
 * exports) are read left column first, then right.
 *
 * Scanned PDFs are pictures without text; for those this returns "" and the
 * caller says so.
 */

export type Item = { str: string; x: number; y: number; w: number; h: number };

const MAX_PAGES = 30;

export async function pdfToText(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  const pages: string[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES); n++) {
    const page = await doc.getPage(n);
    const { width } = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items: Item[] = [];
    for (const it of content.items) {
      if (!("str" in it) || !it.str.trim()) continue;
      items.push({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height || Math.abs(it.transform[3]) });
    }
    pages.push(pageText(items, width));
  }
  await task.destroy();
  return pages.join("\n").trim();
}

/** One page's text, in reading order. Exported for tests. */
export function pageText(items: Item[], pageWidth: number) {
  return columns(items, pageWidth).map(toLines).join("\n");
}

/** Splits a page into left and right columns when it clearly has two. */
function columns(items: Item[], pageWidth: number): Item[][] {
  const mid = pageWidth / 2;
  const left = items.filter((i) => i.x + i.w / 2 < mid);
  const right = items.filter((i) => i.x + i.w / 2 >= mid);
  const crossing = items.filter((i) => i.x < mid - 10 && i.x + i.w > mid + 10).length;
  const chars = (list: Item[]) => list.reduce((n, i) => n + i.str.length, 0);
  const total = chars(items) || 1;
  if (crossing <= 2 && chars(left) / total > 0.2 && chars(right) / total > 0.2) return [left, right];
  return [items];
}

/** Groups items into lines by height on the page, top to bottom. */
function toLines(items: Item[]): string {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: Item[][] = [];
  for (const it of sorted) {
    const line = lines[lines.length - 1];
    if (line && Math.abs(line[0].y - it.y) <= Math.max(2, it.h * 0.4)) line.push(it);
    else lines.push([it]);
  }
  return lines
    .map((line) => {
      line.sort((a, b) => a.x - b.x);
      let out = "";
      let end = -Infinity;
      for (const it of line) {
        // Add a space where pdf.js left a gap between pieces of text.
        if (out && it.x - end > 1 && !out.endsWith(" ") && !it.str.startsWith(" ")) out += " ";
        out += it.str;
        end = it.x + it.w;
      }
      return out.trim();
    })
    .filter(Boolean)
    .join("\n");
}
