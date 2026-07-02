import { defineStore } from 'pinia';
import { ref, watch } from 'vue';

export type Theme = 'light' | 'dark' | 'auto';
export type DayPeriod = 'morning' | 'day' | 'evening' | 'night';

export const useThemeStore = defineStore('theme', () => {
  const currentTheme = ref<Theme>('auto');
  const isDark = ref(false);
  const isDeepNight = ref(false);
  const dayPeriod = ref<DayPeriod>('day');
  const beijingTimeIso = ref<string>(''); // 存储北京时间ISO字符串

  // 设置北京时间（从外部传入）
  function setBeijingTime(isoString: string) {
    beijingTimeIso.value = isoString;
    if (currentTheme.value === 'auto') {
      applyTheme();
    }
  }

  // 根据北京时间判断是否为夜间（18:00-6:00为深色）
  function isNightTimeInBeijing(): boolean {
    if (!beijingTimeIso.value) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    
    const bjTime = new Date(beijingTimeIso.value);
    const hour = bjTime.getHours();
    
    // 18:00(含)到次日6:00(不含)为夜间
    return hour >= 18 || hour < 6;
  }

  // 判断是否为深夜时段（19:00-06:00，用于星光效果）
  function isDeepNightTimeInBeijing(): boolean {
    if (!beijingTimeIso.value) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    
    const bjTime = new Date(beijingTimeIso.value);
    const hour = bjTime.getHours();
    
    // 19:00(含)到次日6:00(不含)为深夜
    return hour >= 19 || hour < 6;
  }

  // 获取当前时段（用于环境光和文案）
  function getDayPeriod(): DayPeriod {
    if (!beijingTimeIso.value) {
      const hour = new Date().getHours();
      if (hour >= 6 && hour < 10) return 'morning';
      if (hour >= 10 && hour < 17) return 'day';
      if (hour >= 17 && hour < 19) return 'evening';
      return 'night';
    }
    
    const bjTime = new Date(beijingTimeIso.value);
    const hour = bjTime.getHours();
    
    if (hour >= 6 && hour < 10) return 'morning';
    if (hour >= 10 && hour < 17) return 'day';
    if (hour >= 17 && hour < 19) return 'evening';
    return 'night';
  }

  // 从 localStorage 加载主题
  function loadTheme() {
    const saved = localStorage.getItem('theme') as Theme;
    if (saved && ['light', 'dark', 'auto'].includes(saved)) {
      currentTheme.value = saved;
    } else {
      currentTheme.value = 'auto';
    }
    applyTheme();
  }

  // 应用主题
  function applyTheme() {
    let shouldBeDark = false;

    if (currentTheme.value === 'dark') {
      shouldBeDark = true;
    } else if (currentTheme.value === 'light') {
      shouldBeDark = false;
    } else {
      // auto: 根据北京时间判断
      shouldBeDark = isNightTimeInBeijing();
    }

    isDark.value = shouldBeDark;
    isDeepNight.value = shouldBeDark && isDeepNightTimeInBeijing();
    dayPeriod.value = getDayPeriod();
    
    document.documentElement.classList.toggle('dark-theme', shouldBeDark);
    document.documentElement.setAttribute('data-theme', shouldBeDark ? 'dark' : 'light');
    document.documentElement.toggleAttribute('data-deep-night', isDeepNight.value);
    document.documentElement.setAttribute('data-period', dayPeriod.value);
  }

  // 设置主题
  function setTheme(theme: Theme) {
    currentTheme.value = theme;
    localStorage.setItem('theme', theme);
    applyTheme();
  }

  // 切换主题
  function toggleTheme() {
    // 简化切换逻辑：只在亮/暗之间切换，手动切换后不再自动
    if (isDark.value) {
      setTheme('light');
    } else {
      setTheme('dark');
    }
  }

  // 监听系统主题变化（作为fallback）
  function watchSystemTheme() {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    mediaQuery.addEventListener('change', () => {
      if (currentTheme.value === 'auto' && !beijingTimeIso.value) {
        applyTheme();
      }
    });
  }

  // 监听主题变化
  watch(currentTheme, () => {
    applyTheme();
  });

  return {
    currentTheme,
    isDark,
    isDeepNight,
    dayPeriod,
    beijingTimeIso,
    setBeijingTime,
    loadTheme,
    setTheme,
    toggleTheme,
    watchSystemTheme,
  };
});
