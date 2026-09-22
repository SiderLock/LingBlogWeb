<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { TRACKS } from '../../data/tracks';

interface Props {
  currentTrack: number;
  isScrolling: boolean;
  scrollDirection: 'up' | 'down' | 'idle';
  isTransitioning: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  isTransitioning: false,
});
const emit = defineEmits<{
  (e: 'navigate', trackIndex: number): void;
  (e: 'prefetch', trackIndex: number): void;
}>();

// 音乐试听联动（颜文字律动）：音乐实现按架构守卫收敛在白名单文件里，
// 快捷舱不 import 音乐仓库，而是监听共享会话写入的 html[data-music-live]
// 属性三态翻转（无属性=空闲 / "on"=出声中 / "paused"=暂听）——与下方 CSS
// 联动同一条通道，语义零漂移。暂听时律动一并休息，与顶部均衡器冻结同步。
const kaomojiMusicLive = ref(false);
let musicLiveObserver: MutationObserver | null = null;

function syncKaomojiMusicLive() {
  kaomojiMusicLive.value = document.documentElement.dataset.musicLive === 'on';
}

const navPodRoot = ref<HTMLElement | null>(null);
const isHovering = ref(false);
// 移动端点击展开（桌面端用 hover，移动端无 hover 需点击切换）
const isMobileExpanded = ref(false);
// 菜单只响应用户意图。切轨时强制展开会与整页轨道动画争抢布局和合成资源。
const isExpanded = computed(() => isHovering.value || isMobileExpanded.value);
const arrivalMessage = ref('');
const arrivalVisible = ref(false);
let capsuleResetTimer: number | undefined;
let navigationTimer: number | undefined;
let arrivalTimer: number | undefined;

// 颜文字状态机
const kaomojiState = ref<'sleeping' | 'awake' | 'thrilled' | 'rocket' | 'falling' | 'wobble' | 'groove'>('sleeping');

// 默认折叠态颜文字（待机/睡觉）
const sleepingKaomojis = [
  '( -_ -)', '(￣o￣) . z Z', '( - ω -)', '(∪｡∪)｡｡｡', '(｡-ω) zzZ',
  '( - . -)', '(～﹃～)~zZ', '(∪￣-￣)∪～～', '( -_-)旦~', '(＝ω＝;)',
  '( ˘ω˘ )💤', '( -ω-) zzZ', '(∪｡∪)～♪', '( -_-)>💤', '( -ω-)↝'
];

// 悬浮态颜文字（苏醒/注视）
const awakeKaomojis = [
  '( ⊙_⊙ )', '( ✧ω✧ )', '( ◕‿◕ )', '( °▽° )', '( ◕ᴗ◕ )',
  '( ✧‿✧ )', '( ◕‿◕✿ )', '( °◡° )', '( ◕‿◕ )♡', '( ✧◡✧ )',
  '( ◕‿◕☆ )', '( °∀° )', '( ◕‿◕✿ )', '( ◕‿◕✿ )', '( ✧ω✧ )'
];

// 下坠态颜文字（向下穿梭）
const fallingKaomojis = [
  '( >д<)', '( > _ < )', '( ≧Д≦ )', '( ;;ω;; )', '( >ω< )',
  '( > _ ; )', '( ≧ω≦ )', '( >_< )', '( ≧Д≦ )ノ', '( > _ < )ﾉ',
  '( >ω< )ﾉ', '( ≧Д≦ )ﾉ', '( > _ < )ﾉ', '( ≧Д≦ )ﾉ', '( >д< )ﾉ'
];

// 火箭态颜文字（向上穿梭）
const rocketKaomojis = [
  '( ＾ω＾ )ノ', '( ★ω★ )', '( ≧∇≦ )ﾉ', '( ＾ω＾ )ﾉ', '( ★ω★ )ﾉ',
  '( ≧∇≦ )ﾉ', '( ＾ω＾ )ﾉ', '( ★ω★ )ﾉ', '( ≧∇≦ )ﾉ', '( ＾ω＾ )ﾉ',
  '( ★ω★ )ﾉ', '( ≧∇≦ )ﾉ', '( ＾ω＾ )ﾉ', '( ★ω★ )ﾉ', '( ≧∇≦ )ﾉ'
];

