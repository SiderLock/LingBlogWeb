<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { ChevronLeft, ChevronRight } from '@lucide/vue';
import PoemLead from '../common/PoemLead.vue';
import FriendCapsule from './FriendCapsule.vue';
import type { ProfileInfo } from '../../types/models';
import type { ResolvedPageCopy } from '../../utils/pageCopy';

interface Props {
  profile: ProfileInfo | null;
  copy: ResolvedPageCopy['friends'];
  motionActive?: boolean;
}

const props = defineProps<Props>();

/** 胶囊矩阵是友链的终态形态；数量增长时由横向轨道承接（见下方 rail 逻辑）。 */
const MAX_RENDERED_FRIENDS = 60;
const friendSpotlight = computed(() => (props.profile?.friendLinks ?? []).slice(0, MAX_RENDERED_FRIENDS));

/** 副标题随友链数量切换：0 条才是空态句，有节点时说「已连通 N 个节点」。 */
const friendsLead = computed(() => {
  const n = friendSpotlight.value.length;
  if (n <= 0) return props.copy.intro;
  // 诗行导语（B+C：云驿灯窗 / 节点拓扑）
  return '云驿灯窗三两明';
});

/* === 横向轨道：胶囊多到一屏放不下时接管 ===
   为什么是横向而不是纵向：首页的轨道引擎（HomeView 的 handleDiscreteWheel →
   scrollWithinTrack）会拦截竖向滚轮，并在轨道内滚到边界后直接切轨；轨道内部的
   竖向滚动区永远拿不到滚轮。横向滚动在触屏上由原生 pan-x 接管、在桌面由
   拖拽 / 触控板横滑 / 左右按钮驱动，是唯一不与该引擎打架的方向。

   容量按"不打滑时能完整看到几张"算：桌面三列两行 = 6，移动端单列四张 = 4。
   超过容量才切轨道态，因此今天的少量友链渲染结果一个像素都不会变。 */
const DESKTOP_CAPACITY = 6;
const MOBILE_CAPACITY = 4;
const capacity = ref(DESKTOP_CAPACITY);
const railActive = computed(() => friendSpotlight.value.length > capacity.value);

const gridRef = ref<HTMLElement | null>(null);
const atStart = ref(true);
const atEnd = ref(false);
/** 轨道态下是否真的产生了横向溢出：控制两端渐隐与翻页按钮的显隐 */
const railScrollable = ref(false);

let mobileQuery: MediaQueryList | undefined;

function syncCapacity() {
  capacity.value = mobileQuery?.matches ? MOBILE_CAPACITY : DESKTOP_CAPACITY;
}

function syncRailEdges() {
  const el = gridRef.value;
  if (!el) return;
  const max = el.scrollWidth - el.clientWidth;
  railScrollable.value = max > 2;
  atStart.value = el.scrollLeft <= 2;
  atEnd.value = max <= 2 || el.scrollLeft >= max - 2;
}

function scrollByPage(direction: -1 | 1) {
  const el = gridRef.value;
  if (!el) return;
  // 一页 = 可视宽度减去一张卡的宽度，保留一张卡的上下文
  const step = Math.max(180, el.clientWidth - 280);
  el.scrollBy({ left: direction * step, behavior: 'smooth' });
}

let resizeObserver: ResizeObserver | undefined;

onMounted(() => {
  mobileQuery = window.matchMedia('(max-width: 768px)');
  syncCapacity();
  mobileQuery.addEventListener('change', syncCapacity);
  syncRailEdges();
  if (typeof ResizeObserver !== 'undefined' && gridRef.value) {
    resizeObserver = new ResizeObserver(syncRailEdges);
    resizeObserver.observe(gridRef.value);
  }
  window.addEventListener('resize', syncRailEdges);
});

onUnmounted(() => {
  mobileQuery?.removeEventListener('change', syncCapacity);
  mobileQuery = undefined;
  resizeObserver?.disconnect();
  resizeObserver = undefined;
  window.removeEventListener('resize', syncRailEdges);
});

