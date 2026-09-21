import { defineStore } from 'pinia';
import { ref, watch } from 'vue';

/**
 * 主题的两层来源，别混在一起：
 * - 明暗（`isDark` / `data-theme` / `.dark-theme`）：用户显式选过就听用户的，否则（auto）跟随
 *   系统外观 `prefers-color-scheme`，系统一改就跟着改。
 * - 氛围（`dayPeriod` / `isDeepNight` / `data-period`）：北京时间的时段，只影响装饰与文案，
 *   不参与明暗判定——半夜开着灯看手机，页面不该自己变黑。
 */

export type Theme = 'light' | 'dark' | 'auto';
export type DayPeriod = 'morning' | 'day' | 'evening' | 'night';
export type ThemeTransitionOrigin = { x: number; y: number };

// View Transition 会把整页截成一张快照。长页面（如博客长文）快照体积大，
// 切换主题时会明显掉帧，超过该倍率后改为瞬时切换。
const MAX_THEME_TRANSITION_PAGE_RATIO = 2.5;

export const useThemeStore = defineStore('theme', () => {
  const currentTheme = ref<Theme>('auto');
  const isDark = ref(false);
  const isDeepNight = ref(false);
  const dayPeriod = ref<DayPeriod>('day');
  const isThemeTransitioning = ref(false);
  const beijingTimeIso = ref<string>(''); // 存储北京时间ISO字符串

  // 设置北京时间（从外部传入）：只影响时段氛围，不参与明暗判定
  function setBeijingTime(isoString: string) {
    beijingTimeIso.value = isoString;
    if (currentTheme.value === 'auto') {
      applyTheme();
    }
  }

  /**
   * 系统外观（手机/桌面的深色开关）。
   * auto 模式的明暗就取它——手机上系统一改，这里跟着改，见 watchSystemTheme。
   */
  function systemPrefersDark(): boolean {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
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
      // auto：跟随系统外观。用户在手机上开/关深色，系统偏好一变就跟着变，
      // 不再按北京时间硬切（时段只留给氛围，见 dayPeriod / isDeepNight）。
      shouldBeDark = systemPrefersDark();
    }

    isDark.value = shouldBeDark;
    isDeepNight.value = shouldBeDark && isDeepNightTimeInBeijing();
    dayPeriod.value = getDayPeriod();
    
    document.documentElement.classList.toggle('dark-theme', shouldBeDark);
    document.documentElement.setAttribute('data-theme', shouldBeDark ? 'dark' : 'light');
    document.documentElement.style.colorScheme = shouldBeDark ? 'dark' : 'light';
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
  function toggleTheme(origin?: ThemeTransitionOrigin) {
    if (isThemeTransitioning.value) return;
    const nextTheme: Theme = isDark.value ? 'light' : 'dark';
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canAnimate = (
      'startViewTransition' in document
      && !reducedMotion
      && !document.hidden
      && !document.documentElement.hasAttribute('data-route-transition')
      && document.documentElement.scrollHeight <= window.innerHeight * MAX_THEME_TRANSITION_PAGE_RATIO
    );

    if (!canAnimate) {
      setTheme(nextTheme);
      return;
    }

    const html = document.documentElement;
    const x = origin?.x ?? window.innerWidth / 2;
    const y = origin?.y ?? window.innerHeight / 2;
    const radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    isThemeTransitioning.value = true;
    html.setAttribute('data-theme-transition', nextTheme === 'dark' ? 'to-dark' : 'to-light');
    html.style.setProperty('--theme-transition-x', `${x}px`);
    html.style.setProperty('--theme-transition-y', `${y}px`);

    let revealAnimation: Animation | undefined;
    const transition = document.startViewTransition(() => {
      setTheme(nextTheme);
    });

    void transition.ready.then(() => {
      revealAnimation = html.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${radius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 620,
          easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
          fill: 'both',
          pseudoElement: '::view-transition-new(root)',
        },
      );
    }).catch(() => {
      // 浏览器可在页面状态变化时跳过转场，主题本身仍已应用。
    });

    const cleanup = () => {
      revealAnimation?.cancel();
      revealAnimation = undefined;
      isThemeTransitioning.value = false;
      html.removeAttribute('data-theme-transition');
      html.style.removeProperty('--theme-transition-x');
      html.style.removeProperty('--theme-transition-y');
    };
    void transition.finished.then(cleanup, cleanup);
  }

  // 跟随系统外观：手机/桌面切换深浅色时立刻应用（只在 auto 下接管；
  // 显式选过浅/深的用户不受影响，那是他们自己的选择）
  function watchSystemTheme() {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    mediaQuery.addEventListener('change', () => {
      if (currentTheme.value === 'auto') {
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
    isThemeTransitioning,
    beijingTimeIso,
    setBeijingTime,
    loadTheme,
    setTheme,
    toggleTheme,
    watchSystemTheme,
  };
});