// 点击反应颜文字
const clickKaomojis = [
  '( ◉ω◉ )', '( ✧Д✧ )', '( ⊙□⊙ )', '( °□° )', '( ◉ω◉ )',
  '( ✧Д✧ )', '( ⊙□⊙ )', '( °□° )', '( ◉ω◉ )', '( ✧Д✧ )',
  '( ⊙□⊙ )', '( °□° )', '( ◉ω◉ )', '( ✧Д✧ )', '( ⊙□⊙ )'
];

// 律动态颜文字（音乐试听进行中：跟着节拍摇摆）
const grooveKaomojis = [
  '( ♪ω♪ )', '( ◕‿◕ )♪', '♫( ＾ω＾ )', '(￣▽￣)～♪', '( ´∀｀)ρ♪',
  '♪(´ω｀●)', '(๑˃ᴗ˂)ﻭ♪', '(・∀・)ﾉ♪', '☆(ゝω・)○♪', '(☝ ՞ਊ ՞)☝♪'
];

// 计算属性
const sleepingKaomoji = computed(() => sleepingKaomojis[props.currentTrack % sleepingKaomojis.length]);
const trackKaomoji = computed(() => TRACKS[props.currentTrack]?.kaomoji ?? '(｡･ω･｡)');
const awakeKaomoji = computed(() => awakeKaomojis[Math.floor(Math.random() * awakeKaomojis.length)]);

// 当前显示的颜文字
const displayKaomoji = ref(sleepingKaomojis[0]);

// 驻留态统一入口：有音乐就跟着律动，没音乐就回去睡觉。
// 所有"回到休息"的路径（离开悬浮、点击冷却结束、切轨恢复）都走这里，
// 保证颜文字的驻留面貌永远与试听会话状态一致。
function applyRestingLook() {
  if (kaomojiMusicLive.value) {
    kaomojiState.value = 'groove';
    displayKaomoji.value = grooveKaomojis[Math.floor(Math.random() * grooveKaomojis.length)];
    return;
  }
  kaomojiState.value = 'sleeping';
  displayKaomoji.value = sleepingKaomoji.value;
}

// 音乐起/停只翻转驻留态：瞬时态（火箭/坠落/晃动等）有自己的恢复链，不在这里抢状态；
// 恢复链落点统一走 applyRestingLook，瞬时结束后自然归入律动或睡觉。
// immediate 保证组件挂载即与当下会话状态对齐（试听会话跨路由存活）。
watch(kaomojiMusicLive, () => {
  if (kaomojiState.value !== 'sleeping' && kaomojiState.value !== 'groove') return;
  applyRestingLook();
}, { immediate: true });

// 切歌联动：仓库层广播 dsh-music-cue（不 import 音乐模块，守卫边界安全）。
// 驻留中的颜文字听到切歌就晃一下，随后回到当前驻留面貌（有音乐继续律动）。
let cueResetTimer: number | undefined;
function handleMusicCue() {
  if (kaomojiState.value !== 'sleeping' && kaomojiState.value !== 'groove') return;
  kaomojiState.value = 'wobble';
  displayKaomoji.value = clickKaomojis[Math.floor(Math.random() * clickKaomojis.length)];
  if (cueResetTimer) clearTimeout(cueResetTimer);
  cueResetTimer = window.setTimeout(() => {
    cueResetTimer = undefined;
    if (kaomojiState.value === 'wobble') applyRestingLook();
  }, 700);
}

onMounted(() => {
  syncKaomojiMusicLive();
  musicLiveObserver = new MutationObserver(syncKaomojiMusicLive);
  musicLiveObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-music-live'],
  });
  window.addEventListener('dsh-music-cue', handleMusicCue);
});