// 友链数量 / 轨道态变化后重新测量（首屏 profile 是异步到达的，切换轨道会重挂载）
watch([friendSpotlight, railActive], () => {
  void Promise.resolve().then(() => {
    syncCapacity();
    syncRailEdges();
  });
});
</script>

<template>
  <section class="highlights">
    <!-- 友链区域：胶囊矩阵 + 数量增长时的横向轨道 -->
    <article class="friend-section" :class="{ 'friend-section--compact': friendSpotlight.length > 0 && friendSpotlight.length <= 2 }">
      <div class="friend-section__heading">
        <div>
          <span class="friend-section__eyebrow">network</span>
          <h2>{{ props.copy.title }}</h2>
          <PoemLead :text="friendsLead" variant="friends" :active="props.motionActive !== false" />
        </div>
      </div>

      <!-- 胶囊矩阵 -->
      <div v-if="friendSpotlight.length > 0" class="friend-matrix friend-network" aria-label="友链关系网络">
        <!-- 终端行兼作轨道控制条：翻页按钮排在这里，而不是浮在矩阵右上角
             （浮层会压住右侧的计数文字）。文字对读屏隐藏，按钮保留可访问名。 -->
        <div class="friend-network__terminal">
          <span aria-hidden="true">&gt; cd ~/friends_network</span>
          <span class="friend-network__status">
            <span aria-hidden="true">{{ String(friendSpotlight.length).padStart(2, '0') }} NODE<span v-if="friendSpotlight.length !== 1">S</span> ONLINE</span>
            <span v-if="railScrollable" class="friend-rail">
              <button
                type="button"
                class="friend-rail__btn"
                :disabled="atStart"
                aria-label="查看上一组友链"
                @click="scrollByPage(-1)"
              >
                <ChevronLeft :size="15" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="friend-rail__btn"
                :disabled="atEnd"
                aria-label="查看下一组友链"
                @click="scrollByPage(1)"
              >
                <ChevronRight :size="15" aria-hidden="true" />
              </button>
            </span>
          </span>
        </div>

        <div
          ref="gridRef"
          class="friend-grid"
          :class="{ 'friend-grid--rail': railActive, 'friend-grid--rail--scrollable': railScrollable }"
          :tabindex="railScrollable ? 0 : undefined"
          :role="railScrollable ? 'region' : undefined"
          :aria-label="railScrollable ? '友链列表，可横向滚动' : undefined"
          @scroll.passive="syncRailEdges"
        >
          <FriendCapsule
            v-for="friend in friendSpotlight"
            :key="friend.id"
            class="friend-grid__item"
            :name="friend.name"
            :url="friend.url"
            :description="friend.description"
            :avatar="friend.avatar"
          />
        </div>
      </div>
      <div v-else class="friend-empty empty-living">
        <span class="empty-living__dot" aria-hidden="true"></span>
        <p>{{ props.copy.intro }}</p>
        <span class="empty-living__line" aria-hidden="true"></span>
      </div>
    </article>
  </section>
</template>

<style scoped>
.highlights {
  display: grid;
  /* 显式写 minmax(0, 1fr)：grid 子项默认 min-width:auto，会被内部横向轨道的
     内容宽度顶穿容器（实测 .friend-section 被撑到 1694px，而父级只有 1037px），
     轨道态一开就整段溢出屏幕。minmax(0, …) 把轨道约束在容器宽度内。 */
  grid-template-columns: minmax(0, 1fr);
  gap: var(--spacing-2xl);
  margin: var(--spacing-2xl) 0;
}

/* ===== 友链区域：终端式引导 + 微光胶囊矩阵 ===== */
.friend-section {
  padding: var(--spacing-lg);
  border-radius: var(--radius-lg);
}

.friend-section__terminal {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: var(--spacing-lg);
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 13px;
  color: var(--text-muted);
}

.terminal-prompt {
  color: color-mix(in srgb, var(--accent) 60%, transparent);
}

.terminal-text {
  color: var(--text-muted);
}

.terminal-cursor {
  animation: cursor-blink 1s step-end infinite;
  color: color-mix(in srgb, var(--accent) 70%, transparent);
}

@keyframes cursor-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

/* 胶囊矩阵：Flex Wrap 错落排布 */
.friend-matrix {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}

