export interface BackgroundConfig {
  backgroundImages: string[];
  heroTitle: string;
  heroSubtitle: string;
  splashTagline: string;
  splashEnabled: boolean;
  homeSignatures?: string[];
}

export interface SiteConfig extends BackgroundConfig {
  siteTitle: string;
  pageCopy?: PageCopyConfig;
}

/** Editable text fields shared by the page-copy sections. */
export interface PageCopySection {
  eyebrow?: string;
  title?: string;
  intro?: string;
  supportingText?: string;
  statusText?: string;
  highlightText?: string;
  aboutMoreLabel?: string;
}

export interface PageCopyConfig {
  about?: Pick<PageCopySection, 'eyebrow' | 'supportingText' | 'statusText' | 'highlightText' | 'aboutMoreLabel'>;
  blog?: Pick<PageCopySection, 'eyebrow' | 'title' | 'intro'>;
  friends?: Pick<PageCopySection, 'title' | 'intro'>;
  chronicle?: {
    coverEyebrow?: string;
    coverTitle?: string;
    coverIntro?: string;
    openLabel?: string;
    scoreTitle?: string;
    scoreHighlightText?: string;
  };
}

export type PageCopyFieldName =
  | 'eyebrow'
  | 'title'
  | 'intro'
  | 'supportingText'
  | 'statusText'
  | 'highlightText'
  | 'aboutMoreLabel'
  | 'coverEyebrow'
  | 'coverTitle'
  | 'coverIntro'
  | 'openLabel'
  | 'scoreTitle'
  | 'scoreHighlightText';

export interface PageCopyFieldConstraint {
  maxLength: number;
  maxLineBreaks?: number;
}

export type PageCopyValidationRules = Partial<Record<PageCopyFieldName, PageCopyFieldConstraint>>;
export interface ContactLink {
  label: string;
  /** Lucide icon name from the application's allowlist. */
  icon: string;
  url: string;
}

export interface FriendLink {
  id: string;
  name: string;
  url: string;
  avatar: string;
  description?: string;
}

export interface ProfileInfo {
  displayName: string;
  title: string;
  bio: string;
  avatar: string;
  location?: string;
  contacts: ContactLink[];
  friendLinks: FriendLink[];
  // 新增字段
  username?: string;
  email?: string;
  tags?: Array<{
    title: string;
    subtitle: string;
  }>;
  techStack?: string[];
  /** 档案轨道"阅读完整介绍"按钮的目标文章 slug；空表示隐藏按钮 */
  aboutPostSlug?: string;
  /** Legacy read-only input; new writes must use contacts. */
  socials?: ContactLink[];
}

/** Transport-only marker used by the merged social/contact editor. */
export type ProfileUpdatePayload = ProfileInfo & {
  mergeLegacySocials?: boolean;
};

export interface BlogPostMeta {
  slug: string;
  title: string;
  summary: string;
  tags: string[];
  cover: string;
  createdAt: string;
  updatedAt: string;
  published: boolean;
  wordCount?: number;
  readingMinutes?: number;
  searchText?: string;
}

export interface BlogPostPayload extends BlogPostMeta {
  content: string;
  /** 服务端读取快照的版本；编辑已有正文时必须原样回传。 */
  revision?: string;
}

export interface AdminCredentials {
  username: string;
  password: string;
}

export interface AdminConfig {
  credentials: AdminCredentials;
}

export interface AppState {
  config: SiteConfig | null;
  profile: ProfileInfo | null;
  posts: BlogPostMeta[];
  resources: Record<'config' | 'profile' | 'posts', { loading: boolean; loaded: boolean; error: string | null }>;
}

export type SceneMode = 'home' | 'public' | 'admin' | 'auth';

export type SceneTransitionPhase = 'idle' | 'exiting' | 'swapping' | 'entering' | 'settling';

export interface SceneState {
  mode: SceneMode;
  fromMode: SceneMode | null;
  toMode: SceneMode | null;
  targetRoute: string | null;
  transitionPhase: SceneTransitionPhase;
  generation: number;
  documentVisible: boolean;
  reducedMotion: boolean;
}

export interface BlogQueryOptions {
  search?: string;
  tags?: string[];
}

export interface TimelineEvent {
  id: string;
  date: string;
  title: string;
  description: string;
  type: 'milestone' | 'feature' | 'update' | 'launch' | 'optimization' | 'fix' | 'refactor' | 'perf';
  icon: string;
  releaseId?: string | null;
  /** 真实 git 提交哈希（旧 legacy 数据可能为空） */
  gitSha?: string | null;
  /** 归档长文：问题、判断依据与实测结果。版本详情页按需展开 */
  detail?: string;
  /** 亮点短句（≤8 条），以 chip 形式常驻展示 */
  highlights?: string[];
}