// 悬浮展开
function onMouseEnter() {
  // 触屏浏览器会合成 mouseenter，若直接响应会让点击收起失效。
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  isHovering.value = true;
  kaomojiState.value = 'awake';
  displayKaomoji.value = awakeKaomoji.value;
}

function onMouseLeave() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  isHovering.value = false;
  // 切轨期间不重置颜文字，等过渡完成后再恢复
  if (!props.isScrolling && !props.isTransitioning && !isMobileExpanded.value) {
    applyRestingLook();
  }
}

// 点击胶囊反应
function onCapsuleClick() {
  // 移动端：点击切换菜单展开/收起
  if (window.matchMedia('(max-width: 768px)').matches) {
    isMobileExpanded.value = !isMobileExpanded.value;
  }

  kaomojiState.value = 'wobble';
  displayKaomoji.value = clickKaomojis[Math.floor(Math.random() * clickKaomojis.length)];
  if (capsuleResetTimer) clearTimeout(capsuleResetTimer);
  capsuleResetTimer = window.setTimeout(() => {
    if (!isHovering.value && !props.isScrolling && !isMobileExpanded.value) {
      applyRestingLook();
    }
  }, 600);
}

// 点击跳转
function navigateToTrack(index: number) {
  // 桌面端切轨时保持当前菜单布局稳定；移动端点击后收起。
  if (window.matchMedia('(max-width: 768px)').matches) {
    isMobileExpanded.value = false;
  }
  emit('navigate', index);

  // 颜文字推背感
  if (index > props.currentTrack) {
    kaomojiState.value = 'falling';
    displayKaomoji.value = fallingKaomojis[Math.floor(Math.random() * fallingKaomojis.length)];
  } else if (index < props.currentTrack) {
    kaomojiState.value = 'rocket';
    displayKaomoji.value = rocketKaomojis[Math.floor(Math.random() * rocketKaomojis.length)];
  } else {
    kaomojiState.value = 'thrilled';
    displayKaomoji.value = trackKaomoji.value;
  }

  // 到达终点后恢复驻留面貌（有音乐则归入律动），并弹出到达气泡
  if (navigationTimer) clearTimeout(navigationTimer);
  navigationTimer = window.setTimeout(() => {
    applyRestingLook();
    showArrivalMessage(index);
  }, 600);

}

// 到达气泡
function showArrivalMessage(trackIndex: number) {
  const title = TRACKS[trackIndex]?.title ?? '未知';
  arrivalMessage.value = `已抵达 ${title}`;
  arrivalVisible.value = true;
  if (arrivalTimer) clearTimeout(arrivalTimer);
  arrivalTimer = window.setTimeout(() => { arrivalVisible.value = false; }, 2000);
}

// 监听滚动方向变化（50ms 防抖，避免快速往返时颜文字闪烁）
let scrollDirTimer: number | undefined;
watch(() => props.scrollDirection, (dir) => {
  if (scrollDirTimer) clearTimeout(scrollDirTimer);
  scrollDirTimer = window.setTimeout(() => {
    if (props.isScrolling) {
      if (dir === 'down') {
        kaomojiState.value = 'falling';
        displayKaomoji.value = fallingKaomojis[Math.floor(Math.random() * fallingKaomojis.length)];
      } else {
        kaomojiState.value = 'rocket';
        displayKaomoji.value = rocketKaomojis[Math.floor(Math.random() * rocketKaomojis.length)];
      }
    }
  }, 50);
});

let scrollRecoveryTimer: number | undefined;
watch(() => props.isScrolling, (scrolling) => {
  if (!scrolling && !isHovering.value && !props.isTransitioning && !isMobileExpanded.value) {
    // 100ms 防抖：连续猛烈切轨时避免颜文字瞬间闪烁
    if (scrollRecoveryTimer) clearTimeout(scrollRecoveryTimer);
    scrollRecoveryTimer = window.setTimeout(() => {
      if (!isHovering.value && !props.isTransitioning && !isMobileExpanded.value) {
        applyRestingLook();
      }
    }, 100);
  }
});

