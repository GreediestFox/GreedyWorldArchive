"use client";

import { useState } from "react";
import { initials, type Grid, type Token, type View } from "@/modules/table/live";
import { PanZoom, type Layer, type Point } from "./pan-zoom";
import { useT } from "@/i18n/client";

export type Tool = "move" | "ping" | "measure";
export type Ping = { id: string; x: number; y: number; color: string; name: string };
export type HpInfo = { current: number; max: number };

/**
 * The map on the table: the picture, its grid, the tokens on it, pings and
 * the measuring tape. Everything is placed in image pixels, so it zooms and
 * pans with the map.
 */
export function Board({
  url,
  title,
  view,
  onViewChange,
  tool,
  grid,
  tokens,
  hp,
  pictures,
  canMove,
  selected,
  onSelect,
  onTokenMove,
  pings,
  onPing,
}: {
  url: string;
  title: string;
  view: View;
  onViewChange: (v: View) => void;
  tool: Tool;
  grid: Grid | null;
  tokens: Token[];
  hp: Map<string, HpInfo>;
  pictures: Record<string, string>;
  canMove: (t: Token) => boolean;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onTokenMove: (id: string, p: Point, done: boolean) => void;
  pings: Ping[];
  onPing: (p: Point) => void;
}) {
  const [tape, setTape] = useState<{ a: Point; b: Point } | null>(null);
  const [drag, setDrag] = useState<{ id: string; p: Point } | null>(null);

  function onDrag(phase: "start" | "move" | "end", p: Point) {
    if (tool === "ping") {
      if (phase === "start") onPing(clampPoint(p));
      return;
    }
    if (tool === "measure") {
      if (phase === "start") setTape({ a: p, b: p });
      else setTape((t) => (t ? { a: t.a, b: p } : t));
    }
  }

  return (
    <PanZoom
      src={url}
      alt={title}
      view={view}
      onChange={onViewChange}
      onDrag={tool === "move" ? undefined : onDrag}
    >
      {(layer) => (
        <>
          {grid && <GridLines grid={grid} layer={layer} />}
          {tokens.map((t) => {
            const pos = drag?.id === t.id ? drag.p : { x: t.x, y: t.y };
            return (
              <TokenView
                key={t.id}
                token={t}
                pos={pos}
                layer={layer}
                grid={grid}
                hp={t.character_id ? hp.get(t.character_id) : undefined}
                picture={t.image_path ? pictures[t.image_path] : undefined}
                movable={tool === "move" && canMove(t)}
                selected={selected === t.id}
                onSelect={() => onSelect(t.id)}
                onMove={(p, done) => {
                  const snapped = done ? snap(p, t.size, grid, layer) : p;
                  setDrag(done ? null : { id: t.id, p });
                  onTokenMove(t.id, snapped, done);
                }}
              />
            );
          })}
          {pings.map((p) => (
            <PingRing key={p.id} ping={p} layer={layer} />
          ))}
          {tape && tool === "measure" && <Tape a={tape.a} b={tape.b} layer={layer} grid={grid} />}
        </>
      )}
    </PanZoom>
  );
}

function clampPoint(p: Point): Point {
  return { x: Math.min(1, Math.max(0, p.x)), y: Math.min(1, Math.max(0, p.y)) };
}

/** Snaps a token's centre onto the grid: cell centres for odd sizes, corners for even. */
function snap(p: Point, size: number, grid: Grid | null, layer: Layer): Point {
  const c = clampPoint(p);
  if (!grid) return c;
  const half = Math.round(size) % 2 === 1 ? 0.5 : 0;
  const sx = grid.ox + (Math.round((c.x * layer.w - grid.ox) / grid.size - half) + half) * grid.size;
  const sy = grid.oy + (Math.round((c.y * layer.h - grid.oy) / grid.size - half) + half) * grid.size;
  return clampPoint({ x: sx / layer.w, y: sy / layer.h });
}

/** Token diameter in image pixels. Without a grid, one "cell" is 1/20 of the map's short side. */
export function cellPixels(grid: Grid | null, layer: Pick<Layer, "w" | "h">) {
  return grid ? grid.size : Math.min(layer.w, layer.h) / 20;
}