export type TimelineReleaseKind = 'major' | 'minor' | 'patch' | 'milestone';
export type TimelineVisibility = 'public' | 'hidden';
export type TimelineSource = 'git' | 'legacy';

export interface TimelineGitFact {
  sha: string | null;
  subject: string;
  date: string | null;
  type: TimelineEvent['type'];
  source: TimelineSource;
}

export interface TimelineContent {
  title: string | null;
  summary: string | null;
  detail: string | null;
  highlights: string[];
}

export interface TimelinePresentation {
  releaseId: string | null;
  icon: string;
  featured: boolean;
  visibility: TimelineVisibility;
}

export interface TimelineEntry {
  id: string;
  git: TimelineGitFact;
  content: TimelineContent;
  presentation: TimelinePresentation;
}

export interface TimelineRelease {
  id: string;
  version: string;
  kind: TimelineReleaseKind;
  date: string | null;
  title: string | null;
  summary: string | null;
  commit: string | null;
  featured: boolean;
}

export interface TimelineMeta {
  title: string;
  intro: string;
  currentReleaseId: string | null;
  lastGitSyncAt: string | null;
}

export interface TimelineDocument {
  schemaVersion: 2;
  meta: TimelineMeta;
  releases: TimelineRelease[];
  entries: TimelineEntry[];
}

export interface TimelinePatchEntry {
  id: string;
  content?: Partial<TimelineContent>;
  presentation?: Partial<TimelinePresentation>;
}

export interface TimelinePatch {
  meta?: Partial<Pick<TimelineMeta, 'title' | 'intro' | 'currentReleaseId'>>;
  release?: Pick<TimelineRelease, 'id'> & Partial<Pick<TimelineRelease, 'title' | 'summary' | 'featured'>>;
  entries?: TimelinePatchEntry[];
}

export interface TimelinePatchPayload {
  baseSchemaVersion: 2;
  baseLastGitSyncAt: string | null;
  scope: 'meta' | `release:${string}` | `month:${string}`;
  patch: TimelinePatch;
}

// ========== 访客统计相关类型 ==========
export interface GeoLocation {
  country: string;
  region: string;
  city: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

export interface VisitorRecord {
  id: string;
  ip: string;
  timestamp: string;
  userAgent: string;
  path: string;
  referer: string;
  geo: GeoLocation;
}

export interface AnalyticsSummary {
  totalVisits: number;
  uniqueVisitors: number;
  last30Days: number;
  /** 全期累计访问量（访客记录只保留 30 天，总量靠服务端单调计数器维护） */
  cumulativeVisits?: number;
}

export interface PageVisit {
  path: string;
  visits: number;
}

export interface AnalyticsStats {
  lastUpdated: string;
  summary: AnalyticsSummary;
  byRegion: Record<string, number>;
  byCountry: Record<string, number>;
  topPages: PageVisit[];
}

export interface VisitorsResponse {
  records: VisitorRecord[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// ========== 网易云每日推荐公开元数据 ==========
export type MusicTrackUnavailableReason = 'not_visible' | 'not_playable' | null;

export interface DailyMusicTrack {
  trackId: string;
  name: string;
  artists: string[];
  album: string;
  coverUrl: string;
  durationMs: number;
  playable: boolean;
  /** 官方 fee 判定：非会员也可整曲收听（0=免费，8=非会员可听）。字段缺失时为 false。 */
  fullPlay: boolean;
  unavailableReason: MusicTrackUnavailableReason;
  externalUrl: string;
}

export interface DailyMusicResponse {
  date: string;
  playlistRevision: string;
  fetchedAt: string;
  stale: boolean;
  metadataCapability: 'ready';
  streamCapability: 'blocked';
  tracks: DailyMusicTrack[];
}

// ========== 第二声源：B 站官方外嵌 ==========
/** 单首曲目在 B 站的高置信匹配（由服务端公开检索解析并缓存）。 */
export interface MusicExternalSource {
  kind: 'bilibili';
  bvid: string;
  title: string;
  author: string;
  durationMs: number;
  /** exact-duration = 时长差 ≤8s；duration-window = ≤16s 的宽松档。 */
  matchedBy: 'exact-duration' | 'duration-window';
}

/** /api/music/sources 响应：trackId → 匹配结果，null 表示未匹配到可信版本。 */
export interface MusicSourcesResponse {
  date: string;
  playlistRevision: string;
  sources: Record<string, MusicExternalSource | null>;
}
