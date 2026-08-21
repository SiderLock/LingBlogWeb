import type {
  TimelineContent,
  TimelineDocument,
  TimelineEntry,
  TimelineEvent,
  TimelineGitFact,
  TimelineMeta,
  TimelinePresentation,
  TimelineRelease,
  TimelineReleaseKind,
  TimelineVisibility,
} from '../types/models';

export const TIMELINE_EVENT_TYPES = [
  'milestone', 'feature', 'update', 'launch', 'optimization', 'fix', 'refactor', 'perf',
] as const satisfies readonly TimelineEvent['type'][];

export const TIMELINE_RELEASE_KINDS = ['major', 'minor', 'patch', 'milestone'] as const;
export const TIMELINE_VISIBILITIES = ['public', 'hidden'] as const;

export type TimelineCommitInput = {
  sha: string;
  subject: string;
  date: string;
  type: TimelineEvent['type'];
  releaseVersion?: string | null;
};

export type TimelineMergeOptions = {
  syncAt?: string;
  releaseCommitShas?: Record<string, string>;
  legacyCommitMap?: Record<string, { shortSha: string; fullSha: string; source: 'git-rev-parse' }>;
};

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const result = value.trim();
  return result.length > 0 ? result : null;
}

function compactSummary(value: string): string | null {
  const normalized = value.trim();
  if (!normalized) return null;
  return normalized.length <= 240 ? normalized : `${normalized.slice(0, 237)}…`;
}

function id(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return text(value);
}

function date(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return null;
  const candidate = value.trim();
  const [yearText, monthText, dayText] = candidate.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const parsed = new Date(0);
  parsed.setUTCHours(0, 0, 0, 0);
  parsed.setUTCFullYear(year, month - 1, day);
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day
    ? candidate
    : null;
}

function isType(value: unknown): value is TimelineEvent['type'] {
  return typeof value === 'string' && (TIMELINE_EVENT_TYPES as readonly string[]).includes(value);
}

function isReleaseKind(value: unknown): value is TimelineReleaseKind {
  return typeof value === 'string' && (TIMELINE_RELEASE_KINDS as readonly string[]).includes(value);
}

function isVisibility(value: unknown): value is TimelineVisibility {
  return typeof value === 'string' && (TIMELINE_VISIBILITIES as readonly string[]).includes(value);
}

function normalizeSha(value: unknown): string | null {
  const candidate = text(value);
  return candidate && /^[a-f0-9]{7,40}$/.test(candidate) ? candidate : null;
}

function normalizeVersion(value: unknown): string | null {
  const candidate = text(value);
  return candidate && /^v\d+\.\d+\.\d+$/.test(candidate) ? candidate : null;
}

function normalizeHighlights(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string')
    .map(item => item.trim())
    .filter(Boolean)
    .slice(0, 8);
}

function normalizeType(value: unknown): TimelineEvent['type'] {
  return isType(value) ? value : 'update';
}

function normalizeMeta(value: unknown, currentReleaseId: string | null): TimelineMeta {
  const record = isRecord(value) ? value : {};
  return {
    title: text(record.title) ?? '网站编年史',
    intro: typeof record.intro === 'string' ? record.intro.trim() : '',
    currentReleaseId: id(record.currentReleaseId) ?? currentReleaseId,
    lastGitSyncAt: typeof record.lastGitSyncAt === 'string' ? record.lastGitSyncAt : null,
  };
}

function normalizePresentation(value: unknown): TimelinePresentation {
  const record = isRecord(value) ? value : {};
  return {
    releaseId: id(record.releaseId),
    icon: text(record.icon) ?? 'history',
    featured: record.featured === true,
    visibility: isVisibility(record.visibility) ? record.visibility : 'public',
  };
}

