import type { TimelineEvent } from '../types/models';

/**
 * 编年史（Git-Branch 版本卡）共用的呈现知识与筛选逻辑。
 *
 * 提交类型的标签/配色原先在 ClassicTimelineBoard 与 ReleaseDetail 里各写了一份
 * 完全相同的表，加一个类型就要改两处（历史上已经漂移过一次）。这里收成唯一真源，
 * 两个组件都从这里取。
 */

export interface CommitMeta {
  /** 分支语义标签，沿用 git 分支的隐喻。 */
  branch: string;
  label: string;
  color: string;
  background: string;
}

export const CHRONICLE_COMMIT_META: Record<TimelineEvent['type'], CommitMeta> = {
  milestone: { branch: 'milestone', label: 'Milestone', color: '#f59e42', background: 'rgba(245, 158, 66, .12)' },
  feature: { branch: 'feature', label: 'Feature', color: '#28c840', background: 'rgba(40, 200, 64, .11)' },
  update: { branch: 'main', label: 'Update', color: '#58a6ff', background: 'rgba(88, 166, 255, .11)' },
  launch: { branch: 'release', label: 'Launch', color: '#c45eff', background: 'rgba(196, 94, 255, .11)' },
  optimization: { branch: 'refactor', label: 'Optimize', color: '#febc2e', background: 'rgba(254, 188, 46, .12)' },
  fix: { branch: 'hotfix', label: 'Fix', color: '#ff5f57', background: 'rgba(255, 95, 87, .11)' },
  refactor: { branch: 'refactor', label: 'Refactor', color: '#febc2e', background: 'rgba(254, 188, 46, .12)' },
  perf: { branch: 'perf', label: 'Perf', color: '#20c9a6', background: 'rgba(32, 201, 166, .11)' },
};

/** 版本层级标签（MAJOR / MINOR / PATCH / …）。 */
export const CHRONICLE_KIND_LABELS: Record<string, string> = {
  major: 'MAJOR',
  minor: 'MINOR',
  patch: 'PATCH',
  milestone: 'MILESTONE',
  unreleased: '未发布',
};

export function commitMeta(type: TimelineEvent['type']): CommitMeta {
  return CHRONICLE_COMMIT_META[type] ?? {
    branch: 'main',
    label: String(type).toUpperCase(),
    color: 'var(--color-primary)',
    background: 'transparent',
  };
}

export function commitTypeLabel(type: TimelineEvent['type']): string {
  return commitMeta(type).label;
}

export function commitTypeColor(type: TimelineEvent['type']): string {
  return commitMeta(type).color;
}

export function chronicleKindLabel(kind: string): string {
  return CHRONICLE_KIND_LABELS[kind] ?? kind.toUpperCase();
}

/* === 版本卡列表：年份分组 + 渐进展示 + 筛选 === */

/** 版本卡（Board 与 Detail 共享的最小形状）。 */
export interface ChronicleReleaseLike {
  id: string;
  version: string | null;
  kind: string;
  title: string;
  summary: string;
  date: string;
  commitCount: number;
  typeCounts: { type: TimelineEvent['type']; label: string; color: string; count: number }[];
  events: TimelineEvent[];
}

export interface ChronicleYearGroup<T extends ChronicleReleaseLike> {
  /** '2026' / '2025' / 'unknown' */
  year: string;
  label: string;
  releases: T[];
  commitCount: number;
}

/** 版本日期取 `YYYY-MM-DD` 的年份；缺失时归入"未标注"。 */
export function releaseYear(date: string): string {
  const match = /^(\d{4})-/.exec(date ?? '');
  return match ? match[1] : 'unknown';
}

/**
 * 按年份分组。顺序保持传入顺序（调用方已按版本号倒序），只在年份切换处分段，
 * 不额外排序——编年史的顺序语义属于上游。
 */
export function groupReleasesByYear<T extends ChronicleReleaseLike>(
  releases: readonly T[],
): ChronicleYearGroup<T>[] {
  const groups: ChronicleYearGroup<T>[] = [];
  releases.forEach((release) => {
    const year = releaseYear(release.date);
    const last = groups[groups.length - 1];
    if (last && last.year === year) {
      last.releases.push(release);
      last.commitCount += release.commitCount;
      return;
    }
    groups.push({
      year,
      label: year === 'unknown' ? '未标注日期' : year,
      releases: [release],
      commitCount: release.commitCount,
    });
  });
  return groups;
}

export interface ChronicleFilter {
  /** 自由文本：匹配版本号 / 标题 / 摘要。 */
  query: string;
  /** 只看含这些提交类型的版本；空集合 = 不筛。 */
  types: readonly TimelineEvent['type'][];
  /** 只看这些版本层级；空集合 = 不筛。 */
  kinds: readonly string[];
}

export const EMPTY_CHRONICLE_FILTER: ChronicleFilter = { query: '', types: [], kinds: [] };

function matchesQuery(release: ChronicleReleaseLike, query: string): boolean {
  if (!query) return true;
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return (
    (release.version ?? '').toLowerCase().includes(needle)
    || release.title.toLowerCase().includes(needle)
    || release.summary.toLowerCase().includes(needle)
  );
}

function matchesTypes(release: ChronicleReleaseLike, types: readonly TimelineEvent['type'][]): boolean {
  if (!types.length) return true;
  return release.typeCounts.some(entry => types.includes(entry.type));
}

export function filterReleases<T extends ChronicleReleaseLike>(
  releases: readonly T[],
  filter: ChronicleFilter,
): T[] {
  if (!filter.query.trim() && !filter.types.length && !filter.kinds.length) return [...releases];
  return releases.filter(release => (
    matchesQuery(release, filter.query)
    && matchesTypes(release, filter.types)
    && (filter.kinds.length === 0 || filter.kinds.includes(release.kind))
  ));
}

/** 筛选栏的类型分面：按出现次数倒序，取前 limit 个（多余的进不了标签栏）。 */
export function releaseTypeFacets<T extends ChronicleReleaseLike>(
  releases: readonly T[],
  limit = 6,
): { type: TimelineEvent['type']; label: string; color: string; count: number }[] {
  const counts = new Map<TimelineEvent['type'], number>();
  releases.forEach((release) => {
    const seen = new Set<TimelineEvent['type']>();
    release.typeCounts.forEach((entry) => {
      if (seen.has(entry.type)) return;
      seen.add(entry.type);
      counts.set(entry.type, (counts.get(entry.type) ?? 0) + 1);
    });
  });
  return [...counts.entries()]
    // 次数相同的类型按名称定序：分面顺序不能依赖 Map 的插入顺序，
    // 否则同一份数据在不同筛选路径下会得到不同的标签栏排列
    .sort(([leftType, leftCount], [rightType, rightCount]) => (
      rightCount - leftCount || leftType.localeCompare(rightType)
    ))
    .slice(0, limit)
    .map(([type, count]) => ({
      type,
      label: commitTypeLabel(type),
      color: commitTypeColor(type),
      count,
    }));
}

/**
 * 渐进展示窗口：140+ 个版本卡一次性进 DOM 会让首屏解析与滚动显现级联都变重。
 * 首次只渲染 `initial` 张，之后每次补 `step` 张。返回新的可见数量。
 */
export function growReleaseWindow(visible: number, total: number, step: number): number {
  return Math.min(total, Math.max(0, visible) + Math.max(1, step));
}

export const CHRONICLE_INITIAL_WINDOW = 12;
export const CHRONICLE_WINDOW_STEP = 18;
