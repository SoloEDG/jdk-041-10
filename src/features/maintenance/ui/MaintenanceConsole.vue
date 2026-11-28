<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { HardHat, Play, Save, Send, RotateCcw } from 'lucide-vue-next';
import type { Track } from '../../../shared/race';
import { useMaintenance } from '../lib/session';
import type { PublishedStage } from '../lib/storage';
import { formatClock } from '../lib/timeline';
import { CELL_TICK_MS } from '../model/planner';
import PlanMap from './PlanMap.vue';
import StagePanel from './StagePanel.vue';

const props = defineProps<{ track: Track }>();
const {
  stages, totalAdjust, current, activeStage, replayAt, published, saveNotice,
  reload, saveDraft, publish,
} = useMaintenance(computed(() => props.track));

watch(() => props.track.id, () => reload(props.track));
const tab = ref<'draft' | 'archive'>('draft');
let timer: number | undefined;
const playing = ref(false);

const replayStage = computed(() => (tab.value === 'archive' ? published.value[activeStage.value] : current.value));
const maxStep = computed(() => Math.max(replayStage.value?.race.cells.length ?? 1, replayStage.value?.rescue.cells.length ?? 1));

function stop() {
  if (timer) window.clearInterval(timer);
  timer = undefined;
  playing.value = false;
}
function play() {
  if (!replayStage.value) return;
  stop();
  playing.value = true;
  timer = window.setInterval(() => {
    replayAt.value += 1;
    if (replayAt.value >= maxStep.value) stop();
  }, 180);
}
function restart() {
  stop();
  replayAt.value = 0;
}
onUnmounted(stop);

function selectStage(i: number) {
  activeStage.value = i;
  restart();
}
const replayTime = computed(() => formatClock(replayAt.value * CELL_TICK_MS));
</script>

<template>
 <section class="console" data-testid="maintenance-console">
  <header class="console-head">
   <h2><HardHat :size="19"/>赛道维护台 · 施工绕行</h2>
   <div class="tabs">
    <button type="button" :class="{on:tab==='draft'}" @click="tab='draft'">施工方案</button>
    <button type="button" :class="{on:tab==='archive'}" @click="tab='archive'">已公布阶段 ({{published.length}})</button>
   </div>
  </header>

  <div v-if="tab==='draft'" class="draft-view">
   <div class="summary">
    <span>三阶段最小围挡调整合计 <b data-testid="total-adjust">{{totalAdjust}}</b> 条边</span>
    <span>每阶段均可办赛，且救援车保留独立出入口</span>
   </div>
   <nav class="stage-tabs">
    <button v-for="(s,i) in stages" :key="i" type="button" :class="{on:activeStage===i}" @click="selectStage(i)">
     阶段{{i+1}} · 段{{s.closure.seg}}</button>
   </nav>
   <template v-if="current">
    <PlanMap :track="track" :stage="current" :replay-at="replayAt"/>
    <div class="replay">
     <button type="button" @click="playing?stop():play()"><Play :size="15"/>{{playing?'暂停':'回放'}}</button>
     <button type="button" @click="restart"><RotateCcw :size="15"/>复位</button>
     <span>回放时点 {{replayTime}} / 格索引 {{replayAt}}</span>
    </div>
    <StagePanel :stage="current"/>
    <div class="actions">
     <button type="button" @click="saveDraft"><Save :size="15"/>保存草稿（不改旧场）</button>
     <button type="button" @click="publish"><Send :size="15"/>公布并冻结阶段</button>
     <p v-if="saveNotice" role="status">{{saveNotice}}</p>
    </div>
   </template>
  </div>

  <div v-else class="archive-view">
   <p v-if="!published.length" class="empty">暂无已公布阶段。公布后的阶段带修订号且不可再编辑，可随时回放。</p>
   <template v-else>
    <nav class="stage-tabs">
     <button v-for="(s,i) in published" :key="s.revision" type="button" :class="{on:activeStage===i}" @click="selectStage(i)">
     修订{{s.revision}} · 阶段{{s.index+1}}</button>
    </nav>
    <template v-if="replayStage">
     <PlanMap :track="track" :stage="replayStage" :replay-at="replayAt"/>
     <div class="replay">
      <button type="button" @click="playing?stop():play()"><Play :size="15"/>{{playing?'暂停':'回放'}}</button>
      <button type="button" @click="restart"><RotateCcw :size="15"/>复位</button>
      <span>公布于 {{new Date((replayStage as PublishedStage).publishedAt).toLocaleString()}} · 时点 {{replayTime}}</span>
     </div>
     <StagePanel :stage="replayStage"/>
    </template>
   </template>
  </div>
 </section>
</template>

<style scoped>
.console {border:1px solid #56716b;border-radius:10px;padding:14px;background:#182f2b;display:grid;gap:12px;}
.console-head {display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;}
h2 {margin:0;font-size:17px;display:flex;align-items:center;gap:7px;}
.tabs,.stage-tabs {display:flex;gap:6px;flex-wrap:wrap;}
.tabs button.on,.stage-tabs button.on {background:#3d6b5f;border-color:#93caba;color:#eafff6;}
.summary {display:flex;gap:14px;flex-wrap:wrap;font-size:13px;color:#cfe2da;}
.summary b {color:#ffd098;font-size:16px;}
.draft-view,.archive-view {display:grid;gap:10px;}
.replay,.actions {display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;color:#cfe2da;}
.actions p {margin:0;color:#ffd098;}
.empty {font-size:13px;color:#9fc3b6;}
</style>
