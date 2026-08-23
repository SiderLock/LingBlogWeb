import { shallowRef, type Ref } from 'vue';
import staticTimeline from '../../data/timeline.json';
import { api } from '../services/api';
import { normalizeTimelineDocument } from '../utils/timelineDocument';
import type { TimelineDocument } from '../types/models';

/**
 * 编年史文档的单一运行时数据源。
 *
 * 背景：/timeline、MiniChangelog、HomeChroniclePreview 过去直接静态 import
 * data/timeline.json——数据在构建期被烘焙进 bundle，后台编辑或 Git 同步写入的
 * 新版本要等到下次重新构建才会出现（用户视角就是「我写的 timeline.json 前端
 * 没渲染」）。改为：静态导入提供零延迟首屏兜底，挂载后从 /api/timeline 拉取
 * 最新文档热替换；同一页面会话只发一次请求，三个消费方共享同一份响应式文档。
 */
const timelineDoc = shallowRef<TimelineDocument>(normalizeTimelineDocument(staticTimeline));

let inflight: Promise<void> | null = null;
let refreshed = false;

async function fetchLatest(): Promise<void> {
  try {
    const remote = await api.fetchTimeline();
    // 服务端已做 schema 校验；再 normalize 一次保持防御性一致。
    timelineDoc.value = normalizeTimelineDocument(remote);
  } catch (error) {
    // 静态兜底已在页面上，拉取失败不打扰用户，仅留诊断线索。
    console.warn('[timeline] 运行时文档拉取失败，使用构建期快照', error);
  }
}

/** 触发一次运行时刷新；并发调用合并为同一次请求。 */
export function ensureFreshTimelineDocument(): Promise<void> {
  if (refreshed) return Promise.resolve();
  inflight ??= fetchLatest().finally(() => {
    refreshed = true;
    inflight = null;
  });
  return inflight;
}

/** 共享响应式编年史文档（先构建期快照、后运行时热替换）。 */
export function useTimelineDocument(): Ref<TimelineDocument> {
  void ensureFreshTimelineDocument();
  return timelineDoc;
}
