import { shallowRef, type Ref } from 'vue';
import { api } from '../services/api';
import { normalizeTimelineDocument } from '../utils/timelineDocument';
import type { TimelineDocument } from '../types/models';

/**
 * 编年史文档的单一运行时数据源。
 *
 * 数据源是 `/api/timeline`（服务端读 data/timeline.json）。此前曾把整份
 * timeline.json 静态 import 进 bundle 当「零延迟首屏兜底」——186 个版本 +
 * 284 条 entry 约 443KB 被烤进 homeMedia chunk，而真正需要的往往只是最近
 * 几条。改为：空文档起步 + 挂载即拉最新；同页面会话只发一次请求，多个消费
 * 方共享同一份响应式文档。
 */
const timelineDoc = shallowRef<TimelineDocument>(normalizeTimelineDocument([]));

let inflight: Promise<void> | null = null;
let refreshed = false;
const loading = shallowRef(false);
const error = shallowRef<string | null>(null);

export function useTimelineStatus() {
  return { loading, error };
}

async function fetchLatest(): Promise<void> {
  loading.value = true;
  error.value = null;
  try {
    const remote = await api.fetchTimeline();
    // 服务端已做 schema 校验；再 normalize 一次保持防御性一致。
    timelineDoc.value = normalizeTimelineDocument(remote);
    refreshed = true;
  } catch (cause) {
    error.value = '编年史加载失败，请重试。';
    console.warn('[timeline] 运行时文档拉取失败', cause);
  } finally {
    loading.value = false;
  }
}

/** 触发一次运行时刷新；并发调用合并为同一次请求。 */
export function ensureFreshTimelineDocument(): Promise<void> {
  if (refreshed) return Promise.resolve();
  inflight ??= fetchLatest().finally(() => {
    inflight = null;
  });
  return inflight;
}

/** 共享响应式编年史文档（先空档、后运行时热填）。 */
export function useTimelineDocument(): Ref<TimelineDocument> {
  void ensureFreshTimelineDocument();
  return timelineDoc;
}
