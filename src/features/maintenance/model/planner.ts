import type { Track } from '../../../shared/race';
import { CELLS, crossing, kindAt, neighbors, startCell } from './grid';

export interface ClosureSpec { seg: number; side: 1 | -1; t0: number; t1: number }
export interface ClosurePlan extends ClosureSpec { cells: number[]; barriers: string[] }
export interface Waypoint { cell: number; time: number }
export interface RoutePlan { cells: number[]; waypoints: Waypoint[]; gateEvents: { gate: number; forward: boolean; time: number }[] }
export interface RescuePlan { cells: number[]; waypoints: Waypoint[]; entry: number; exit: number; handoff: number }
export interface StagePlan {
  index: number;
  closure: ClosurePlan;
  race: RoutePlan;
  rescue: RescuePlan;
  barrierCount: number;
  barrierAdjust: number | null;
  handoffRaceTime: number;
  handoffRescueTime: number;
}

// 每个格按 120ms 行进，用于维护台的时点表（与驾驶模拟的帧率相互独立）。
export const CELL_TICK_MS = 120;
const ms = (i: number) => i * CELL_TICK_MS;
const edgeKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

// 单侧车道封闭：指定段、沿段区间 [t0,t1]、side 侧的路面格。
export function buildClosure(track: Track, spec: ClosureSpec): ClosurePlan {
  const cells: number[] = [];
  for (let id = 0; id < CELLS; id++) {
    const k = kindAt(track, id);
    if (k.road && k.seg === spec.seg && k.t >= spec.t0 && k.t <= spec.t1 && spec.side * k.signed > 2) {
      cells.push(id);
    }
  }
  return { ...spec, cells, barriers: barrierEdges(cells) };
}

export function barrierEdges(cells: number[]): string[] {
  const set = new Set(cells);
  const edges = new Set<string>();
  for (const v of cells) {
    for (const w of neighbors(v)) {
      if (!set.has(w)) edges.add(edgeKey(v, w));
    }
  }
  return [...edges].sort();
}

export function barrierDelta(a: string[], b: string[]): number {
  const sa = new Set(a);
  const sb = new Set(b);
  return a.filter((e) => !sb.has(e)).length + b.filter((e) => !sa.has(e)).length;
}

// 赛事环线：状态 (格, 已过门数) BFS。
// 门1..门n-1 必须按序正向穿过，门0 仅在最后作为终点线；反向或越级穿越直接禁止，
// 因此绕行回来也不可能用同一检查点反向顶替尚未通过的门。
export function planRace(track: Track, closure: ClosurePlan): RoutePlan | null {
  const blocked = new Set(closure.cells);
  const n = track.marks.length;
  const start = startCell(track);
  const key = (cell: number, gates: number) => gates * CELLS + cell;
  const dist = new Map<number, number>([[key(start, 0), 0]]);
  const prev = new Map<number, number>();
  const queue = [key(start, 0)];
  let goal: number | null = null;

  while (queue.length) {
    let mi = 0;
    for (let i = 1; i < queue.length; i++) if (dist.get(queue[i])! < dist.get(queue[mi])!) mi = i;
    const state = queue.splice(mi, 1)[0];
    const cell = state % CELLS;
    const gates = Math.floor(state / CELLS);
    if (gates === n) { goal = state; break; }
    for (const next of neighbors(cell)) {
      if (blocked.has(next)) continue;
      const hit = crossing(track, cell, next);
      let ng = gates;
      if (hit) {
        if (!hit.forward) continue;
        if (hit.gate === 0) {
          if (gates !== n - 1) continue;
        } else if (hit.gate !== gates + 1) {
          continue;
        }
        ng = gates + 1;
      }
      const ns = key(next, ng);
      if (!dist.has(ns)) {
        dist.set(ns, dist.get(state)! + 1);
        prev.set(ns, state);
        queue.push(ns);
      }
    }
  }
  if (goal === null) return null;

  const cells: number[] = [];
  let s: number | undefined = goal;
  while (s !== undefined) {
    cells.unshift(s % CELLS);
    s = prev.get(s);
  }
  const gateEvents: RoutePlan['gateEvents'] = [];
  for (let i = 1; i < cells.length; i++) {
    const hit = crossing(track, cells[i - 1], cells[i]);
    if (hit) gateEvents.push({ ...hit, time: ms(i) });
  }
  return { cells, waypoints: cells.map((cell, i) => ({ cell, time: ms(i) })), gateEvents };
}