function normalizeContent(value: unknown, fallbackTitle: string, fallbackDescription: string): TimelineContent {
  const record = isRecord(value) ? value : {};
  const title = text(record.title) ?? fallbackTitle;
  const summary = typeof record.summary === 'string' ? record.summary.trim() || null : text(record.summary);
  const detail = typeof record.detail === 'string' ? record.detail.trim() || null : text(record.detail);
  return {
    title,
    summary: summary ?? compactSummary(fallbackDescription),
    detail: detail ?? (fallbackDescription || null),
    highlights: normalizeHighlights(record.highlights),
  };
}

function normalizeGit(value: unknown, fallback?: { id: string; date: string | null; title: string; description: string; type: unknown }): TimelineGitFact {
  const record = isRecord(value) ? value : {};
  return {
    sha: normalizeSha(record.sha),
    subject: text(record.subject) ?? fallback?.title ?? fallback?.id ?? '未命名事件',
    date: date(record.date) ?? fallback?.date ?? null,
    type: normalizeType(record.type ?? fallback?.type),
    source: record.source === 'git' ? 'git' : 'legacy',
  };
}

function normalizeEntry(value: unknown): TimelineEntry | null {
  if (!isRecord(value)) return null;
  const entryId = id(value.id);
  if (!entryId) return null;
  const legacyTitle = text(value.title) ?? entryId;
  const legacyDescription = typeof value.description === 'string' ? value.description.trim() : '';
  const nested = isRecord(value.git) || isRecord(value.content) || isRecord(value.presentation);
  const git = normalizeGit(nested ? value.git : value, {
    id: entryId,
    date: date(value.date),
    title: legacyTitle,
    description: legacyDescription,
    type: value.type,
  });
  const content = normalizeContent(nested ? value.content : value, legacyTitle, legacyDescription);
  const presentation = normalizePresentation(nested ? value.presentation : value);
  return { id: entryId, git, content, presentation };
}

function extractReleaseId(title: string): string | null {
  const match = /^(v\d+\.\d+\.\d+)\s*(?:-|—|:)?/.exec(title.trim());
  return match?.[1] ?? null;
}

function extractCommit(description: string): string | null {
  return description.match(/\b[a-f0-9]{7,40}\b/i)?.[0]?.toLowerCase() ?? null;
}

function versionParts(version: string): [number, number, number] {
  const match = /^v(\d+)\.(\d+)\.(\d+)$/.exec(version);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : [0, 0, 0];
}

function compareVersions(a: string, b: string): number {
  const left = versionParts(a);
  const right = versionParts(b);
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

function deriveReleaseKind(version: string, existing: readonly TimelineRelease[]): TimelineReleaseKind {
  const previous = [...existing].sort((a, b) => compareVersions(b.version, a.version)).find(item => compareVersions(item.version, version) < 0);
  if (!previous) return 'major';
  const [major, minor, patch] = versionParts(version);
  const [previousMajor, previousMinor, previousPatch] = versionParts(previous.version);
  if (major !== previousMajor) return 'major';
  if (minor !== previousMinor) return 'minor';
  if (patch !== previousPatch) return 'patch';
  return 'milestone';
}

function sortEntries(entries: readonly TimelineEntry[]): TimelineEntry[] {
  return [...entries].sort((a, b) => {
    const dateOrder = (b.git.date ?? '').localeCompare(a.git.date ?? '');
    if (dateOrder !== 0) return dateOrder;
    const shaOrder = (b.git.sha ?? '').localeCompare(a.git.sha ?? '');
    if (shaOrder !== 0) return shaOrder;
    const aNumber = Number(a.id);
    const bNumber = Number(b.id);
    if (Number.isFinite(aNumber) && Number.isFinite(bNumber) && aNumber !== bNumber) return bNumber - aNumber;
    return b.id.localeCompare(a.id, 'en');
  });
}

function sortReleases(releases: readonly TimelineRelease[]): TimelineRelease[] {
  return [...releases].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || compareVersions(b.version, a.version));
}

