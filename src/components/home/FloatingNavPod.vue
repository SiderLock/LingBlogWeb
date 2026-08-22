<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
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
const emit = defineEmits<{ (e: 'navigate', trackIndex: number): void }>();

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
const kaomojiState = ref<'sleeping' | 'awake' | 'thrilled' | 'rocket' | 'falling' | 'wobble'>('sleeping');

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

// 计算属性
const sleepingKaomoji = computed(() => sleepingKaomojis[props.currentTrack % sleepingKaomojis.length]);
const trackKaomoji = computed(() => TRACKS[props.currentTrack]?.kaomoji ?? '(｡･ω･｡)');
const awakeKaomoji = computed(() => awakeKaomojis[Math.floor(Math.random() * awakeKaomojis.length)]);

// 当前显示的颜文字
const displayKaomoji = ref(sleepingKaomojis[0]);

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
    kaomojiState.value = 'sleeping';
    displayKaomoji.value = sleepingKaomoji.value;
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
      kaomojiState.value = 'sleeping';
      displayKaomoji.value = sleepingKaomoji.value;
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

  // 到达终点后恢复
  if (navigationTimer) clearTimeout(navigationTimer);
  navigationTimer = window.setTimeout(() => {
    kaomojiState.value = 'thrilled';
    displayKaomoji.value = trackKaomoji.value;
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
        kaomojiState.value = 'sleeping';
        displayKaomoji.value = sleepingKaomoji.value;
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
            :aria-label="`跳转到第${index + 1}轨：${track.title}`"
            @click="navigateToTrack(index)"
          >
            <span class="nav-pod__item-num">{{ String(index + 1).padStart(2, '0') }}</span>
            <span class="nav-pod__item-title">{{ track.title }}</span>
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

  .menu-expand-enter-active,
  .menu-expand-leave-active,
  .fade-scale-enter-active,
  .fade-scale-leave-active {
    transition-duration: 0.01ms;
  }

  .menu-expand-enter-active .nav-pod__item {
    animation: none;
  }
}
</style>