// 救援通道：边界入口港 -> 经施工区边缘(救援集结区) 与唯一交接格 -> 另一个边界出口港。
// mask: 1=已过交接格，2=已触达救援区边缘。
export function planRescue(track: Track, closure: ClosurePlan, race: RoutePlan): RescuePlan | null {
  const zone = new Set(closure.cells);
  const fringe: number[] = [];
  for (const v of closure.cells) {
    for (const w of neighbors(v)) {
      if (!zone.has(w) && !fringe.includes(w)) fringe.push(w);
    }
  }
  const perimeter: number[] = [];
  for (let id = 0; id < CELLS; id++) {
    const c = id % 41;
    const r = Math.floor(id / 41);
    if (c === 0 || r === 0 || c === 40 || r === 21) perimeter.push(id);
  }
  const fringeDist = (id: number) => {
    const c = id % 41;
    const r = Math.floor(id / 41);
    return Math.min(...fringe.map((f) => Math.abs(c - (f % 41)) + Math.abs(r - Math.floor(f / 41))));
  };
  const ports = [...perimeter].sort((a, b) => fringeDist(a) - fringeDist(b)).slice(0, 8);

  // 交接格候选：赛事线上、靠近救援区的格。
  const handoffs = race.cells.filter((v) => {
    const c = v % 41;
    const r = Math.floor(v / 41);
    return fringe.some((f) => Math.abs(c - (f % 41)) + Math.abs(r - Math.floor(f / 41)) <= 7);
  });

  let best: { cells: number[]; entry: number; exit: number; handoff: number } | null = null;
  for (const handoff of handoffs) {
    const blocked = new Set(race.cells.filter((v) => v !== handoff).concat(closure.cells));
    for (const entry of ports) {
      const stateKey = (cell: number, mask: number) => mask * CELLS + cell;
      const dist = new Map<number, number>([[stateKey(entry, 0), 0]]);
      const prev = new Map<number, number>();
      const queue = [stateKey(entry, 0)];
      let goal: number | null = null;
      while (queue.length) {
        const state = queue.shift()!;
        const cell = state % CELLS;
        const mask = Math.floor(state / CELLS);
        if (ports.includes(cell) && cell !== entry && mask === 3) { goal = state; break; }
        for (const next of neighbors(cell)) {
          if (blocked.has(next)) continue;
          let nm = mask;
          if (next === handoff) nm |= 1;
          if (fringe.includes(next)) nm |= 2;
          const ns = stateKey(next, nm);
          if (!dist.has(ns)) {
            dist.set(ns, dist.get(state)! + 1);
            prev.set(ns, state);
            queue.push(ns);
          }
        }
      }
      if (goal === null) continue;
      const cells: number[] = [];
      let s: number | undefined = goal;
      while (s !== undefined) {
        cells.unshift(s % CELLS);
        s = prev.get(s);
      }
      const shared = new Set(cells.filter((v) => race.cells.includes(v)));
      if (shared.size !== 1 || !shared.has(handoff)) continue;
      const exit = cells[cells.length - 1];
      if (!best || cells.length < best.cells.length) best = { cells, entry, exit, handoff };
    }
  }
  if (!best) return null;
  return { ...best, waypoints: best.cells.map((cell, i) => ({ cell, time: ms(i) })) };
}

export interface ClosureCandidate extends ClosurePlan { feasible?: { race: RoutePlan; rescue: RescuePlan } }

export function closureCandidates(track: Track): ClosureCandidate[] {
  const out: ClosureCandidate[] = [];
  for (const seg of [1, 3, 5]) {
    for (const side of [1, -1] as const) {
      for (const [t0, t1] of [[0.15, 0.85], [0.3, 0.7]] as const) {
        out.push(buildClosure(track, { seg, side, t0, t1 }));
      }
    }
  }
  return out;
}

// 在可行候选中求三阶段围挡对称差之和最小的完整方案（枚举 12 个可行候选的排列）。
export function planMaintenance(track: Track): { totalAdjust: number; stages: StagePlan[] } | null {
  const feasible = closureCandidates(track)
    .map((candidate) => {
      const race = planRace(track, candidate);
      if (!race) return null;
      const rescue = planRescue(track, candidate, race);
      if (!rescue) return null;
      return { ...candidate, feasible: { race, rescue } };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  let best: { totalAdjust: number; stages: StagePlan[] } | null = null;
  for (const a of feasible) {
    for (const b of feasible) {
      if (b.seg === a.seg) continue;
      for (const c of feasible) {
        if (c.seg === a.seg || c.seg === b.seg) continue;
        const adjust01 = barrierDelta(a.barriers, b.barriers);
        const adjust12 = barrierDelta(b.barriers, c.barriers);
        const totalAdjust = adjust01 + adjust12;
        if (best && totalAdjust >= best.totalAdjust) continue;
        const toStage = (x: typeof a, index: number, adjust: number | null): StagePlan => ({
          index,
          closure: { seg: x.seg, side: x.side, t0: x.t0, t1: x.t1, cells: x.cells, barriers: x.barriers },
          race: x.feasible!.race,
          rescue: x.feasible!.rescue,
          barrierCount: x.barriers.length,
          barrierAdjust: adjust,
          handoffRaceTime: x.feasible!.race.waypoints.find((w) => w.cell === x.feasible!.rescue.handoff)!.time,
          handoffRescueTime: x.feasible!.rescue.waypoints.find((w) => w.cell === x.feasible!.rescue.handoff)!.time,
        });
        best = {
          totalAdjust,
          stages: [toStage(a, 0, null), toStage(b, 1, adjust01), toStage(c, 2, adjust12)],
        };
      }
    }
  }
  return best;
}
