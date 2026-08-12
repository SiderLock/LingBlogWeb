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

// 轨道序号显示
const trackLabel = computed(() => {
  const num = String(props.currentTrack + 1).padStart(2, '0');
  return `${num}/05`;
});

// 悬浮展开
function onMouseEnter() {
  isHovering.value = true;
  kaomojiState.value = 'awake';
  displayKaomoji.value = awakeKaomoji.value;
}

function onMouseLeave() {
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

onBeforeUnmount(() => {
  if (capsuleResetTimer) clearTimeout(capsuleResetTimer);
  if (navigationTimer) clearTimeout(navigationTimer);
  if (arrivalTimer) clearTimeout(arrivalTimer);
  if (scrollDirTimer) clearTimeout(scrollDirTimer);
  if (scrollRecoveryTimer) clearTimeout(scrollRecoveryTimer);
});
</script>

<template>
  <div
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
      <div v-if="props.isTransitioning" class="nav-pod__vinyl-overlay">
        <div class="nav-pod__vinyl-spinner"></div>
        <span class="nav-pod__vinyl-text">SWITCHING...</span>
      </div>
    </Transition>

    <!-- 折叠态：轨道序号 + 颜文字 -->
    <div class="nav-pod__collapsed" :class="{ 'nav-pod__collapsed--faded': props.isTransitioning }" @click="onCapsuleClick">
      <span class="nav-pod__track-num">{{ trackLabel }}</span>
      <span class="nav-pod__kaomoji" :class="`nav-pod__kaomoji--${kaomojiState}`">
        {{ displayKaomoji }}
      </span>
    </div>

    <!-- 展开态：轨道菜单 -->
    <Transition name="menu-expand">
      <div v-if="isExpanded" class="nav-pod__menu">
        <button
          v-for="(track, index) in TRACKS"
          :key="track.id"
          class="nav-pod__item"
          :class="{ 'nav-pod__item--active': currentTrack === index }"
          :aria-label="`跳转到第${index + 1}轨：${track.title}`"
          @click="navigateToTrack(index)"
        >
          <span class="nav-pod__item-num">{{ String(index + 1).padStart(2, '0') }}</span>
          <span class="nav-pod__item-title">{{ track.title }}</span>
        </button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.nav-pod {
  position: fixed;
  right: 32px;
  bottom: 32px;
  z-index: 200;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}

/* ===== 折叠态胶囊 ===== */
.nav-pod__collapsed {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 20px;
  min-width: 100px;
  height: 44px;
  background: rgba(10, 10, 15, 0.94);
  border: 1px solid rgba(255, 215, 150, 0.2);
  border-radius: 22px;
  cursor: pointer;
  transition:
    border-radius 0.24s var(--ease-jelly),
    border-color 0.2s ease,
    background-color 0.2s ease,
    box-shadow 0.24s ease;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
}

.nav-pod--expanded .nav-pod__collapsed {
  border-radius: 16px 16px 0 0;
  border-bottom-color: transparent;
  box-shadow: 0 -2px 20px rgba(0, 0, 0, 0.3);
}

.nav-pod__track-num {
  font-family: 'JetBrains Mono', 'Fira Code', 'SF Mono', monospace;
  font-size: 13px;
  font-weight: 600;
  color: rgba(255, 215, 150, 0.7);
  letter-spacing: 0.05em;
}

/* ===== 颜文字生命体 ===== */
.nav-pod__kaomoji {
  font-size: 14px;
  color: rgba(255, 255, 255, 0.8);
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
  color: rgba(255, 220, 150, 0.95);
  animation: none;
}

/* 兴奋态 */
.nav-pod__kaomoji--thrilled {
  color: rgba(255, 180, 50, 0.95);
  animation: kaomoji-thrill 0.5s var(--ease-jelly);
}

@keyframes kaomoji-thrill {
  0% { transform: scale(0.8); }
  50% { transform: scale(1.2); }
  100% { transform: scale(1); }
}

/* 下坠态 */
.nav-pod__kaomoji--falling {
  color: rgba(255, 100, 100, 0.9);
  animation: kaomoji-fall 0.4s ease-in;
}

@keyframes kaomoji-fall {
  0% { transform: translateY(0); }
  100% { transform: translateY(4px); }
}

/* 火箭态 */
.nav-pod__kaomoji--rocket {
  color: rgba(100, 200, 255, 0.9);
  animation: kaomoji-rocket 0.4s ease-out;
}

@keyframes kaomoji-rocket {
  0% { transform: translateY(0); }
  100% { transform: translateY(-4px); }
}

/* 点击晃动态 */
.nav-pod__kaomoji--wobble {
  color: rgba(255, 180, 50, 0.95);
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
.nav-pod__menu {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px;
  background: rgba(10, 10, 15, 0.96);
  border: 1px solid rgba(255, 215, 150, 0.15);
  border-radius: 16px 16px 16px 16px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
  min-width: 140px;
  transform-origin: bottom right;
}

.menu-expand-enter-active,
.menu-expand-leave-active {
  transition: opacity 0.2s ease, transform 0.24s var(--ease-jelly);
  will-change: opacity, transform;
}

.menu-expand-enter-from,
.menu-expand-leave-to {
  opacity: 0;
  transform: translate3d(0, 8px, 0) scale(0.97);
}

.nav-pod__item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border: none;
  background: transparent;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease, transform 0.16s ease;
}

.nav-pod__item:hover {
  background: rgba(255, 180, 50, 0.1);
}

.nav-pod__item--active {
  background: rgba(255, 180, 50, 0.15);
}

.nav-pod__item-num {
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  font-weight: 600;
  width: 24px;
  text-align: center;
  color: rgba(255, 215, 150, 0.5);
  flex-shrink: 0;
}

.nav-pod__item-title {
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.7);
  letter-spacing: 0.05em;
}

.nav-pod__item--active .nav-pod__item-title {
  color: rgba(255, 180, 50, 0.9);
}

/* ===== 到达气泡 ===== */
.nav-pod__bubble {
  position: absolute;
  bottom: 100%;
  right: 0;
  margin-bottom: 8px;
  padding: 6px 12px;
  background: rgba(10, 10, 15, 0.95);
  border: 1px solid rgba(255, 215, 150, 0.15);
  border-radius: 12px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  color: rgba(255, 180, 50, 0.8);
  white-space: nowrap;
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
.nav-pod__vinyl-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  z-index: 10;
  background: rgba(10, 10, 15, 0.96);
  border-radius: 22px;
}

.nav-pod__vinyl-spinner {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 3px solid rgba(255, 255, 255, 0.1);
  border-top-color: rgba(255, 215, 150, 0.9);
  animation: spin-vinyl 0.8s cubic-bezier(0.68, -0.55, 0.26, 1.55) infinite;
}

@keyframes spin-vinyl {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

.nav-pod__vinyl-text {
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: rgba(255, 215, 150, 0.9);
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
    height: 40px;
    padding: 8px 16px;
    min-width: 80px;
  }
  .nav-pod__item {
    padding: 12px 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .nav-pod__kaomoji,
  .nav-pod__vinyl-spinner {
    animation: none;
  }

  .menu-expand-enter-active,
  .menu-expand-leave-active,
  .fade-scale-enter-active,
  .fade-scale-leave-active {
    transition-duration: 0.01ms;
  }
}
</style>
