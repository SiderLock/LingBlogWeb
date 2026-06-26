export interface BackgroundConfig {
  backgroundImages: string[];
  heroTitle: string;
  heroSubtitle: string;
  heroButtonLabel: string;
  splashTagline: string;
  splashEnabled: boolean;
  homeSignature?: string; // 兼容旧版
  homeSignatures?: string[]; // 新版：多条签名
}

export interface SiteConfig extends BackgroundConfig {
  siteTitle: string;
  weatherCity?: string;
}

export interface ContactLink {
  label: string;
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
  socials?: ContactLink[];
}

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
  loading: boolean;
  bootstrapped: boolean;
  error?: string;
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
  type: 'milestone' | 'feature' | 'update' | 'launch' | 'optimization' | 'fix';
  icon: string;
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
