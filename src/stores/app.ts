import { defineStore } from 'pinia';
import { api } from '../services/api';
import { mergePageCopy } from '../utils/pageCopy';
import type { AppState, BlogPostMeta, FriendLink, ProfileInfo, SiteConfig } from '../types/models';
type Resource = keyof AppState['resources'];
const pendingLoads = new WeakMap<object, Map<Resource, Promise<void>>>();
const resourceLabels = { config: '站点配置', profile: '个人资料', posts: '文章列表' };

export const useAppStore = defineStore('app', {
  state: (): AppState => ({
    config: null,
    profile: null,
    posts: [],
    resources: {
      config: { loading: false, loaded: false, error: null },
      profile: { loading: false, loaded: false, error: null },
      posts: { loading: false, loaded: false, error: null },
    },
  }),
  //获取相关内容
  getters: {
    loading: (state) => Object.values(state.resources).some(resource => resource.loading),
    bootstrapped: (state) => Object.values(state.resources).every(resource => resource.loaded),
    error: (state) => Object.values(state.resources).map(resource => resource.error).filter(Boolean).join('；') || undefined,
    heroBackgrounds(state): string[] {
      return state.config?.backgroundImages ?? [];
    },
    recentPosts(state): BlogPostMeta[] {
      return [...state.posts].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 6);
    },
    publishedPosts(state): BlogPostMeta[] {
      return state.posts.filter((post) => post.published);
    },
    resolvedPageCopy(state) {
      return mergePageCopy(state.config?.pageCopy);
    },
  },
  actions: {
    async bootstrap(force = false) {
      await Promise.allSettled((['config', 'profile', 'posts'] as const).map(key => this.loadResource(key, force)));
    }, //一些按钮的相应内容
    async loadResource(key: Resource, force = false): Promise<void> {
      let requests = pendingLoads.get(this);
      if (!requests) pendingLoads.set(this, requests = new Map());
      const pending = requests.get(key);
      if (pending) return pending;
      const state = this.resources[key];
      if (state.loaded && !force) return;
      state.loading = true;
      state.error = null;
      const request = (async () => {
        try {
          if (key === 'config') this.config = await api.fetchConfig();
          else if (key === 'profile') this.profile = await api.fetchProfile();
          else this.posts = await api.fetchPosts();
          state.loaded = true;
        } catch (error) {
          state.error = `${resourceLabels[key]}加载失败，请重试。`;
          throw error;
        } finally {
          state.loading = false;
        }
      })();
      requests.set(key, request);
      try { await request; } finally { requests.delete(key); }
    },
    async retryResource(key: Resource) {
      await Promise.allSettled([this.loadResource(key, true)]);
    },
    async refreshConfig() {
      await this.loadResource('config', true);
    },
    async saveConfig(payload: SiteConfig) {
      this.config = await api.updateConfig(payload);
    },
    async refreshProfile() {
      await this.loadResource('profile', true);
    },
    async saveProfile(payload: ProfileInfo) {
      this.profile = await api.updateProfile(payload);
      return this.profile;
    },
    async saveProfileContacts(payload: ProfileInfo) {
      this.profile = await api.updateProfileContacts(payload);
      return this.profile;
    },
    async refreshPosts() {
      await this.loadResource('posts', true);
    },
    async savePost(payload: BlogPostMeta) {
      const existingIndex = this.posts.findIndex((post) => post.slug === payload.slug);
      if (existingIndex > -1) {
        this.posts.splice(existingIndex, 1, payload);
      } else {
        this.posts.unshift(payload);
      }
    },
    //友链删除
    removeFriendLink(id: string) {
      if (!this.profile) {
        return;
      }
      this.profile.friendLinks = this.profile.friendLinks.filter((link: FriendLink) => link.id !== id);
    },
  },
});
