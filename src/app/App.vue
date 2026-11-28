<script setup lang="ts">
import { ref } from 'vue';
import { Flag, HardHat, TimerReset } from 'lucide-vue-next';
import { Circuit, TrackPicker } from '../features/track';
import { DrivePad } from '../features/drive';
import { SurfaceReadout } from '../features/surface';
import { RaceClock } from '../features/timing';
import { GhostToggle } from '../features/ghost';
import { MaintenanceConsole } from '../features/maintenance';
import { useRace } from './session';
const {index,track,controls,car,next,elapsed,racing,status,best,shown,surface,ghost,start,reset}=useRace();
const view=ref<'race'|'maintenance'>('race');
</script>
<template>
<header><h1><Flag :size="22"/>砾线拉力</h1>
 <nav class="views">
  <button type="button" :class="{on:view==='race'}" @click="view='race'"><Flag :size="15"/>比赛</button>
  <button type="button" :class="{on:view==='maintenance'}" @click="view='maintenance'"><HardHat :size="15"/>维护台</button>
 </nav>
 <TrackPicker :index="index" @select="reset"/></header>
<main>
 <template v-if="view==='race'">
  <RaceClock :elapsed="elapsed" :next="next" :count="track.marks.length-1" :best="best?.time??null" :status="status"/>
  <Circuit :track="track" :car="car" :ghost="ghost" :next="next"/>
  <div class="tools"><SurfaceReadout :surface="surface"/><b data-testid="speed">{{Math.round(car.speed*26)}} km/h</b></div>
  <div class="controls"><DrivePad @key="controls.set"/><GhostToggle :available="!!best" :active="shown" @toggle="shown=!shown"/>
    <button @click="start"><TimerReset :size="16"/>{{racing?'重赛':'开始'}}</button></div>
 </template>
 <MaintenanceConsole v-else :track="track"/>
</main>
</template>
<style scoped>
.views {display:flex;gap:6px;}
.views button.on {background:#3d6b5f;border-color:#93caba;color:#eafff6;}
</style>