/* 聚光灯效应：悬浮时其他胶囊变暗 */
.friend-matrix:hover > :deep(.capsule:not(:hover)) {
  opacity: 0.3;
  filter: blur(1px);
  transform: scale(0.98);
}

.friend-empty {
  padding: 2rem 1rem;
  text-align: center;
  color: var(--color-text-secondary);
  font-size: 0.95rem;
}
.friend-empty p {
  margin: 0;
  animation: empty-breathe 3.2s ease-in-out infinite;
}

@media (max-width: 768px) {
  .highlights {
    gap: 0;
    margin: 12px 0;
  }

  .friend-section {
    padding: 10px 8px;
  }

  .friend-section__terminal {
    margin-bottom: 14px;
  }

  .friend-matrix {
    gap: 10px;
  }

  .friend-matrix :deep(.capsule) {
    width: 100%;
  }
}

.friend-section { padding: clamp(8px, 2vw, 20px) 0; }
.friend-section__heading { display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; padding-bottom: 18px; border-bottom: 1px solid var(--home-liquid-border, var(--border-glass)); }
.friend-section__heading h2 { margin: 6px 0 4px; font: 700 clamp(1.7rem, 3vw, 2.6rem)/1.1 var(--font-family-display-serif); color: var(--text-main); }
.friend-section__heading p { margin: 0; color: var(--text-muted); font-size: .9rem; }
.friend-section__eyebrow { color: var(--color-primary); font: 600 .74rem/1.2 var(--font-family-mono); letter-spacing: .14em; text-transform: uppercase; }
.friend-section__node { position: relative; display: block; width: 88px; height: 48px; flex: 0 0 auto; opacity: .68; }
.friend-section__node::before, .friend-section__node::after { content: ''; position: absolute; left: 12px; right: 8px; top: 24px; border-top: 1px solid color-mix(in srgb, var(--color-primary) 52%, transparent); transform: rotate(-16deg); transform-origin: left; }
.friend-section__node::after { transform: rotate(17deg); }
.friend-section__node i { position: absolute; width: 9px; height: 9px; border: 1px solid var(--color-primary); border-radius: 50%; background: var(--bg-primary); }
.friend-section__node i:nth-child(1) { left: 0; top: 20px; }.friend-section__node i:nth-child(2) { right: 0; top: 4px; }.friend-section__node i:nth-child(3) { right: 0; bottom: 2px; }
.friend-matrix { gap: 10px; padding-top: 18px; }
.friend-matrix.friend-network {
  position: relative;
  display: block;
  min-height: 0;
  padding: 22px;
  border: 1px solid var(--home-liquid-border, var(--border-glass));
  border-radius: 20px;
  background:
    radial-gradient(circle at 72% 42%, color-mix(in srgb, var(--color-mint) 14%, transparent), transparent 34%),
    color-mix(in srgb, var(--public-surface) 52%, transparent);
  box-shadow: inset 0 1px 0 var(--surface-card-highlight);
}
.friend-matrix.friend-network::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image: radial-gradient(circle, color-mix(in srgb, var(--color-mint) 22%, transparent) 1px, transparent 1px);
  background-size: 28px 28px;
  mask-image: radial-gradient(circle at center, black, transparent 78%);
  opacity: .45;
}
.friend-network__terminal {
  position: relative;
  z-index: 2;
  display: flex;
  justify-content: space-between;
  gap: 18px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--home-liquid-border, var(--border-glass));
  color: var(--text-muted);
  font: 600 .8rem/1.2 var(--font-family-mono);
  letter-spacing: .08em;
}
.friend-network__terminal span:last-child { color: var(--color-mint); }

/* === 胶囊轨道：数量增长时的承接方式 ===
   放得下就是原来的三列网格（一像素不变）；放不下时 .friend-grid--rail 接管，
   改为两行、按列流动、横向滚动。刻意只动 grid-auto-flow 与溢出，
   胶囊本身的外观不动——"胶囊即终态"这条不破。 */