function GridLines({ grid, layer }: { grid: Grid; layer: Layer }) {
  const id = `grid-${grid.size}-${grid.ox}-${grid.oy}`;
  const stroke = Math.max(1, 1 / layer.scale);
  return (
    <svg className="pointer-events-none absolute inset-0" width={layer.w} height={layer.h} aria-hidden>
      <defs>
        <pattern
          id={id}
          width={grid.size}
          height={grid.size}
          patternUnits="userSpaceOnUse"
          patternTransform={`translate(${grid.ox} ${grid.oy})`}
        >
          <path d={`M ${grid.size} 0 L 0 0 0 ${grid.size}`} fill="none" stroke="#000" strokeOpacity={0.45} strokeWidth={stroke} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

function TokenView({
  token,
  pos,
  layer,
  grid,
  hp,
  picture,
  movable,
  selected,
  onSelect,
  onMove,
}: {
  token: Token;
  pos: Point;
  layer: Layer;
  grid: Grid | null;
  hp?: HpInfo;
  picture?: string;
  movable: boolean;
  selected: boolean;
  onSelect: () => void;
  onMove: (p: Point, done: boolean) => void;
}) {
  const [grab, setGrab] = useState<{ dx: number; dy: number } | null>(null);
  const d = cellPixels(grid, layer) * token.size;
  // Keep labels readable at any zoom.
  const font = Math.max(10, 13 / layer.scale);
  const ratio = hp && hp.max > 0 ? Math.max(0, Math.min(1, hp.current / hp.max)) : null;

  return (
    <div
      className={`absolute ${movable ? "cursor-grab active:cursor-grabbing" : ""}`}
      style={{ left: pos.x * layer.w - d / 2, top: pos.y * layer.h - d / 2, width: d, height: d }}
      data-token={token.label}
      onPointerDown={(e) => {
        if (!movable) return;
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        onSelect();
        const p = layer.toImage(e.clientX, e.clientY);
        setGrab({ dx: p.x - pos.x, dy: p.y - pos.y });
      }}
      onPointerMove={(e) => {
        if (!grab) return;
        e.stopPropagation();
        const p = layer.toImage(e.clientX, e.clientY);
        onMove({ x: p.x - grab.dx, y: p.y - grab.dy }, false);
      }}
      onPointerUp={(e) => {
        if (!grab) return;
        e.stopPropagation();
        const p = layer.toImage(e.clientX, e.clientY);
        setGrab(null);
        onMove({ x: p.x - grab.dx, y: p.y - grab.dy }, true);
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <div
        className="grid h-full w-full place-items-center overflow-hidden rounded-full font-head font-bold text-white"
        style={{
          background: `radial-gradient(circle at 35% 30%, ${token.color}, #0a0506 120%)`,
          border: `${Math.max(2, d * 0.07)}px solid ${selected ? "#fff" : "#0a0506"}`,
          boxShadow: selected ? `0 0 ${d * 0.3}px ${token.color}` : `0 ${d * 0.05}px ${d * 0.15}px #000c`,
          fontSize: d * 0.38,
        }}
      >
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={picture} alt="" draggable={false} className="pointer-events-none h-full w-full object-cover" />
        ) : (
          initials(token.label || "?")
        )}
      </div>
      {ratio !== null && (
        <div className="absolute left-[8%] right-[8%] bg-black/80" style={{ top: -d * 0.14, height: Math.max(3, d * 0.08) }}>
          <div className="h-full" style={{ width: `${ratio * 100}%`, background: ratio > 0.5 ? "#5fd37a" : ratio > 0.25 ? "#d9a441" : "#f26457" }} />
        </div>
      )}
      {token.label && (
        <span
          className="pointer-events-none absolute left-1/2 top-full mt-[2%] -translate-x-1/2 whitespace-nowrap bg-black/75 px-1 font-sc leading-tight text-foreground"
          style={{ fontSize: font }}
        >
          {token.label}
        </span>
      )}
    </div>
  );
}

function PingRing({ ping, layer }: { ping: Ping; layer: Layer }) {
  const r = 60 / layer.scale;
  return (
    <div
      className="pointer-events-none absolute"
      style={{ left: ping.x * layer.w - r, top: ping.y * layer.h - r, width: r * 2, height: r * 2 }}
    >
      <div className="ping-ring absolute inset-0 rounded-full" style={{ borderColor: ping.color, borderWidth: 4 / layer.scale }} />
      <div className="ping-ring absolute inset-0 rounded-full [animation-delay:0.4s]" style={{ borderColor: ping.color, borderWidth: 3 / layer.scale }} />
      <span
        className="absolute left-1/2 top-full -translate-x-1/2 whitespace-nowrap bg-black/75 px-1 font-sc"
        style={{ fontSize: 13 / layer.scale, color: ping.color }}
      >
        {ping.name}
      </span>
    </div>
  );
}

function Tape({ a, b, layer, grid }: { a: Point; b: Point; layer: Layer; grid: Grid | null }) {
  const ax = a.x * layer.w, ay = a.y * layer.h, bx = b.x * layer.w, by = b.y * layer.h;
  const sw = 3 / layer.scale;
  const t = useT();
  let label = t("Set a grid to measure");
  if (grid) {
    // 5e rule: a diagonal step counts as one square.
    const cells = Math.round(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / grid.size);
    label = t("{ft} ft · {n} sq", { ft: cells * grid.feet, n: cells });
  }
  return (
    <svg className="pointer-events-none absolute inset-0 overflow-visible" width={layer.w} height={layer.h} aria-hidden>
      <line x1={ax} y1={ay} x2={bx} y2={by} stroke="#e0432f" strokeWidth={sw} strokeDasharray={`${sw * 3} ${sw * 2}`} />
      <circle cx={ax} cy={ay} r={sw * 2} fill="#e0432f" />
      <circle cx={bx} cy={by} r={sw * 2} fill="#e0432f" />
      <text
        x={bx + 12 / layer.scale}
        y={by - 12 / layer.scale}
        fontSize={16 / layer.scale}
        fill="#fff"
        stroke="#000"
        strokeWidth={4 / layer.scale}
        paintOrder="stroke"
        className="font-sc"
      >
        {label}
      </text>
    </svg>
  );
}