// 移动端菜单展开后：点按舱体外任意位置自动收起（捕获阶段监听，
// 即使点按目标是会 preventDefault 的元素也能先收到）。
// 不再要求用户精确点回小胶囊才能收起，这是触屏菜单的基本闭环。
function handleDocumentPointerDown(event: PointerEvent) {
  if (!isMobileExpanded.value) return;
  const root = navPodRoot.value;
  if (root && event.target instanceof Node && root.contains(event.target)) return;
  isMobileExpanded.value = false;
}

watch(isMobileExpanded, (expanded) => {
  if (expanded) {
    document.addEventListener('pointerdown', handleDocumentPointerDown, true);
  } else {
    document.removeEventListener('pointerdown', handleDocumentPointerDown, true);
  }
});

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown, true);
  musicLiveObserver?.disconnect();
  musicLiveObserver = null;
  window.removeEventListener('dsh-music-cue', handleMusicCue);
  if (cueResetTimer) clearTimeout(cueResetTimer);
  if (capsuleResetTimer) clearTimeout(capsuleResetTimer);
  if (navigationTimer) clearTimeout(navigationTimer);
  if (arrivalTimer) clearTimeout(arrivalTimer);
  if (scrollDirTimer) clearTimeout(scrollDirTimer);
  if (scrollRecoveryTimer) clearTimeout(scrollRecoveryTimer);
});
</script>

<template>
  <div
    ref="navPodRoot"
    class="nav-pod"
    :class="{ 'nav-pod--expanded': isExpanded }"
    aria-label="快捷导航菜单"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <!-- 到达气泡 -->
    <Transition name="bubble">
      <div v-if="arrivalVisible" class="nav-pod__bubble">
        {{ arrivalMessage }}_
      </div>
    </Transition>

    <!-- 切轨动效覆盖层 -->
    <Transition name="fade-scale">
      <div v-if="props.isTransitioning" class="nav-pod__kinetic-overlay">
        <div class="nav-pod__kinetic-spinner"></div>
        <span class="nav-pod__kinetic-text">SWITCHING...</span>
      </div>
    </Transition>

    <!-- 展开态：菜单向上生长，折叠胶囊始终锚定在右下角 -->
    <Transition name="menu-expand" :duration="{ enter: 420, leave: 300 }">
      <div v-if="isExpanded" class="nav-pod__menu-shell">
        <nav id="home-track-menu" class="nav-pod__menu" aria-label="主页轨道">
          <button
            v-for="(track, index) in TRACKS"
            :key="track.id"
            class="nav-pod__item"
            :class="{ 'nav-pod__item--active': currentTrack === index }"
            :aria-current="currentTrack === index ? 'page' : undefined"
            :aria-label="`跳转到第${index + 1}轨：${track.title}，${track.summary}`"
            @click="navigateToTrack(index)"
            @mouseenter="emit('prefetch', index)"
            @focus="emit('prefetch', index)"
          >
            <span class="nav-pod__item-num">{{ String(index + 1).padStart(2, '0') }}</span>
            <span class="nav-pod__item-body">
              <span class="nav-pod__item-headline">
                <span class="nav-pod__item-dot" :style="{ background: track.accentColor }"></span>
                <span class="nav-pod__item-title">{{ track.title }}</span>
              </span>
              <span class="nav-pod__item-summary">
                <span>{{ track.summary }}</span>
              </span>
            </span>
          </button>
        </nav>
      </div>
    </Transition>

    <!-- 折叠态：轨道序号 + 颜文字 -->
    <button
      type="button"
      class="nav-pod__collapsed"
      :class="{ 'nav-pod__collapsed--faded': props.isTransitioning }"
      :aria-expanded="isExpanded"
      aria-controls="home-track-menu"
      :aria-label="isExpanded ? '收起主页轨道菜单' : '展开主页轨道菜单'"
      @click="onCapsuleClick"
    >
      <span class="nav-pod__kaomoji" :class="`nav-pod__kaomoji--${kaomojiState}`">
        {{ displayKaomoji }}
      </span>
    </button>
  </div>
