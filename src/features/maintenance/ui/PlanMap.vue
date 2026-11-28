<script setup lang="ts">
import { computed } from 'vue';
import { CELL, COLS, ROWS, cellCenter, cellRef } from '../model/grid';
import type { Track } from '../../../shared/race';
import type { StagePlan } from '../model/planner';

const props = defineProps<{ track: Track; stage: StagePlan; replayAt: number }>();

const closureSet = computed(() => new Set(props.stage.closure.cells));
const raceSet = computed(() => new Set(props.stage.race.cells));
const rescueSet = computed(() => new Set(props.stage.rescue.cells));
const barrierCells = computed(() => {
  const out = new Set<number>();
  for (const id of props.stage.closure.cells) {
    const { c, r } = cellRef(id);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS || !closureSet.value.has(nr * COLS + nc)) {
        out.add(nr * COLS + nc);
      }
    }
  }
  return out;
});

// 回放时点对应的赛事/救援格索引。
const replayRaceCell = computed(() => props.stage.race.cells[Math.min(props.replayAt, props.stage.race.cells.length - 1)]);
const replayRescueCell = computed(() => props.stage.rescue.cells[Math.min(props.replayAt, props.stage.rescue.cells.length - 1)]);
const cellPx = (id: number) => cellCenter(id);
const grid = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) => r * COLS + c));
</script>

<template>
 <svg viewBox="0 0 820 440" class="plan-map" data-testid="maintenance-map" role="img" aria-label="施工维护台网格方案">
  <rect width="820" height="440" fill="#16302b"/>
  <g stroke="#2a4a43" stroke-width="0.5">
   <line v-for="c in COLS" :key="'v'+c" :x1="c*CELL" :y1="0" :x2="c*CELL" :y2="ROWS*CELL"/>
   <line v-for="r in ROWS" :key="'h'+r" :x1="0" :y1="r*CELL" :x2="COLS*CELL" :y2="r*CELL"/>
  </g>
  <template v-for="row in grid" :key="row[0]">
   <rect v-for="id in row" :key="id" :x="cellPx(id).x-CELL/2" :y="cellPx(id).y-CELL/2" :width="CELL" :height="CELL"
     :fill="closureSet.has(id)?'#b3543f':raceSet.has(id)?'#3f6f63':rescueSet.has(id)?'#5c6fa8':'transparent'"
     :opacity="closureSet.has(id)?0.92:0.55"/>
  </template>
  <g fill="#f2c14e">
   <rect v-for="id in barrierCells" :key="'b'+id" :x="cellPx(id).x-3" :y="cellPx(id).y-3" width="6" height="6" data-testid="barrier"/>
  </g>
  <g v-for="(p,i) in track.marks" :key="'g'+i">
   <circle :cx="p.x" :cy="p.y" r="6" fill="#0e2220" stroke="#fdce7e" stroke-width="2"/>
   <text :x="p.x+9" :y="p.y+4" fill="#fdce7e" font-size="11">门{{i}}</text>
  </g>
  <circle :cx="cellPx(stage.rescue.handoff).x" :cy="cellPx(stage.rescue.handoff).y" r="9" fill="none" stroke="#fff3c4" stroke-width="2" data-testid="handoff"/>
  <circle v-if="replayRaceCell!==undefined" :cx="cellPx(replayRaceCell).x" :cy="cellPx(replayRaceCell).y" r="5" fill="#ff704f"/>
  <circle v-if="replayRescueCell!==undefined" :cx="cellPx(replayRescueCell).x" :cy="cellPx(replayRescueCell).y" r="5" fill="#9db4ff"/>
 </svg>
</template>

<style scoped>
.plan-map {width:100%;aspect-ratio:820/440;border:1px solid #56716b;border-radius:6px;background:#16302b;}
</style>
