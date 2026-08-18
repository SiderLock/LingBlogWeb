import { defineStore } from 'pinia';
import { api } from '../services/api';
import { mergePageCopy } from '../utils/pageCopy';
import type { AppState, BlogPostMeta, FriendLink, ProfileInfo, SiteConfig } from '../types/models';
//设置基础访问内容，基本按钮 及 错误返回 方便调试

export const useAppStore = defineStore('app', {
  state: (): AppState => ({
    config: null,
    profile: null,
    posts: [],
    loading: false,
    bootstrapped: false,
    error: undefined,
  }),
  //获取相关内容
  getters: {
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
      if (this.loading || (this.bootstrapped && !force)) {
        return;
      }
      this.loading = true;
      try {
        const [config, profile, posts] = await Promise.all([
          api.fetchConfig(),
          api.fetchProfile(),
          api.fetchPosts(),
        ]);
        this.config = config;
        this.profile = profile;
        this.posts = posts;
        this.bootstrapped = true;
        this.error = undefined;
      } catch (error) {
        console.error('[store] bootstrap failed', error);
        this.error = '无法加载站点数据';
      } finally {
        this.loading = false;
      }
    }, //一些按钮的相应内容
    async refreshConfig() {
      this.config = await api.fetchConfig();
    },
    async saveConfig(payload: SiteConfig) {
      this.config = await api.updateConfig(payload);
    },
    async refreshProfile() {
      this.profile = await api.fetchProfile();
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
      this.posts = await api.fetchPosts();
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
