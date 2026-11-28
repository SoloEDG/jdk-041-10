import type { StagePlan } from '../model/planner';

// 已公布阶段带版本号且不可变：后续草稿只写 draft 键，永不覆盖 published 旧场结果。
const PUBLISHED_KEY = (trackId: string) => `gravel-clock:maintenance:published:1:${trackId}`;
const DRAFT_KEY = (trackId: string) => `gravel-clock:maintenance:draft:1:${trackId}`;

export interface PublishedStage extends StagePlan {
  trackId: string;
  publishedAt: number;
  revision: number;
}

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function readPublished(trackId: string): PublishedStage[] {
  const data = safeParse<PublishedStage[]>(localStorage.getItem(PUBLISHED_KEY(trackId)));
  return Array.isArray(data) ? data : [];
}

// 公布即冻结：把当前草稿阶段快照写入，返回新的不可变列表；无草稿时返回旧列表。
export function publishStages(trackId: string, stages: StagePlan[]): PublishedStage[] {
  const previous = readPublished(trackId);
  const revisionBase = previous.reduce((max, s) => Math.max(max, s.revision), 0);
  const now = Date.now();
  const frozen: PublishedStage[] = stages.map((stage, i) => ({
    ...structuredClone(stage),
    trackId,
    publishedAt: now,
    revision: revisionBase + i + 1,
  }));
  const merged = [...previous, ...frozen];
  try {
    localStorage.setItem(PUBLISHED_KEY(trackId), JSON.stringify(merged));
    localStorage.removeItem(DRAFT_KEY(trackId));
  } catch {
    // 存储不可用时仍返回内存结果，界面会提示保存失败。
  }
  return merged;
}

export function readDraft(trackId: string): StagePlan[] | null {
  return safeParse<StagePlan[]>(localStorage.getItem(DRAFT_KEY(trackId)));
}

// 草稿独立存放，改动草稿不会影响任何已公布阶段的回放与结果。
export function writeDraft(trackId: string, stages: StagePlan[]): boolean {
  try {
    localStorage.setItem(DRAFT_KEY(trackId), JSON.stringify(stages));
    return true;
  } catch {
    return false;
  }
}