function createLegacyReleases(entries: readonly TimelineEntry[]): TimelineRelease[] {
  const byId = new Map<string, TimelineRelease>();
  entries.forEach(entry => {
    const releaseId = entry.presentation.releaseId ?? extractReleaseId(entry.content.title ?? entry.git.subject);
    if (!releaseId) return;
    const existing = byId.get(releaseId);
    const commit = entry.git.sha ?? extractCommit(entry.content.detail ?? '');
    if (existing) {
      if (!existing.commit && commit) existing.commit = commit;
      if ((entry.git.date ?? '') < (existing.date ?? '')) existing.date = entry.git.date;
      return;
    }
    byId.set(releaseId, {
      id: releaseId,
      version: releaseId,
      kind: deriveReleaseKind(releaseId, [...byId.values()]),
      date: entry.git.date,
      title: (entry.content.title ?? entry.git.subject).replace(/^v\d+\.\d+\.\d+\s*(?:-|—|:)?\s*/, '').trim() || null,
      summary: entry.content.summary,
      commit,
      featured: releaseId === 'v5.0.0',
    });
  });
  return sortReleases([...byId.values()]);
}

export function normalizeTimelineDocument(input: unknown): TimelineDocument {
  const root = isRecord(input) && !Array.isArray(input) ? input : null;
  const rawEntries = root && Array.isArray(root.entries) ? root.entries : Array.isArray(input) ? input : [];
  const entries = rawEntries.map(normalizeEntry).filter((entry): entry is TimelineEntry => entry !== null);
  if (!root) {
    entries.forEach(entry => {
      if (!entry.presentation.releaseId) entry.presentation.releaseId = extractReleaseId(entry.content.title ?? entry.git.subject);
    });
  }
  const orderedEntries = sortEntries(entries);
  const rawReleases = root && Array.isArray(root.releases) ? root.releases : [];
  const releases = rawReleases.map((value): TimelineRelease | null => {
    if (!isRecord(value)) return null;
    const releaseId = normalizeVersion(value.id) ?? normalizeVersion(value.version);
    if (!releaseId) return null;
    return {
      id: releaseId,
      version: releaseId,
      kind: isReleaseKind(value.kind) ? value.kind : 'milestone',
      date: date(value.date),
      title: typeof value.title === 'string' ? value.title.trim() || null : null,
      summary: typeof value.summary === 'string' ? value.summary.trim() || null : null,
      commit: normalizeSha(value.commit),
      featured: value.featured === true,
    };
  }).filter((release): release is TimelineRelease => release !== null);
  const mergedReleases = releases.length > 0 ? sortReleases(releases) : createLegacyReleases(orderedEntries);
  const currentReleaseId = root && isRecord(root.meta) ? id(root.meta.currentReleaseId) : mergedReleases[0]?.id ?? null;
  return {
    schemaVersion: 2,
    meta: normalizeMeta(root?.meta, currentReleaseId),
    releases: mergedReleases,
    entries: orderedEntries,
  };
}

export function getPublicTimelineEntries(document: TimelineDocument): TimelineEntry[] {
  return document.entries.filter(entry => entry.presentation.visibility === 'public');
}

export function toTimelineEvent(entry: TimelineEntry): TimelineEvent | null {
  if (!entry.git.date) return null;
  return {
    id: entry.id,
    date: entry.git.date,
    title: entry.content.title || entry.git.subject,
    description: entry.content.summary ?? entry.content.detail ?? entry.git.subject,
    type: entry.git.type,
    icon: entry.presentation.icon,
    releaseId: entry.presentation.releaseId,
    gitSha: entry.git.sha,
  };
}

function validateCommit(commit: TimelineCommitInput): void {
  if (!/^[a-f0-9]{7,40}$/.test(commit.sha)) throw new Error('Invalid timeline commit sha');
  if (!commit.subject.trim() || commit.subject.trim().length > 200) throw new Error('Invalid timeline commit subject');
  if (!date(commit.date)) throw new Error('Invalid timeline commit date');
  if (!isType(commit.type)) throw new Error('Invalid timeline commit type');
  if (commit.releaseVersion !== undefined && commit.releaseVersion !== null && !normalizeVersion(commit.releaseVersion)) {
    throw new Error('Invalid timeline release version');
  }
}