</template>

<style scoped>
.nav-pod {
  --pod-surface: rgba(255, 252, 248, 0.84);
  --pod-surface-strong: rgba(255, 253, 250, 0.94);
  --pod-border: rgba(117, 83, 58, 0.18);
  --pod-border-active: rgba(184, 102, 28, 0.34);
  --pod-highlight: rgba(255, 255, 255, 0.72);
  --pod-text: rgba(61, 47, 40, 0.88);
  --pod-text-muted: rgba(107, 84, 71, 0.7);
  --pod-accent: #a95c18;
  --pod-accent-muted: rgba(169, 92, 24, 0.7);
  --pod-accent-soft: rgba(201, 113, 32, 0.11);
  --pod-accent-strong: rgba(201, 113, 32, 0.17);
  --pod-danger: #c85c55;
  --pod-cool: #327fa6;
  --pod-shadow: 0 12px 34px rgba(78, 51, 31, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.74);
  --pod-shadow-expanded: 0 18px 48px rgba(78, 51, 31, 0.17), inset 0 1px 0 rgba(255, 255, 255, 0.72);

  position: fixed;
  right: 32px;
  bottom: 32px;
  z-index: 200;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  transition: gap 0.36s var(--ease-out-expo);
}

:global([data-theme="dark"] .nav-pod) {
  --pod-surface: rgba(22, 20, 19, 0.84);
  --pod-surface-strong: rgba(24, 22, 21, 0.95);
  --pod-border: rgba(255, 230, 205, 0.15);
  --pod-border-active: rgba(255, 196, 111, 0.3);
  --pod-highlight: rgba(255, 255, 255, 0.07);
  --pod-text: rgba(255, 249, 242, 0.84);
  --pod-text-muted: rgba(238, 218, 201, 0.62);
  --pod-accent: #f1b65f;
  --pod-accent-muted: rgba(255, 215, 150, 0.72);
  --pod-accent-soft: rgba(255, 180, 50, 0.1);
  --pod-accent-strong: rgba(255, 180, 50, 0.16);
  --pod-danger: #f08a82;
  --pod-cool: #75c9ee;
  --pod-shadow: 0 12px 36px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.07);
  --pod-shadow-expanded: 0 18px 54px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

/* ===== 音乐试听联动：顶栏甲板展开时同步上浮致意，并以同周期（2.4s）呼吸光晕呼应。
   由共享仓库写入的 html[data-music-live] 驱动：属性出现即两侧同时起效（时机零偏差），
   值为 "paused" 时呼吸冻结、上浮姿态保留——与顶部甲板均衡器条的暂听语义一致。
   颜文字的律动呼应走 script 侧响应式直连（.nav-pod__kaomoji--groove）。 ===== */
.nav-pod {
  transition:
    gap 0.36s var(--ease-out-expo),
    transform 0.5s var(--ease-spring),
    filter 0.5s var(--ease-standard);
}

:global(html[data-music-live]) .nav-pod {
  transform: translateY(-6px);
  animation: nav-pod-resonate 0.6s var(--ease-out-expo);
}

:global(html[data-music-live]) .nav-pod__collapsed {
  animation: nav-pod-music-breathe 2.4s ease-in-out infinite;
}

/* 暂听：呼吸原地冻结。属性值 on↔paused 翻转不改变 animation-name，
   共鸣动画不会重放，姿态无缝衔接。 */
:global(html[data-music-live="paused"]) .nav-pod__collapsed {
  animation-play-state: paused;
}

@keyframes nav-pod-resonate {
  0% { transform: translateY(0) scale(1); }
  35% { transform: translateY(-11px) scale(1.045); }
  100% { transform: translateY(-6px) scale(1); }
}

