import type { Point, Track } from '../../../shared/race';

// 维护台使用固定 20px 网格，把连续赛道离散成可围挡、可寻路的格。
export const CELL = 20;
export const COLS = 41;
export const ROWS = 22;
export const CELLS = COLS * ROWS;

export interface CellRef { c: number; r: number }
export interface CellKind extends CellRef { id: number; x: number; y: number; seg: number; t: number; d: number; signed: number; road: boolean }
export interface GateCross { gate: number; forward: boolean }

export const cellId = (c: number, r: number) => r * COLS + c;
export const cellRef = (id: number): CellRef => ({ c: id % COLS, r: Math.floor(id / COLS) });
export const cellCenter = (id: number): Point => {
  const { c, r } = cellRef(id);
  return { x: c * CELL + CELL / 2, y: r * CELL + CELL / 2 };
};

interface SegGeom { a: Point; b: Point; ux: number; uy: number; len: number }
const segGeom = (track: Track): SegGeom[] =>
  track.marks.map((a, i) => {
    const b = track.marks[(i + 1) % track.marks.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    return { a, b, len, ux: (b.x - a.x) / len, uy: (b.y - a.y) / len };
  });

// 每格归属到最近赛道段，记录沿段参数 t、横向距离 d 与带符号侧偏（左正右负）。
function classify(track: Track, p: Point) {
  let best: { seg: number; t: number; d: number; signed: number } | null = null;
  for (const s of segGeom(track)) {
    const u = Math.max(0, Math.min(s.len, (p.x - s.a.x) * s.ux + (p.y - s.a.y) * s.uy));
    const qx = s.a.x + s.ux * u;
    const qy = s.a.y + s.uy * u;
    const d = Math.hypot(p.x - qx, p.y - qy);
    if (!best || d < best.d) {
      best = { seg: track.marks.indexOf(s.a), t: u / s.len, d, signed: (p.x - qx) * -s.uy + (p.y - qy) * s.ux };
    }
  }
  return best!;
}

const kindCache = new Map<string, CellKind>();
export function kindAt(track: Track, id: number): CellKind {
  const key = track.id + ':' + id;
  const cached = kindCache.get(key);
  if (cached) return cached;
  const { c, r } = cellRef(id);
  const p = cellCenter(id);
  const k = classify(track, p);
  const kind: CellKind = { id, c, r, x: p.x, y: p.y, ...k, road: k.d <= track.width };
  kindCache.set(key, kind);
  return kind;
}

export function neighbors(id: number): number[] {
  const { c, r } = cellRef(id);
  const out: number[] = [];
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const nc = c + dc;
    const nr = r + dr;
    if (nc >= 0 && nc < COLS && nr >= 0 && nr < ROWS) out.push(cellId(nc, nr));
  }
  return out;
}

// 与 timing/gates.ts 的 hitGate 同构：门线方向取 gate->前驱的反方向，
// from<0 且 to>=0 为正向穿越，反向穿越单独标出，供寻路直接拒绝。
export function crossing(track: Track, fromId: number, toId: number): GateCross | null {
  const p = cellCenter(fromId);
  const q = cellCenter(toId);
  let hit: GateCross | null = null;
  for (let k = 0; k < track.marks.length; k++) {
    const m = track.marks[k];
    const o = track.marks[(k + track.marks.length - 1) % track.marks.length];
    const len = Math.hypot(m.x - o.x, m.y - o.y);
    const dx = (m.x - o.x) / len;
    const dy = (m.y - o.y) / len;
    const from = (p.x - m.x) * dx + (p.y - m.y) * dy;
    const to = (q.x - m.x) * dx + (q.y - m.y) * dy;
    if (from < 0 && to >= 0) {
      const atx = p.x + (q.x - p.x) * (-from / (to - from));
      const aty = p.y + (q.y - p.y) * (-from / (to - from));
      const lateral = Math.abs(-dy * (atx - m.x) + dx * (aty - m.y));
      if (lateral <= track.width) hit = { gate: k, forward: true };
    } else if (from >= 0 && to < 0) {
      const atx = p.x + (q.x - p.x) * (-from / (to - from));
      const aty = p.y + (q.y - p.y) * (-from / (to - from));
      const lateral = Math.abs(-dy * (atx - m.x) + dx * (aty - m.y));
      if (lateral <= track.width) hit = { gate: k, forward: false };
    }
  }
  return hit;
}

// 起点格：门0门线前侧、仍在路面上的第一格，保证首扇目标门是门1。
export function startCell(track: Track): number {
  const m = track.marks[0];
  const o = track.marks[track.marks.length - 1];
  const len = Math.hypot(m.x - o.x, m.y - o.y);
  const dx = (m.x - o.x) / len;
  const dy = (m.y - o.y) / len;
  for (let rad = 0; rad < 6; rad++) {
    const px = m.x + dx * CELL * (0.6 + rad);
    const py = m.y + dy * CELL * (0.6 + rad);
    const id = cellId(Math.floor(px / CELL), Math.floor(py / CELL));
    if (kindAt(track, id).road) return id;
  }
  return cellId(Math.floor(m.x / CELL), Math.floor(m.y / CELL));
}
