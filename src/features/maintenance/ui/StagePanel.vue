<script setup lang="ts">
import { computed } from 'vue';
import { cellLabel, formatClock, buildTimeline } from '../lib/timeline';
import { cellRef } from '../model/grid';
import type { StagePlan } from '../model/planner';

const props = defineProps<{ stage: StagePlan }>();
const timeline = computed(() => buildTimeline(props.stage));
const handoff = computed(() => cellRef(props.stage.rescue.handoff));
const shown = computed(() => timeline.value.slice(0, 26));
</script>

<template>
 <section class="stage-panel" data-testid="stage-panel">
  <header>
   <h3>阶段 {{stage.index+1}} · 封闭段 {{stage.closure.seg}} 的 {{stage.closure.side===1?'左':'右'}}侧车道</h3>
   <span class="badge">{{stage.closure.cells.length}} 个施工格</span>
  </header>
  <div class="metrics">
   <div><b data-testid="barrier-count">{{stage.barrierCount}}</b><em>围挡边</em></div>
   <div><b>{{stage.barrierAdjust===null?'初设':stage.barrierAdjust}}</b><em>较上阶段调整</em></div>
   <div><b>{{stage.race.cells.length}}</b><em>赛事环线格</em></div>
   <div><b>{{stage.rescue.cells.length}}</b><em>救援通道格</em></div>
  </div>
  <ul class="gates">
   <li v-for="g in stage.race.gateEvents" :key="g.gate" :data-forward="g.forward">
    门{{g.gate}} {{g.forward?'正向':'反向'}} · {{formatClock(g.time)}}
   </li>
  </ul>
  <p class="ports">救援独立出入口：入口 {{cellLabel(stage.rescue.entry)}} → 出口 {{cellLabel(stage.rescue.exit)}}（两个不同边界港）</p>
  <div class="handoff" data-testid="handoff-note">
   <strong>唯一共用交接点 ({{handoff.c}},{{handoff.r}})</strong>
   <p>赛事车于 {{formatClock(stage.handoffRaceTime)}} 占用该格，救援车于 {{formatClock(stage.handoffRescueTime)}} 占用，
   错峰 {{formatClock(Math.abs(stage.handoffRaceTime-stage.handoffRescueTime))}}。两条路线在该格不同时实占，
   其余格互不重叠；救援车到达时赛事线已清空该格。</p>
  </div>
  <table class="timeline" data-testid="timeline">
   <thead><tr><th>步</th><th>时点</th><th>赛事格</th><th>救援格</th><th>交接</th></tr></thead>
   <tbody>
    <tr v-for="row in shown" :key="row.step" :class="{on:row.handoff}">
     <td>{{row.step}}</td><td>{{row.time}}</td><td>{{row.raceCell??'—'}}</td><td>{{row.rescueCell??'—'}}</td>
     <td>{{row.handoff?'●':''}}</td>
    </tr>
   </tbody>
  </table>
  <p class="more">共 {{timeline.length}} 个时点，表中展示前 26 行；完整格序列见下方路线。</p>
  <details><summary>赛事完整格序列（{{stage.race.cells.length}} 格）</summary>
   <p class="seq">{{stage.race.cells.map(cellLabel).join(' ')}}</p></details>
  <details><summary>救援完整格序列（{{stage.rescue.cells.length}} 格）</summary>
   <p class="seq">{{stage.rescue.cells.map(cellLabel).join(' ')}}</p></details>
 </section>
</template>

<style scoped>
.stage-panel {border:1px solid #56716b;border-radius:8px;padding:12px;background:#1d3733;display:grid;gap:10px;}
.stage-panel header {display:flex;justify-content:space-between;align-items:center;gap:8px;}
h3 {margin:0;font-size:15px;}
.badge {font-size:12px;background:#7a3f31;padding:2px 8px;border-radius:10px;}
.metrics {display:grid;grid-template-columns:repeat(4,1fr);gap:8px;}
.metrics div {background:#24463f;border-radius:6px;padding:8px;display:grid;gap:2px;text-align:center;}
.metrics b {font-size:20px;color:#ffd098;}
.metrics em {font-style:normal;font-size:11px;color:#9fc3b6;}
.gates {list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:6px;}
.gates li {font-size:12px;background:#24463f;padding:3px 8px;border-radius:10px;}
.gates li[data-forward="false"] {background:#6e2f2f;}
.ports,.handoff p,.more {margin:0;font-size:12px;color:#cfe2da;line-height:1.6;}
.handoff {background:#3a3a22;border:1px solid #8a7f3d;border-radius:6px;padding:8px;}
.handoff strong {color:#ffe7a3;font-size:13px;}
table {width:100%;border-collapse:collapse;font-size:12px;}
th,td {border:1px solid #3d5c55;padding:4px 6px;text-align:center;font-variant-numeric:tabular-nums;}
th {background:#24463f;color:#ffd098;}
tr.on {background:#4a4526;}
.seq {font-size:11px;line-height:1.8;color:#b9d6cb;word-break:break-all;margin:6px 0 0;}
summary {cursor:pointer;font-size:12px;color:#9fd3c2;}
</style>
