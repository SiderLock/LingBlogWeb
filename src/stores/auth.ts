import { defineStore } from 'pinia';
import { api } from '../services/api';
import { getAdminToken } from '../services/adminToken';
//管理后台验证服务
interface AuthState {
  token: string | null;
  loading: boolean;
  error?: string;
}
//存储管理账户及验证
export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    token: getAdminToken(),
    loading: false,
    error: undefined,
  }),
  getters: {
    isAuthenticated: (state) => Boolean(state.token),
  },
  actions: {
    async login(username: string, password: string) {
      this.loading = true;
      try {
        this.token = await api.login(username, password);
        this.error = undefined;
      } catch (error) {
        console.error('[auth] login failed', error);
        this.error = '登录失败，请检查账号密码';   //抛出错误提醒
        throw error;
      } finally {
        this.loading = false;
      }
    },
    async logout() {
      try {
        await api.logout();   //登出
      } finally {
        this.token = null;
        this.error = undefined;
      }
    },
  },
});
