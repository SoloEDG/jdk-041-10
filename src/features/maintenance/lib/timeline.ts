import { cellRef } from '../model/grid';
import type { RoutePlan, RescuePlan, StagePlan } from '../model/planner';

export const formatClock = (ms: number) => {
  const seconds = (ms / 1000).toFixed(2).padStart(5, '0');
  return `${seconds}s`;
};

export const cellLabel = (cell: number) => {
  const { c, r } = cellRef(cell);
  return `(${c},${r})`;
};

export interface TimelineRow {
  step: number;
  time: string;
  raceCell: string | null;
  rescueCell: string | null;
  handoff: boolean;
}

// 把赛事与救援两条路线按统一时点对齐，标出唯一交接格的错峰实占。
export function buildTimeline(stage: StagePlan): TimelineRow[] {
  const raceAt = new Map(stage.race.waypoints.map((w) => [w.time, w.cell]));
  const rescueAt = new Map(stage.rescue.waypoints.map((w) => [w.time, w.cell]));
  const times = [...new Set([...raceAt.keys(), ...rescueAt.keys()])].sort((a, b) => a - b);
  return times.map((time, step) => {
    const raceCell = raceAt.get(time) ?? null;
    const rescueCell = rescueAt.get(time) ?? null;
    return {
      step,
      time: formatClock(time),
      raceCell: raceCell === null ? null : cellLabel(raceCell),
      rescueCell: rescueCell === null ? null : cellLabel(rescueCell),
      handoff: raceCell === stage.rescue.handoff || rescueCell === stage.rescue.handoff,
    };
  });
}

export function routeSummary(route: RoutePlan | RescuePlan): string {
  return route.cells.map(cellLabel).join(' → ');
}
