/** The part of a picture that shows something, in fractions of its size (0–1). */
export type TrimBox = { x: number; y: number; w: number; h: number };

/**
 * Finds the empty margin around a picture: see-through pixels, or one plain
 * colour that fills all four corners. Returns null when there is nothing worth
 * trimming. `px` is RGBA data (canvas getImageData). Pure.
 */
export function trimBox(px: ArrayLike<number>, width: number, height: number): TrimBox | null {
  const at = (x: number, y: number) => (y * width + x) * 4;
  const corners = [at(0, 0), at(width - 1, 0), at(0, height - 1), at(width - 1, height - 1)];
  const diff = (a: number, b: number) => Math.max(...[0, 1, 2].map((c) => Math.abs(px[a + c]! - px[b + c]!)));
  const plain = corners.every((c) => px[c + 3]! > 240 && diff(c, corners[0]!) < 24);
  const filled = (i: number) => px[i + 3]! > 40 && (!plain || diff(i, corners[0]!) > 32);

  const cols = new Array<number>(width).fill(0);
  const rows = new Array<number>(height).fill(0);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (filled(at(x, y))) { cols[x]!++; rows[y]!++; }
  // A single pixel in a row or column is a speck, not the weapon.
  const range = (n: number[]) => [n.findIndex((c) => c > 1), n.findLastIndex((c) => c > 1)] as const;
  const [x0, x1] = range(cols);
  const [y0, y1] = range(rows);
  if (x0 < 0 || y0 < 0) return null;
  // One pixel of air, so thin barrels and sights aren't cut.
  const left = Math.max(0, x0 - 1), top = Math.max(0, y0 - 1);
  const w = Math.min(width, x1 + 2) - left, h = Math.min(height, y1 + 2) - top;
  if (w * h > width * height * 0.97) return null;
  return { x: left / width, y: top / height, w: w / width, h: h / height };
}