@keyframes nav-pod-music-breathe {
  50% { box-shadow: var(--pod-shadow), 0 0 0 5px var(--pod-accent-soft); }
}

/* ===== 折叠态胶囊 ===== */
.nav-pod__collapsed {
  appearance: none;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 10px 20px;
  min-width: 100px;
  height: 44px;
  color: var(--pod-text);
  background:
    linear-gradient(145deg, var(--pod-highlight), transparent 46%),
    var(--pod-surface);
  border: 1px solid var(--pod-border);
  border-radius: 22px;
  cursor: pointer;
  -webkit-backdrop-filter: blur(22px) saturate(165%);
  backdrop-filter: blur(22px) saturate(165%);
  transition:
    border-color 0.28s ease,
    background 0.35s ease,
    box-shadow 0.36s var(--ease-out-expo),
    transform 0.36s var(--ease-out-expo),
    opacity 0.2s ease;
  box-shadow: var(--pod-shadow);
}

.nav-pod--expanded .nav-pod__collapsed {
  border-color: var(--pod-border-active);
  box-shadow: var(--pod-shadow-expanded);
  transform: translateY(-1px) scale(0.985);
}

.nav-pod__collapsed:focus-visible {
  outline: 2px solid var(--pod-accent);
  outline-offset: 3px;
}

/* ===== 颜文字生命体 ===== */
.nav-pod__kaomoji {
  font-size: 14px;
  color: var(--pod-text);
  transition: color 0.2s ease, transform 0.3s var(--ease-jelly);
  white-space: nowrap;
}

/* 待机呼吸动画 */
.nav-pod__kaomoji--sleeping {
  animation: kaomoji-breathe 3s ease-in-out infinite;
}

@keyframes kaomoji-breathe {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-3px); }
}

/* 苏醒态 */
.nav-pod__kaomoji--awake {
  color: var(--pod-accent);
  animation: none;
}

/* 兴奋态 */
.nav-pod__kaomoji--thrilled {
  color: var(--pod-accent);
  animation: kaomoji-thrill 0.5s var(--ease-jelly);
}

@keyframes kaomoji-thrill {
  0% { transform: scale(0.8); }
  50% { transform: scale(1.2); }
  100% { transform: scale(1); }
}

/* 下坠态 */
.nav-pod__kaomoji--falling {
  color: var(--pod-danger);
  animation: kaomoji-fall 0.4s ease-in;
}

@keyframes kaomoji-fall {
  0% { transform: translateY(0); }
  100% { transform: translateY(4px); }
}

/* 火箭态 */
.nav-pod__kaomoji--rocket {
  color: var(--pod-cool);
  animation: kaomoji-rocket 0.4s ease-out;
}

@keyframes kaomoji-rocket {
  0% { transform: translateY(0); }
  100% { transform: translateY(-4px); }
}

/* 点击晃动态 */
.nav-pod__kaomoji--wobble {
  color: var(--pod-accent);
  animation: kaomoji-wobble 0.5s var(--ease-jelly);
}

@keyframes kaomoji-wobble {
  0% { transform: rotate(0deg) scale(1); }
  25% { transform: rotate(-10deg) scale(1.1); }
  50% { transform: rotate(10deg) scale(1.15); }
  75% { transform: rotate(-5deg) scale(1.05); }
  100% { transform: rotate(0deg) scale(1); }
}

/* 律动态：试听会话进行中随节拍轻摆。周期取甲板呼吸光晕（2.4s）的一半，
   踩着半拍摇，与顶栏均衡器条同一生命感。 */
.nav-pod__kaomoji--groove {
  color: var(--pod-accent);
  animation: kaomoji-groove 1.2s ease-in-out infinite;
}

@keyframes kaomoji-groove {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  25% { transform: translateY(-2px) rotate(-7deg); }
  50% { transform: translateY(1px) rotate(0deg); }
  75% { transform: translateY(-2px) rotate(7deg); }
}

