import { defineStore } from 'pinia';
import { ref, watch } from 'vue';

export type Theme = 'light' | 'dark' | 'auto';

export const useThemeStore = defineStore('theme', () => {
  const currentTheme = ref<Theme>('auto');
  const isDark = ref(false);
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
      // 如果没有北京时间，回退到系统设置
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    
    const bjTime = new Date(beijingTimeIso.value);
    const hour = bjTime.getHours();
    
    // 18:00(含)到次日6:00(不含)为夜间
    return hour >= 18 || hour < 6;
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
    document.documentElement.classList.toggle('dark-theme', shouldBeDark);
    document.documentElement.setAttribute('data-theme', shouldBeDark ? 'dark' : 'light');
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
    beijingTimeIso,
    setBeijingTime,
    loadTheme,
    setTheme,
    toggleTheme,
    watchSystemTheme,
  };
});
