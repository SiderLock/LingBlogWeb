import axios from 'axios';
import type {
  BlogPostMeta,
  BlogPostPayload,
  ProfileInfo,
  SiteConfig,
  AnalyticsStats,
  TimelineDocument,
  TimelinePatchPayload,
  VisitorsResponse,
  ProfileUpdatePayload,
  DailyMusicResponse,
  MusicSourcesResponse,
} from '../types/models';
import { clearAdminToken, getAdminToken, setAdminToken } from './adminToken.ts';
import { canonicalizeFriendLinksForPersistence, mergeContactLinksForPersistence } from '../utils/contactLinks.ts';

// 可选链：node --test 直接导入本模块时没有 Vite 注入的 import.meta.env。
const apiBaseUrl = import.meta.env?.VITE_API_BASE_URL ?? '/api';

const client = axios.create({
  baseURL: apiBaseUrl,
  timeout: 10000,
});

// 这些公开 GET 接口不需要管理员令牌；避免把过期/无效令牌带到公共请求上，
// 防止被反代或网关误判为 401。
const PUBLIC_GET_PATHS = [
  '/status',
  '/config',
  '/profile',
  '/timeline',
  '/steam-status',
  '/music/daily',
  '/music/sources',
  '/media/github-heatmap',
];

client.interceptors.request.use((config) => {
  const token = getAdminToken();
  if (!token) return config;

  const method = config.method?.toLowerCase() ?? 'get';
  const path = config.url ?? '';
  const isPublicGet = method === 'get' && PUBLIC_GET_PATHS.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
  if (!isPublicGet) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

client.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && getAdminToken()) {
      clearAdminToken();
      if (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin-guanli') && window.location.pathname !== '/admin-guanli/login') {
        // pagehide 也会保存草稿；在导航前同步刷新，覆盖请求期间仍未到防抖时刻的输入。
        window.dispatchEvent(new Event('admin-session-expired'));
        const redirect = window.location.pathname + window.location.search + window.location.hash;
        window.location.replace(`/admin-guanli/login?${new URLSearchParams({ redirect })}`);
      }
    }
    return Promise.reject(error);
  },
);

export const api = {
  async ping(): Promise<boolean> {
    try {
      await client.get('/status');
      return true;
    } catch (error) {
      console.warn('[api] status check failed', error);
      return false;
    }
  },
  async fetchConfig(): Promise<SiteConfig> {
    const { data } = await client.get<SiteConfig>('/config');
    return data;
  },
  async updateConfig(payload: SiteConfig): Promise<SiteConfig> {
    const { data } = await client.put<SiteConfig>('/config', payload);
    return data;
  },
  async fetchProfile(): Promise<ProfileInfo> {
    const { data } = await client.get<ProfileInfo>('/profile');
    return data;
  },
  async updateProfile(payload: ProfileInfo, options?: { mergeLegacySocials?: boolean }): Promise<ProfileInfo> {
    const requestPayload: ProfileUpdatePayload = options?.mergeLegacySocials
      ? { ...payload, mergeLegacySocials: true }
      : payload;
    const { data } = await client.put<ProfileInfo>('/profile', requestPayload);
    return data;
  },
  async updateProfileContacts(payload: ProfileInfo): Promise<ProfileInfo> {
    const canonicalPayload: ProfileInfo = {
      ...payload,
      contacts: mergeContactLinksForPersistence(payload),
      // 友链与联系人同级把关：裸域名补全 https://，识别不了的地址在这里
      // 直接抛错点名，而不是落盘后被主页的 v-if 静默丢弃
      friendLinks: canonicalizeFriendLinksForPersistence(payload),
    };
    delete canonicalPayload.socials;
    return this.updateProfile(canonicalPayload, { mergeLegacySocials: true });
  },
  async fetchPosts(): Promise<BlogPostMeta[]> {
    const { data } = await client.get<BlogPostMeta[]>('/posts');
    return data;
  },
  async fetchPost(slug: string): Promise<BlogPostPayload> {
    const { data } = await client.get<BlogPostPayload>(`/posts/${slug}`);
    return data;
  },
  async fetchTimeline(): Promise<TimelineDocument> {
    const { data } = await client.get<TimelineDocument>('/timeline');
    return data;
  },
  async fetchDailyMusic(): Promise<DailyMusicResponse> {
    const { data } = await client.get<DailyMusicResponse>('/music/daily');
    return data;
  },
  async fetchMusicSources(): Promise<MusicSourcesResponse> {
    // 冷启动时服务端要逐曲检索 B 站（有磁盘缓存后毫秒级），
    // 全局 10s 超时对首次解析太紧，这里单独放宽。
    const { data } = await client.get<MusicSourcesResponse>('/music/sources', { timeout: 30_000 });
    return data;
  },
  async updateTimeline(payload: TimelinePatchPayload): Promise<TimelineDocument> {
    const { data } = await client.put<TimelineDocument>('/timeline', payload);
    return data;
  },
  async createPost(payload: BlogPostPayload): Promise<BlogPostMeta> {
    const { data } = await client.post<BlogPostMeta>('/posts', payload);
    return data;
  },
  async updatePost(slug: string, payload: Partial<BlogPostPayload>): Promise<BlogPostMeta> {
    const { data } = await client.put<BlogPostMeta>(`/posts/${slug}`, payload);
    return data;
  },
  async deletePost(slug: string): Promise<void> {
    await client.delete(`/posts/${slug}`);
  },
  async login(username: string, password: string): Promise<string> {
    const { data } = await client.post<{ token: string }>('/auth/login', { username, password });
    setAdminToken(data.token);
    return data.token;
  },
  async logout(): Promise<void> {
    try {
      await client.post('/auth/logout');
    } finally {
      clearAdminToken();
    }
  },
  
  // ========== 访客统计 API ==========
  async fetchAnalyticsStats(signal?: AbortSignal): Promise<AnalyticsStats> {
    const { data } = await client.get<AnalyticsStats>('/analytics/stats', { signal });
    return data;
  },
  
  async fetchVisitors(params?: {
    page?: number;
    limit?: number;
    startDate?: string;
    endDate?: string;
    q?: string;
  }, signal?: AbortSignal): Promise<VisitorsResponse> {
    const { data } = await client.get<VisitorsResponse>('/analytics/visitors', { params, signal });
    return data;
  },
  
  // ========== 图片上传 API ==========
  async uploadImage(file: File): Promise<{ url: string; filename: string; size: number; mimetype: string }> {
    const formData = new FormData();
    formData.append('image', file);
    
    const { data } = await client.post<{ url: string; filename: string; size: number; mimetype: string }>(
      '/upload',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    
    return data;
  },
};

export default client;