/* ===== 展开态菜单 ===== */
.nav-pod__menu-shell {
  display: grid;
  grid-template-rows: 1fr;
  overflow: clip;
  transform-origin: bottom right;
}

.nav-pod__menu {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px;
  min-height: 0;
  overflow: hidden;
  background:
    linear-gradient(145deg, var(--pod-highlight), transparent 42%),
    var(--pod-surface-strong);
  border: 1px solid var(--pod-border);
  border-radius: 18px;
  box-shadow: var(--pod-shadow-expanded);
  min-width: 140px;
  -webkit-backdrop-filter: blur(24px) saturate(170%);
  backdrop-filter: blur(24px) saturate(170%);
}

.menu-expand-enter-active {
  transition:
    grid-template-rows 0.42s var(--ease-out-expo),
    opacity 0.26s ease-out,
    transform 0.42s var(--ease-out-expo),
    filter 0.28s ease-out;
  will-change: grid-template-rows, opacity, transform, filter;
}

.menu-expand-leave-active {
  transition:
    grid-template-rows 0.3s var(--ease-standard),
    opacity 0.2s ease-in,
    transform 0.3s var(--ease-standard),
    filter 0.22s ease-in;
  will-change: grid-template-rows, opacity, transform, filter;
}

.menu-expand-enter-from,
.menu-expand-leave-to {
  grid-template-rows: 0fr;
  opacity: 0;
  transform: translate3d(0, 10px, 0) scale(0.94);
  filter: blur(5px);
}

.menu-expand-enter-active .nav-pod__item {
  animation: nav-pod-item-in 0.36s var(--ease-out-expo) both;
}

.menu-expand-enter-active .nav-pod__item:nth-child(1) { animation-delay: 0.04s; }
.menu-expand-enter-active .nav-pod__item:nth-child(2) { animation-delay: 0.07s; }
.menu-expand-enter-active .nav-pod__item:nth-child(3) { animation-delay: 0.1s; }
.menu-expand-enter-active .nav-pod__item:nth-child(4) { animation-delay: 0.13s; }
.menu-expand-enter-active .nav-pod__item:nth-child(5) { animation-delay: 0.16s; }