.friend-network__status {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}
/* 翻页按钮内嵌在终端行右侧，不额外占一行也不覆盖任何文字 */
.friend-rail {
  display: inline-flex;
  gap: 6px;
}
.friend-rail__btn {
  display: inline-grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border: 1px solid var(--home-liquid-border, var(--border-glass));
  border-radius: 10px;
  background: color-mix(in srgb, var(--public-surface) 88%, transparent);
  color: var(--text-muted);
  cursor: pointer;
  transition: color .2s ease, border-color .2s ease, opacity .2s ease;
}
.friend-rail__btn:not(:disabled):hover,
.friend-rail__btn:not(:disabled):focus-visible {
  color: var(--text-main);
  border-color: color-mix(in srgb, var(--color-primary) 55%, transparent);
}
.friend-rail__btn:disabled { opacity: .34; cursor: default; }
.friend-rail__btn:focus-visible { outline: 2px solid color-mix(in srgb, var(--accent) 72%, white); outline-offset: 2px; }

.friend-grid {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  /* 限宽居中：友链较少时单卡不至孤零零贴左，多卡时三列节奏不变 */
  max-width: 980px;
  margin: 20px auto 0;
}

/* 轨道态：两行 + 按列流动 + 横向滚动。
   列宽必须是**固定值**而不是 1fr——1fr 会随列数把每列摊薄，
   列数再多也永远填得满，"装不下"这件事根本不会发生。 */
