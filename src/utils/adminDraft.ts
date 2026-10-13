import type { TimelineDocument } from '../types/models.ts';

export function cloneDraft<T>(value: T): T {
  if (value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

export function sameDraft(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  if (Array.isArray(left) !== Array.isArray(right)) return false;
  const a = left as Record<string, unknown>;
  const b = right as Record<string, unknown>;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && sameDraft(a[key], b[key]));
}

/** 接纳服务端归一化结果，同时保留请求发出后继续输入的字段。数组作为一个编辑单元。 */
export function reconcileDraft<T>(current: T, submitted: T, saved: T): T {
  if (sameDraft(current, submitted)) return cloneDraft(saved);
  if (!current || !submitted || !saved || typeof current !== 'object' || typeof submitted !== 'object' || typeof saved !== 'object'
    || Array.isArray(current) || Array.isArray(submitted) || Array.isArray(saved)) return cloneDraft(current);
  const local = current as Record<string, unknown>;
  const sent = submitted as Record<string, unknown>;
  const remote = saved as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    if (sameDraft(local[key], sent[key])) {
      if (Object.hasOwn(remote, key)) result[key] = cloneDraft(remote[key]);
    } else if (Object.hasOwn(local, key)) {
      result[key] = Object.hasOwn(sent, key) && Object.hasOwn(remote, key)
        ? reconcileDraft(local[key], sent[key], remote[key]) : cloneDraft(local[key]);
    }
  }
  return result as T;
}

function entryScope(entry: TimelineDocument['entries'][number]): string {
  return entry.presentation.releaseId ? `release:${entry.presentation.releaseId}` : `month:${entry.git.date?.slice(0, 7) ?? 'undated'}`;
}

export function timelineScopeDraft(document: TimelineDocument, scope: string) {
  if (scope === 'meta') return document.meta;
  const release = document.releases.find(item => `release:${item.id}` === scope);
  return {
    release: release && { title: release.title, summary: release.summary, featured: release.featured },
    entries: document.entries.filter(entry => entryScope(entry) === scope).map(entry => ({ id: entry.id, content: entry.content, presentation: entry.presentation })),
  };
}

/** 只接纳已保存分组的回应；其他脏分组与保存途中继续输入的内容仍留在草稿中。 */
export function reconcileTimelineSave(current: TimelineDocument, submitted: TimelineDocument, saved: TimelineDocument, scope: string, dirty: ReadonlySet<string>): TimelineDocument {
  const next = cloneDraft(saved);
  if (scope === 'meta') next.meta = reconcileDraft(current.meta, submitted.meta, next.meta);
  else if (dirty.has('meta')) next.meta = { ...next.meta, title: current.meta.title, intro: current.meta.intro, currentReleaseId: current.meta.currentReleaseId };
  const localReleases = new Map(current.releases.map(release => [release.id, release]));
  const sentReleases = new Map(submitted.releases.map(release => [release.id, release]));
  for (const release of next.releases) {
    const key = `release:${release.id}`;
    const local = localReleases.get(release.id);
    const sent = sentReleases.get(release.id);
    if (!local || !sent || (!dirty.has(key) && key !== scope)) continue;
    for (const field of ['title', 'summary', 'featured'] as const) {
      Object.assign(release, { [field]: key === scope ? reconcileDraft(local[field], sent[field], release[field]) : local[field] });
    }
  }
  const localEntries = new Map(current.entries.map(entry => [entry.id, entry]));
  const sentEntries = new Map(submitted.entries.map(entry => [entry.id, entry]));
  for (const entry of next.entries) {
    const local = localEntries.get(entry.id);
    const sent = sentEntries.get(entry.id);
    if (!local || !sent) continue;
    const key = entryScope(sent);
    if (key === scope) {
      entry.content = reconcileDraft(local.content, sent.content, entry.content);
      entry.presentation = reconcileDraft(local.presentation, sent.presentation, entry.presentation);
    } else if (dirty.has(key)) {
      entry.content = cloneDraft(local.content);
      entry.presentation = cloneDraft(local.presentation);
    }
  }
  return next;
}