@keyframes nav-pod-item-in {
  from { opacity: 0; transform: translate3d(10px, 5px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}

.nav-pod__item {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border: none;
  background: transparent;
  border-radius: 8px;
  cursor: pointer;
  color: var(--pod-text);
  transition: background-color 0.18s ease, color 0.18s ease, transform 0.2s var(--ease-out-expo);
}

.nav-pod__item:hover {
  background: var(--pod-accent-soft);
  transform: translateX(-2px);
}

.nav-pod__item--active {
  background: var(--pod-accent-strong);
}

.nav-pod__item:focus-visible {
  outline: 2px solid var(--pod-accent);
  outline-offset: -2px;
}

.nav-pod__item-num {
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  font-weight: 600;
  width: 24px;
  text-align: center;
  color: var(--pod-accent-muted);
  flex-shrink: 0;
}

.nav-pod__item-title {
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  color: var(--pod-text-muted);
  letter-spacing: 0.05em;
}

.nav-pod__item--active .nav-pod__item-title {
  color: var(--pod-accent);
}

.nav-pod__item-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  text-align: left;
}

.nav-pod__item-headline {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.nav-pod__item-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow: 0 0 0 2px var(--pod-highlight);
}

/* 轨道预览摘要：默认收起，hover / 键盘聚焦 / 当前轨时展开。
   高度用 grid 0fr→1fr 过渡（与菜单壳同一手法），纯文本 + 色点，
   不预挂整轨 DOM；显隐只动高度，菜单宽度由摘要行的固有宽撑开，无悬停抖动。 */
.nav-pod__item-summary {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  font-size: 11px;
  line-height: 1.5;
  letter-spacing: 0.02em;
  color: var(--pod-text-muted);
  transition: grid-template-rows 0.24s var(--ease-out-expo), opacity 0.18s ease;
}

.nav-pod__item-summary > span {
  min-height: 0;
  overflow: hidden;
}

.nav-pod__item:hover .nav-pod__item-summary,
.nav-pod__item:focus-visible .nav-pod__item-summary,
.nav-pod__item--active .nav-pod__item-summary {
  grid-template-rows: 1fr;
  opacity: 1;
}

/* ===== 到达气泡 ===== */
.nav-pod__bubble {
  position: absolute;
  bottom: 100%;
  right: 0;
  margin-bottom: 8px;
  padding: 6px 12px;
  background: var(--pod-surface-strong);
  border: 1px solid var(--pod-border);
  border-radius: 12px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  color: var(--pod-accent);
  white-space: nowrap;
  box-shadow: var(--pod-shadow);
  -webkit-backdrop-filter: blur(18px) saturate(160%);
  backdrop-filter: blur(18px) saturate(160%);
}

.bubble-enter-active {
  animation: bubble-in 0.3s var(--ease-jelly);
}

.bubble-leave-active {
  animation: bubble-out 0.2s ease-in forwards;
}

@keyframes bubble-in {
  from { opacity: 0; transform: translateY(8px) scale(0.9); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

@keyframes bubble-out {
  from { opacity: 1; transform: translateY(0); }
  to { opacity: 0; transform: translateY(-4px); }
}

/* ===== 切轨动效覆盖层 ===== */
.nav-pod__kinetic-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  z-index: 10;
  background: var(--pod-surface-strong);
  border: 1px solid var(--pod-border);
  border-radius: 22px;
}

.nav-pod__kinetic-spinner {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 3px solid var(--pod-accent-soft);
  border-top-color: var(--pod-accent);
  animation: spin-kinetic 0.8s cubic-bezier(0.68, -0.55, 0.26, 1.55) infinite;
}

@keyframes spin-kinetic {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

.nav-pod__kinetic-text {
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: var(--pod-accent);
}

/* 切轨时内容虚化 */
.nav-pod__collapsed--faded {
  opacity: 0.15;
  pointer-events: none;
}

/* Vue Transition: fade-scale */
.fade-scale-enter-active,
.fade-scale-leave-active {
  transition: opacity 0.28s ease, transform 0.32s var(--ease-jelly, cubic-bezier(0.16, 1, 0.3, 1));
}
.fade-scale-enter-from,
.fade-scale-leave-to {
  opacity: 0;
  transform: scale(0.8);
}

/* 移动端适配：不再隐藏，改为点击展开交互 */
@media (max-width: 768px) {
  .nav-pod {
    right: 16px;
    bottom: calc(16px + env(safe-area-inset-bottom, 0px));
  }
  .nav-pod__collapsed {
    height: 44px;
    padding: 8px 16px;
    min-width: 88px;
  }
  .nav-pod__item {
    min-height: 44px;
    padding: 10px;
  }

  .nav-pod__menu-shell {
    width: min(280px, calc(100vw - 32px));
  }

  .nav-pod__menu {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 5px;
    width: 100%;
    min-width: 0;
    padding: 8px;
  }

  .nav-pod__item:last-child {
    grid-column: 1 / -1;
  }

  .nav-pod__item-title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

@media (prefers-reduced-motion: reduce) {
  .nav-pod__kaomoji,
  .nav-pod__kinetic-spinner {
    animation: none;
  }

  /* 音乐联动动效一并静止：不上浮、不呼吸、不律动（与整站辉光的降级口径一致） */
  :global(html[data-music-live]) .nav-pod {
    animation: none;
    transform: none;
    transition: none;
  }

  :global(html[data-music-live]) .nav-pod__collapsed {
    animation: none;
  }

  .menu-expand-enter-active,
  .menu-expand-leave-active,
  .fade-scale-enter-active,
  .fade-scale-leave-active {
    transition-duration: 0.01ms;
  }

  .menu-expand-enter-active .nav-pod__item {
    animation: none;
  }

  .nav-pod__item-summary {
    transition-duration: 0.01ms;
  }
}
</style>
