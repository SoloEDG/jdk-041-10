import { computed, ref, shallowRef } from 'vue';
import type { Track } from '../../../shared/race';
import { planMaintenance, type StagePlan } from '../model/planner';
import { publishStages, readDraft, readPublished, writeDraft, type PublishedStage } from '../lib/storage';

export function useMaintenance(trackRef: { value: Track }) {
  const computedPlan = shallowRef(planMaintenance(trackRef.value));
  const draft = shallowRef<StagePlan[] | null>(readDraft(trackRef.value.id));
  const published = shallowRef<PublishedStage[]>(readPublished(trackRef.value.id));
  const activeStage = ref(0);
  const replayAt = ref(0);
  const saveNotice = ref('');

  const stages = computed<StagePlan[]>(() => draft.value ?? computedPlan.value?.stages ?? []);
  const totalAdjust = computed(() => computedPlan.value?.totalAdjust ?? 0);
  const current = computed(() => stages.value[Math.min(activeStage.value, stages.value.length - 1)]);

  function reload(track: Track) {
    computedPlan.value = planMaintenance(track);
    draft.value = readDraft(track.id);
    published.value = readPublished(track.id);
    activeStage.value = 0;
    replayAt.value = 0;
    saveNotice.value = '';
  }

  // 草稿编辑：只改内存草稿并单独持久化，已公布阶段保持不变。
  function saveDraft() {
    if (!stages.value.length) return;
    saveNotice.value = writeDraft(trackRef.value.id, stages.value) ? '草稿已保存，不影响已公布阶段' : '草稿保存失败';
  }

  function publish() {
    if (!stages.value.length) return;
    published.value = publishStages(trackRef.value.id, stages.value);
    draft.value = null;
    saveNotice.value = `已公布并冻结 ${stages.value.length} 个阶段`;
  }

  return {
    stages, totalAdjust, current, activeStage, replayAt, published, draft, saveNotice,
    reload, saveDraft, publish,
  };
}