function releaseForCommit(releases: readonly TimelineRelease[], sha: string): TimelineRelease | null {
  return releases.find(release => release.commit !== null && (release.commit === sha || sha.startsWith(release.commit))) ?? null;
}

function entryMappingMatches(mapping: TimelineMergeOptions['legacyCommitMap'], entryId: string, sha: string): boolean {
  const candidate = mapping?.[`entry:${entryId}`];
  return Boolean(candidate && candidate.fullSha === sha && candidate.shortSha === sha.slice(0, candidate.shortSha.length));
}

export function mergeTimelineGitFacts(
  input: TimelineDocument | unknown,
  commits: readonly TimelineCommitInput[],
  options: TimelineMergeOptions = {},
): TimelineDocument {
  const document = normalizeTimelineDocument(input);
  const seen = new Set<string>();
  commits.forEach(commit => {
    validateCommit(commit);
    if (seen.has(commit.sha)) throw new Error(`Duplicate SHA: ${commit.sha}`);
    seen.add(commit.sha);
  });

  const entries = document.entries.map(entry => ({
    ...entry,
    git: { ...entry.git },
    content: { ...entry.content, highlights: [...entry.content.highlights] },
    presentation: { ...entry.presentation },
  }));
  const releases = document.releases.map(release => ({ ...release }));

  commits.forEach(commit => {
    const release = releaseForCommit(releases, commit.sha);
    if (release) {
      release.commit = commit.sha;
      release.date = commit.date;
    }
    let entry = entries.find(candidate => candidate.git.sha === commit.sha);
    if (!entry) entry = entries.find(candidate => entryMappingMatches(options.legacyCommitMap, candidate.id, commit.sha));

    const releaseVersion = commit.releaseVersion ?? options.releaseCommitShas?.[commit.sha] ?? null;
    const strictReleaseSubject = /^(release|milestone):\s*v\d+\.\d+\.\d+(?:\s|$)/.test(commit.subject);
    const trustedRelease = Boolean(options.releaseCommitShas?.[commit.sha] && releaseVersion);
    const shouldCreateRelease = Boolean(releaseVersion && (strictReleaseSubject || trustedRelease));
    let targetRelease: TimelineRelease | undefined = releaseVersion ? releases.find(item => item.id === releaseVersion) : undefined;
    if (shouldCreateRelease && !targetRelease && releaseVersion) {
      targetRelease = {
        id: releaseVersion,
        version: releaseVersion,
        kind: deriveReleaseKind(releaseVersion, releases),
        date: commit.date,
        title: null,
        summary: null,
        commit: commit.sha,
        featured: false,
      };
      releases.push(targetRelease);
    } else if (targetRelease && shouldCreateRelease) {
      targetRelease.commit = commit.sha;
      targetRelease.date = commit.date;
    }

    if (!entry) {
      entry = {
        id: commit.sha,
        git: { sha: commit.sha, subject: commit.subject.trim(), date: commit.date, type: commit.type, source: 'git' },
        content: { title: commit.subject.trim(), summary: null, detail: null, highlights: [] },
        presentation: { releaseId: targetRelease?.id ?? null, icon: 'history', featured: false, visibility: 'public' },
      };
      entries.push(entry);
    } else {
      entry.git = { sha: commit.sha, subject: commit.subject.trim(), date: commit.date, type: commit.type, source: 'git' };
      if (targetRelease && !entry.presentation.releaseId) entry.presentation.releaseId = targetRelease.id;
    }
  });

  return {
    schemaVersion: 2,
    meta: { ...document.meta, lastGitSyncAt: options.syncAt ?? new Date().toISOString() },
    releases: sortReleases(releases),
    entries: sortEntries(entries),
  };
}
