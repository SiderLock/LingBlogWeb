import { defineStore } from 'pinia';
import type { TopbarPageDetail } from '../utils/topbarMessage';

export const useTopbarStore = defineStore('topbar', {
  state: () => ({
    homeTrackIndex: 0,
    homeReady: false,
    detail: null as TopbarPageDetail | null,
    autoplay: false,
  }),
  actions: {
    setHomeTrack(index: number, ready: boolean) {
      this.homeTrackIndex = index;
      this.homeReady = ready;
    },
    setDetail(detail: TopbarPageDetail) {
      this.detail = detail;
    },
    clearDetail(path: string) {
      if (this.detail?.path === path) this.detail = null;
    },
  },
});