.friend-grid--rail {
  grid-template-columns: none;
  grid-auto-flow: column;
  grid-template-rows: repeat(2, minmax(0, auto));
  grid-auto-columns: 320px;
  max-width: none;
  margin-inline: 0;
  padding-bottom: 6px;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scroll-snap-type: x proximity;
  scrollbar-width: none;
}
.friend-grid--rail::-webkit-scrollbar { display: none; }
.friend-grid--rail .friend-grid__item { scroll-snap-align: start; }
/* 只有真能滚时才上两端渐隐——给一个滚不动的容器加 mask 会被读成渲染缺陷 */
.friend-grid--rail--scrollable {
  -webkit-mask-image: var(--edge-fade-x);
  mask-image: var(--edge-fade-x);
}
.friend-grid--rail:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--accent) 72%, white);
  outline-offset: 4px;
  border-radius: 16px;
}
.friend-grid :deep(.capsule) {
  width: 100%;
  min-height: 110px;
  padding: 16px;
  border: 1px solid var(--home-liquid-border, var(--border-glass));
  border-radius: 16px;
  background: color-mix(in srgb, var(--public-surface) 82%, transparent);
  box-shadow: inset 0 1px 0 var(--surface-card-highlight), 0 12px 28px rgba(54, 39, 28, .08);
}
.friend-grid :deep(.capsule:hover) { transform: translateY(-4px) scale(1.01); }
.friend-grid :deep(.capsule__avatar-ring) { width: 48px; height: 48px; }
.friend-grid :deep(.capsule__avatar) { width: 44px; height: 44px; }
.friend-grid :deep(.capsule__desc) {
  white-space: normal;
  overflow: hidden;
  text-overflow: clip;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
@media (max-width: 768px) {
  .friend-section__heading { align-items: flex-start; }
  .friend-section__node { transform: scale(.78); transform-origin: top right; }
  .friend-matrix { padding-top: 14px; }
  .friend-matrix.friend-network {
    min-height: 0;
    margin-inline: 0;
    padding: 16px 14px;
    overflow: visible;
    border-radius: 18px;
  }
  .friend-network__terminal { display: none; }
  /* 小屏没有翻页按钮（触屏直接滑），按钮一并收起 */
  .friend-rail { display: none; }
  .friend-grid {
    grid-template-columns: 1fr;
    gap: 10px;
    margin-top: 14px;
  }
  /* 移动端轨道：单行横向滑，两端渐隐。小屏一列铺开会让整段变得很长，
     而横向与首页的轨道引擎互不干扰（触屏原生 pan-x）。 */
  .friend-grid--rail {
    grid-template-columns: none;
    grid-auto-flow: column;
    grid-template-rows: minmax(0, auto);
    grid-auto-columns: min(78vw, 280px);
    gap: 10px;
    margin-inline: -14px;
    padding: 2px 14px 4px;
    scroll-snap-type: x mandatory;
  }
  .friend-grid--rail .friend-grid__item { scroll-snap-align: center; }
  .friend-grid :deep(.capsule) {
    min-height: 76px;
    padding: 12px 14px;
  }
}

/* 少量友链用题签与胶囊对读；数量增加后仍由原有横向轨道承接。 */
.highlights { margin: 0; }
.friend-section {
  display: grid;
  grid-template-columns: minmax(0, 0.75fr) minmax(0, 1.25fr);
  align-items: center;
  gap: var(--spacing-2xl);
  min-height: 400px;
  padding: var(--spacing-lg) 0;
}
.friend-section__heading { display: block; min-width: 0; padding: 0; border: 0; }
.friend-section__heading h2 { margin-block: var(--spacing-md); font-size: clamp(2.5rem, 4vw, 3.5rem); font-weight: 600; }
.friend-section__heading .poem-lead { color: var(--text-muted); }
.friend-matrix.friend-network {
  min-width: 0;
  padding: var(--spacing-lg) 0 0;
  border: 0;
  border-top: 1px solid var(--home-liquid-border);
  border-radius: 0;
  background: none;
  box-shadow: none;
}
.friend-matrix.friend-network::before { display: none; }
.friend-network__terminal { border: 0; padding: 0; flex-wrap: wrap; align-items: center; gap: var(--spacing-sm); font-size: .75rem; letter-spacing: .04em; }
.friend-network__status { margin-left: auto; }
.friend-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); max-width: none; margin-top: var(--spacing-lg); gap: var(--spacing-md); }
.friend-grid--rail { grid-template-columns: none; }
.friend-grid :deep(.capsule) { box-shadow: none; background: var(--surface-card-bg); }
.friend-section--compact .friend-grid { grid-template-columns: minmax(0, 1fr); max-width: 560px; margin-inline: 0; }
.friend-section--compact .friend-grid :deep(.capsule) { min-height: 156px; padding: var(--spacing-xl); gap: var(--spacing-lg); }
.friend-section--compact :deep(.capsule__avatar-ring) { width: 60px; height: 60px; }
.friend-section--compact :deep(.capsule__avatar) { width: 56px; height: 56px; }
.friend-section--compact :deep(.capsule__name) { font: 600 1.5rem/1.35 var(--font-family-display-serif); }
.friend-section--compact :deep(.capsule__desc) { margin-top: var(--spacing-sm); font-size: .9rem; line-height: 1.65; }
.friend-section--compact :deep(.capsule__arrow) { color: var(--text-muted); opacity: .7; transform: none; }
.friend-rail__btn { width: 40px; height: 40px; }
@media (max-width: 1024px) {
  .friend-section { grid-template-columns: minmax(0, 1fr); gap: var(--spacing-xl); min-height: 0; }
  .friend-section--compact .friend-grid { max-width: none; }
}
@media (max-width: 768px) {
  .friend-section { padding: 0; gap: var(--spacing-lg); }
  .friend-section__heading h2 { font-size: 2.25rem; margin-block: var(--spacing-sm); }
  .friend-network__terminal { display: flex; }
  .friend-network__terminal > span:first-child { display: none; }
  .friend-network__status { margin-left: 0; }
  .friend-matrix.friend-network { padding: var(--spacing-md) 0 0; }
  .friend-grid { grid-template-columns: minmax(0, 1fr); margin-top: var(--spacing-md); gap: var(--spacing-sm); }
  .friend-grid--rail { grid-template-columns: none; margin-inline: 0; padding-inline: 0; }
  .friend-grid :deep(.capsule) { min-height: 104px; }
  .friend-section--compact .friend-grid :deep(.capsule) { min-height: 132px; padding: var(--spacing-lg); gap: var(--spacing-md); }
  .friend-section--compact :deep(.capsule__avatar-ring) { width: 52px; height: 52px; }
  .friend-section--compact :deep(.capsule__avatar) { width: 48px; height: 48px; }
  .friend-section--compact :deep(.capsule__name) { font-size: 1.3rem; }
}
</style>
