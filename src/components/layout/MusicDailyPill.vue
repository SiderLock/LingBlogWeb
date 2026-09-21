<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { ExternalLink, ListMusic, Music2, Pause, Play, RefreshCw, SkipBack, SkipForward, X } from '@lucide/vue';
import ScrollArea from 'primevue/scrollarea';
import ScrollAreaContent from 'primevue/scrollareacontent';
import ScrollAreaHandle from 'primevue/scrollareahandle';
import ScrollAreaScrollbar from 'primevue/scrollareascrollbar';
import ScrollAreaViewport from 'primevue/scrollareaviewport';
import type { DailyMusicTrack } from '../../types/models';
import {
  formatMusicDuration,
  resolveMusicPillPresentation,
  useMusicDaily,
} from '../../utils/musicMetadata';

const props = withDefaults(defineProps<{
  compact?: boolean;
}>(), {
  compact: false,
});

// —— 试听会话由共享仓库驱动：关闭抽屉、切换路由都不中断；
// 声源 iframe 由仓库级常驻宿主承载（跨页面不断声），甲板只负责交互 UI。——
const {
  state, document: dailyDocument, load: loadDailyMusic, refreshIfStale,
  liveRotating, liveTrackId, livePaused, liveActiveTrack, livePlan,
  liveSlotProgress, liveSlotRemainingMs, liveReconnecting, liveToast,
  beginLiveTrial, skipLiveTrial, prevLiveTrial, toggleLivePause, stopLiveTrial,
  getExternalSource, loadMusicSources, claimMiniBar, releaseMiniBar, isMiniBarOwner,
} = useMusicDaily();

const isOpen = ref(false);
const rootRef = ref<HTMLDivElement | null>(null);
const triggerRef = ref<HTMLButtonElement | null>(null);
const closeRef = ref<HTMLButtonElement | null>(null);
const panelRef = ref<HTMLElement | null>(null);
const presentation = computed(() => resolveMusicPillPresentation(state.value, dailyDocument.value));

const selfToken = Symbol('music-mini-bar');
const ownsMiniBar = isMiniBarOwner(selfToken);

// 顶栏内嵌声源甲板：会话进行时由持有者实例原地替换胶囊。
// compact（移动端顶栏）不参与原地展开——甲板含封面、歌名、频谱与 5 个按钮，
// 实测在 44px 高的移动胶囊里会把品牌文字挤没（真机截图里只剩"欢迎来..."）、
// 触控目标压到 26px。移动端改由胶囊本体表达播放态（仍 44px），
// 完整控件留在点开的抽屉里——抽屉在小屏上本来就是底部上浮面板，控件齐全。
const dockVisible = computed(
  () => !props.compact && liveRotating.value && ownsMiniBar.value && !!liveActiveTrack.value,
);

const firstEligibleTrack = computed(() =>
  dailyDocument.value?.tracks.find((track) => track.playable || getExternalSource(track.trackId)) ?? null,
);

/** 当前曲目是否走 B 站整曲声源。 */
const isBilibiliSource = computed(() => livePlan.value?.kind === 'bilibili-embed');

/** 甲板上的声源徽标：来源 + 余量一目了然；暂听时明确说"已暂停"而不是冻结倒计时。 */
const dockSourceLabel = computed(() => {
  if (!liveRotating.value || !liveActiveTrack.value) return '';
  if (livePaused.value) return '已暂停';
  if (isBilibiliSource.value) return 'B站整首';
  if (liveActiveTrack.value.fullPlay) return '整曲';
  const seconds = Math.ceil(liveSlotRemainingMs.value / 1000);
  return seconds > 0 ? `试听 ${seconds}s` : '试听';
});

/** 声源重连中（起播/续播/切歌后 iframe 加载期间）：甲板给出诚实反馈。 */
const isTuning = computed(() => liveReconnecting.value && !livePaused.value);

/** 黑胶刻度环的百分比（conic-gradient 用整数）。 */
const slotProgressPercent = computed(() => `${Math.round(Math.min(1, Math.max(0, liveSlotProgress.value)) * 100)}`);

const pillTitle = computed(() => presentation.value.title);

// 胶囊封面：试听进行中优先显示正在播的那首（移动端不展开甲板后，
// 这枚 44px 封面就是"当前在放什么"的唯一可见线索，不能还停在歌单首曲）。
const pillThumb = computed(() => (
  (liveRotating.value ? liveActiveTrack.value?.coverUrl : null)
  ?? presentation.value.primaryTrack?.coverUrl
  ?? null
));

// 空闲态信息密度补充：首曲时长，填桥位空旷的同时预告内容。
const primaryDuration = computed(() => {
  const track = presentation.value.primaryTrack;
  return track ? formatMusicDuration(track.durationMs) : '';
});

function handleActButton() {
  // 空闲态侧圆钮：从上次曲目或首支可出声歌曲开始（网易可播或 B 站有匹配）。
  const startTrack = liveActiveTrack.value ?? firstEligibleTrack.value;
  if (startTrack) beginLiveTrial(startTrack);
  else showToastFallback('今日暂无可试听歌曲');
}

const activeBadgeLabel = computed(() => {
  const seconds = Math.ceil(liveSlotRemainingMs.value / 1000);
  return seconds > 0 ? `试听中 · ${seconds}s` : '试听中';
});

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function revealActiveRow(trackId: string) {
  void nextTick(() => {
    const row = panelRef.value?.querySelector(`[data-track-id="${CSS.escape(trackId)}"]`);
    row?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  });
}

watch(liveTrackId, (trackId) => {
  if (liveRotating.value && trackId && isOpen.value) revealActiveRow(trackId);
});

function openPanel() {
  if (isOpen.value) return;
  isOpen.value = true;
  refreshIfStale();
  void nextTick(() => closeRef.value?.focus());
}

function closePanel() {
  if (!isOpen.value) return;
  // 只收起抽屉，不打断试听会话——甲板继续常驻。
  isOpen.value = false;
  nextTick(() => triggerRef.value?.focus());
}

function togglePanel() {
  if (isOpen.value) closePanel();
  else openPanel();
}

function handleKeydown(event: KeyboardEvent) {
  if (!isOpen.value) return;
  if (event.key === 'Escape') {
    closePanel();
    return;
  }
  if (event.key !== 'Tab') return;
  const panel = panelRef.value;
  if (!panel) return;
  const focusables = Array.from(
    panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
  ).filter((element) => element.offsetParent !== null);
  if (focusables.length === 0) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  const outside = !panel.contains(active);
  if (event.shiftKey && (outside || active === first)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (outside || active === last)) {
    event.preventDefault();
    first.focus();
  }
}

// 轻量抽屉不用全屏遮罩：捕获阶段监听文档按下，点在面板与开关之外即收起。
function handleDocumentPointerDown(event: PointerEvent) {
  if (!isOpen.value) return;
  const target = event.target instanceof Node ? event.target : null;
  if (!target) return;
  if (panelRef.value?.contains(target)) return;
  if (rootRef.value?.contains(target)) return;
  closePanel();
}

watch(isOpen, (open) => {
  if (open) document.addEventListener('pointerdown', handleDocumentPointerDown, true);
  else document.removeEventListener('pointerdown', handleDocumentPointerDown, true);
});

function openTrackExternally(track: DailyMusicTrack, event: MouseEvent) {
  if ((event.target as HTMLElement | null)?.closest('a')) return;
  window.open(track.externalUrl, '_blank', 'noopener,noreferrer');
}

function handleTrackActivate(track: DailyMusicTrack, event: MouseEvent) {
  if ((event.target as HTMLElement | null)?.closest('a')) return;
  // 再次点击正在播的行 = 暂停/续播切换，而不是从头重放。
  if (liveRotating.value && track.trackId === liveTrackId.value) {
    toggleLivePause();
    return;
  }
  void activateTrack(track, event);
}

/**
 * B 站优先：网易侧可播的曲目若已有 B 站匹配同样优先走整曲；
 * 两侧都不可用时先补一次声源解析（歌单刚打开、映射尚未到达的竞态窗口），
 * 仍无来源才回退外跳网易云。
 */
async function activateTrack(track: DailyMusicTrack, event: MouseEvent) {
  if (track.playable || getExternalSource(track.trackId)) {
    beginLiveTrial(track);
    return;
  }
  showToastFallback('正在匹配声源…');
  await loadMusicSources();
  if (getExternalSource(track.trackId)) {
    beginLiveTrial(track);
    return;
  }
  openTrackExternally(track, event);
}

function toggleRotation() {
  if (liveRotating.value) {
    stopLiveTrial('manual');
    return;
  }
  if (firstEligibleTrack.value) {
    beginLiveTrial(firstEligibleTrack.value);
    return;
  }
  showToastFallback('今日暂无可试听歌曲');
}

// 极少数无歌可听的提示走一次性局部气泡（与仓库级 liveToast 并存）。
const localNotice = ref<string | null>(null);
let localNoticeTimer: ReturnType<typeof setTimeout> | undefined;
function showToastFallback(message: string) {
  localNotice.value = message;
  if (localNoticeTimer !== undefined) clearTimeout(localNoticeTimer);
  localNoticeTimer = setTimeout(() => {
    localNotice.value = null;
    localNoticeTimer = undefined;
  }, 2600);
}

const sheetToast = computed(() => liveToast.value ?? localNotice.value);

// 甲板归属仲裁：只有“可见”实例才能持有（双岛顶栏会同时挂载桌面桥接与隐藏的
// 移动端胶囊，若隐藏实例抢占会导致甲板随容器一起 display:none）。断点切换时
// 旧持有者让位、可见实例接管。
function isTriggerVisible(): boolean {
  return !!triggerRef.value?.offsetParent;
}

function claimIfVisible(): void {
  if (isTriggerVisible()) claimMiniBar(selfToken);
}

const topbarSwapMedia = window.matchMedia('(max-width: 900px)');

function handleReclaim() {
  if (!isTriggerVisible()) releaseMiniBar(selfToken);
  requestAnimationFrame(claimIfVisible);
}

onMounted(() => {
  void loadDailyMusic();
  window.addEventListener('keydown', handleKeydown);
  void nextTick(claimIfVisible);
  topbarSwapMedia.addEventListener('change', handleReclaim);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  document.removeEventListener('pointerdown', handleDocumentPointerDown, true);
  topbarSwapMedia.removeEventListener('change', handleReclaim);
  releaseMiniBar(selfToken);
  if (localNoticeTimer !== undefined) clearTimeout(localNoticeTimer);
});
</script>

<template>
  <div ref="rootRef" class="music-daily-pill" :class="{ 'music-daily-pill--compact': compact }">
    <Transition name="music-dock" mode="out-in">
      <!-- 会话展开态：迷你黑胶甲板原地替换胶囊，与顶栏玻璃一体 -->
      <div
        v-if="dockVisible"
        key="dock"
        class="music-dock"
        :class="{ 'is-paused': livePaused }"
        aria-label="顶栏声源甲板"
      >
        <div
          class="music-dock__turntable"
          :class="{ 'is-tuning': isTuning }"
          :style="{ '--slot-progress': slotProgressPercent }"
          :title="`${liveActiveTrack?.name ?? ''} · ${dockSourceLabel}`"
        >
          <span class="music-dock__ring" aria-hidden="true"></span>
          <span class="music-dock__vinyl" aria-hidden="true">
            <img
              v-if="liveActiveTrack?.coverUrl"
              class="music-dock__vinyl-label"
              :src="liveActiveTrack.coverUrl"
              alt=""
              referrerpolicy="no-referrer"
            />
            <Music2 v-else class="music-dock__vinyl-fallback" :size="11" />
          </span>
          <span class="music-dock__spindle" aria-hidden="true"></span>
          <span v-if="isTuning" class="music-dock__tuning" aria-hidden="true"></span>
        </div>
        <span class="music-dock__meta">
          <strong>{{ liveActiveTrack?.name }}</strong>
          <span>
            {{ liveActiveTrack?.artists.join(' / ') }}
            <em v-if="dockSourceLabel" class="music-dock__source-badge" :class="{ 'is-bilibili': isBilibiliSource }">{{ dockSourceLabel }}</em>
          </span>
        </span>
        <span class="music-eq music-eq--mini" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
        <div class="music-mini__controls">
          <button type="button" class="music-mini__btn is-prev" aria-label="上一首" @click="prevLiveTrial">
            <SkipBack :size="14" />
          </button>
          <button type="button" class="music-mini__btn is-main" :aria-label="livePaused ? '接着试听' : '先停一下'" @click="toggleLivePause">
            <Pause v-if="!livePaused" :size="14" />
            <Play v-else :size="14" />
          </button>
          <button type="button" class="music-mini__btn is-next" aria-label="下一首" @click="skipLiveTrial">
            <SkipForward :size="14" />
          </button>
          <button
            type="button"
            class="music-mini__btn is-list"
            :class="{ 'is-open': isOpen }"
            aria-label="打开今日歌单"
            :aria-expanded="isOpen"
            aria-haspopup="dialog"
            @click="openPanel"
          >
            <ListMusic :size="14" />
          </button>
          <button type="button" class="music-mini__btn is-stop" aria-label="结束试听" @click="stopLiveTrial('manual')">
            <X :size="14" />
          </button>
        </div>
      </div>

      <!-- 空闲态：胶囊本体（桥位内横向撑满，避免播放间隙大片空玻璃） -->
      <div v-else key="pill" class="music-daily-pill__trigger-group">
      <button
        ref="triggerRef"
        type="button"
        class="music-daily-pill__trigger"
        :class="[`is-${state}`, { 'is-playing': liveRotating }]"
        :aria-expanded="isOpen"
        aria-haspopup="dialog"
        :aria-label="liveRotating
          ? `正在试听 ${liveActiveTrack?.name ?? ''}，打开今日歌单`
          : '查看网易云每日推荐'"
        @click="togglePanel"
      >
        <span class="music-daily-pill__icon" aria-hidden="true">
          <img
            v-if="pillThumb"
            class="music-daily-pill__icon-img"
            :src="pillThumb"
            alt=""
            loading="lazy"
            referrerpolicy="no-referrer"
          />
          <Music2 v-else :size="16" :stroke-width="1.8" />
        </span>
        <span class="music-daily-pill__copy">
          <span class="music-daily-pill__eyebrow">{{ presentation.label }}</span>
          <span class="music-daily-pill__title">{{ pillTitle }}</span>
        </span>
        <!-- 引导线：吸收桥位的富余宽度，两端渐隐，替代空玻璃 -->
        <span class="music-daily-pill__leader" aria-hidden="true"></span>
        <span v-if="primaryDuration" class="music-daily-pill__duration" aria-hidden="true">{{ primaryDuration }}</span>
        <span v-if="presentation.count" class="music-daily-pill__count" aria-hidden="true">{{ presentation.count }} 首</span>
      </button>
      <button
        v-if="!compact"
        type="button"
        class="music-daily-pill__act"
        :disabled="state !== 'ready'"
        aria-label="开始试听第一首可出声歌曲"
        @click="handleActButton"
      >
        <Play :size="14" />
      </button>
      </div>
    </Transition>

    <!-- 右下队列抽屉：轻量浮层，不打断浏览；点外部/Esc 收起 -->
    <Teleport to="body">
      <Transition name="music-sheet">
        <section
          v-if="isOpen"
          ref="panelRef"
          class="music-flyout"
          role="dialog"
          aria-modal="true"
          aria-labelledby="music-daily-title"
        >
          <header class="music-flyout__header">
            <div class="music-flyout__heading">
              <p class="music-flyout__eyebrow">NETEASE · DAILY</p>
              <h2 id="music-daily-title">今日歌单</h2>
              <p v-if="dailyDocument" class="music-flyout__summary">
                {{ dailyDocument.date }} · {{ presentation.count }} 首
                <span v-if="dailyDocument.stale"> · 最近一次同步</span>
              </p>
              <button
                type="button"
                class="music-flyout__rotate"
                :class="{ 'is-on': liveRotating }"
                :disabled="state !== 'ready' || !firstEligibleTrack"
                @click="toggleRotation"
              >
                <RefreshCw :size="13" aria-hidden="true" />
                {{ liveRotating ? '停止连播' : '连播试听' }}
              </button>
            </div>
            <button ref="closeRef" type="button" class="music-flyout__close" aria-label="关闭今日歌单" @click="closePanel">
              <X :size="17" />
            </button>
          </header>

          <Transition name="music-toast">
            <p v-if="sheetToast" class="music-daily-toast" role="status" aria-live="polite">{{ sheetToast }}</p>
          </Transition>

          <div v-if="state === 'loading'" class="music-flyout__status" aria-live="polite">
            <RefreshCw class="music-flyout__sync-icon" :size="21" />
            <strong>正在同步今日歌单</strong>
            <span>首次读取可能需要几秒</span>
          </div>

          <div v-else-if="state === 'error'" class="music-flyout__status" role="status">
            <Music2 :size="22" />
            <strong>今日歌单暂时离线</strong>
            <span>登录状态或网络恢复后可以重新尝试</span>
            <button type="button" class="music-flyout__retry" @click="loadDailyMusic">
              <RefreshCw :size="15" />
              重新同步
            </button>
          </div>

          <!-- 歌单滚动交给 PrimeVue 5 的 ScrollArea：自绘细滚动条 + 上下边缘渐进渐隐，
               与全站的「内容溶解」边缘处理同一种画法。外层 grid 的 minmax(0, 1fr) 行
               已经给了滚动区确定高度，这里只需保证它能收缩（min-height: 0）。 -->
          <ScrollArea v-else mask class="music-flyout__area">
            <ScrollAreaViewport>
              <ScrollAreaContent>
                <ol class="music-flyout__list">
            <li
              v-for="(track, index) in dailyDocument?.tracks"
              :key="track.trackId"
              class="music-daily-track"
              :class="{
                'is-active': liveRotating && track.trackId === liveTrackId,
                'is-suspended': liveRotating && livePaused && track.trackId === liveTrackId,
                'is-playable': track.playable || !!getExternalSource(track.trackId),
              }"
              :data-track-id="track.trackId"
              :style="{ '--row-i': index }"
              :title="liveRotating && track.trackId === liveTrackId ? (livePaused ? '点击续播' : '点击暂停') : track.playable ? '点击试听' : getExternalSource(track.trackId) ? '点击试听（B站整曲）' : '在网易云打开'"
              @click="handleTrackActivate(track, $event)"
            >
              <span class="music-daily-track__index" aria-hidden="true">
                <span class="music-daily-track__index-num">{{ String(index + 1).padStart(2, '0') }}</span>
                <Pause v-if="liveRotating && track.trackId === liveTrackId && !livePaused" class="music-daily-track__index-cue" :size="12" />
                <Play v-else class="music-daily-track__index-cue" :size="12" />
              </span>
              <img
                v-if="track.coverUrl"
                class="music-daily-track__cover"
                :src="track.coverUrl"
                :alt="`${track.name} 封面`"
                loading="lazy"
                referrerpolicy="no-referrer"
              />
              <span v-else class="music-daily-track__cover music-daily-track__cover--empty" aria-hidden="true"><Music2 :size="17" /></span>
              <span class="music-daily-track__meta">
                <strong>{{ track.name }}</strong>
                <span>{{ track.artists.join(' / ') }}<template v-if="track.album"> · {{ track.album }}</template></span>
              </span>
              <span
                v-if="liveRotating && track.trackId === liveTrackId"
                class="music-daily-track__availability is-live"
              >{{ livePaused ? '已暂停' : activeBadgeLabel }}</span>
              <span
                v-else-if="getExternalSource(track.trackId)"
                class="music-daily-track__availability is-source"
                title="已匹配到 B 站版本，可整曲试听"
              >B站整首</span>
              <span v-else class="music-daily-track__availability" :class="{ 'is-ready': track.playable }">
                {{ track.playable ? '网易云可用' : '当前不可用' }}
              </span>
              <time class="music-daily-track__duration">{{ formatMusicDuration(track.durationMs) }}</time>
              <a
                class="music-daily-track__external"
                :href="track.externalUrl"
                target="_blank"
                rel="noopener noreferrer"
                :aria-label="`在网易云打开 ${track.name}`"
              >
                <span>网易云打开</span>
                <ExternalLink :size="15" />
              </a>
            </li>
                </ol>
              </ScrollAreaContent>
            </ScrollAreaViewport>
            <ScrollAreaScrollbar orientation="vertical">
              <ScrollAreaHandle />
            </ScrollAreaScrollbar>
          </ScrollArea>

          <footer class="music-flyout__footer">
            <span>歌单来自本机已登录的网易云账号 · B站整首为官方外嵌页面</span>
          </footer>
        </section>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.music-daily-pill { display: inline-flex; min-width: 0; font-family: var(--font-family-ui); }
.music-daily-pill__trigger { display: inline-flex; align-items: center; gap: 9px; min-width: 0; min-height: 44px; padding: 4px 10px 4px 7px; border: 0; border-radius: var(--radius-full); background: transparent; color: var(--text-main); cursor: pointer; font: inherit; text-align: left; }
.music-daily-pill__trigger:hover, .music-daily-pill__trigger:focus-visible, .music-daily-pill__trigger[aria-expanded='true'] { background: color-mix(in srgb, var(--accent) 10%, transparent); }
.music-daily-pill__trigger:focus-visible { outline: 2px solid color-mix(in srgb, var(--accent) 72%, white); outline-offset: 2px; }
/* —— 移动端播放态：胶囊不展开甲板，改在本体上表达 ——
   44px 内只回答一个问题：在放什么（换成当前曲目封面 + 强调色呼吸）。
   放到哪了归常驻甲板，胶囊不越界（见 tests/musicMetadataUi.test.ts）。 */
.music-daily-pill__trigger { position: relative; }
.music-daily-pill__trigger.is-playing .music-daily-pill__icon { border-color: color-mix(in srgb, var(--accent) 56%, transparent); box-shadow: 0 0 10px color-mix(in srgb, var(--accent) 26%, transparent); animation: music-pulse 2.4s ease-in-out infinite; }
.music-daily-pill__icon { display: grid; width: 32px; height: 32px; flex: 0 0 32px; place-items: center; border: 1px solid color-mix(in srgb, var(--accent) 34%, transparent); border-radius: 50%; color: var(--accent); background: color-mix(in srgb, var(--accent) 8%, transparent); transition: box-shadow .3s var(--ease-standard), border-color .3s var(--ease-standard); }
.music-daily-pill__icon-img { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }
.music-daily-pill__icon { position: relative; overflow: hidden; }
.music-daily-pill__trigger.is-loading .music-daily-pill__icon { animation: music-pulse 1.5s ease-in-out infinite; }
.music-daily-pill__trigger.is-error .music-daily-pill__icon { color: var(--text-muted); border-color: var(--border-glass); }
.music-daily-pill__copy { display: grid; min-width: 0; line-height: 1.08; }
.music-daily-pill__eyebrow { color: var(--text-muted); font-size: .61rem; font-weight: 700; letter-spacing: .08em; }
.music-daily-pill__title { max-width: 13em; overflow: hidden; color: var(--text-main); font-size: .78rem; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.music-daily-pill__count { display: grid; min-width: 22px; height: 22px; place-items: center; padding-inline: 5px; border-radius: var(--radius-full); background: var(--bg-glass); color: var(--text-muted); font-family: 'JetBrains Mono', monospace; font-size: .64rem; }
.music-daily-pill--compact .music-daily-pill__title { max-width: 10em; }
.music-daily-pill--compact .music-daily-pill__leader,
.music-daily-pill--compact .music-daily-pill__duration { display: none; }
/* ===== 桥位空闲态填充 ===== */
/* 双岛中桥在空闲时只有小胶囊浮在大片空玻璃里；让胶囊横向撑满桥位，
   富余宽度交给引导线，信息密度与播放态甲板衔接自然 */
.site-topbar__bridge .music-daily-pill,
.site-topbar__bridge .music-daily-pill__trigger-group { width: 100%; }
.site-topbar__bridge .music-daily-pill__trigger { flex: 1 1 auto; padding-inline: 8px 12px; }
.music-daily-pill__leader { flex: 1 1 auto; height: 1px; min-width: 20px; margin-inline: 10px 2px; background: linear-gradient(90deg, color-mix(in srgb, var(--border-glass) 22%, transparent), var(--border-glass) 55%, transparent); }
.music-daily-pill__duration { display: grid; min-width: 34px; height: 22px; place-items: center; padding-inline: 6px; border-radius: var(--radius-full); background: transparent; border: 1px solid var(--border-glass); color: var(--text-muted); font-family: 'JetBrains Mono', monospace; font-size: .64rem; font-variant-numeric: tabular-nums; }
/* 胶囊即入口：主按钮开今日歌单抽屉，侧圆钮开始试听 */
.music-daily-pill__trigger-group { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
.music-daily-pill__act { display: grid; width: 30px; height: 30px; flex: 0 0 30px; place-items: center; border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent); border-radius: 50%; background: color-mix(in srgb, var(--accent) 10%, transparent); color: var(--accent); cursor: pointer; transition: background-color .16s var(--ease-standard), transform .16s var(--ease-standard); }
.music-daily-pill__act:hover:not(:disabled), .music-daily-pill__act:focus-visible:not(:disabled) { background: color-mix(in srgb, var(--accent) 22%, transparent); }
.music-daily-pill__act:active:not(:disabled) { transform: scale(.9); }
.music-daily-pill__act:disabled { opacity: .45; cursor: default; }

/* ===== 迷你黑胶甲板 ===== */
.music-dock { position: relative; display: flex; align-items: center; gap: 9px; width: 100%; min-height: 44px; padding: 4px 4px 4px 6px; color: var(--text-main); transform-origin: left center; }
.music-dock.is-paused .music-dock__meta strong { color: var(--text-muted); }
/* 唱机台座：黑胶 + 刻度环 + 轴心 */
.music-dock__turntable { position: relative; display: grid; place-items: center; width: 40px; height: 40px; flex: 0 0 40px; }
/* 刻度环：conic-gradient 按 --slot-progress 走带，一眼看出本段还剩多少 */
.music-dock__ring { position: absolute; inset: -3px; border-radius: 50%; background: conic-gradient(var(--accent) calc(var(--slot-progress, 0) * 1%), color-mix(in srgb, var(--accent) 18%, transparent) 0); transition: background .3s linear; -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 5px), #000 calc(100% - 4px)); mask: radial-gradient(farthest-side, transparent calc(100% - 5px), #000 calc(100% - 4px)); }
/* 黑胶盘面：重复径向渐变模拟纹路，中心贴封面标签；出声时旋转，暂听冻结 */
.music-dock__vinyl { position: absolute; inset: 1px; border-radius: 50%; overflow: hidden; background: repeating-radial-gradient(circle at 50% 50%, #241e19 0 1.4px, #322a23 1.4px 2.8px); box-shadow: inset 0 0 0 1px #00000042, 0 2px 6px rgba(31, 22, 14, .25); animation: music-vinyl-spin 7s linear infinite; animation-play-state: paused; }
.music-dock:not(.is-paused) .music-dock__vinyl { animation-play-state: running; }
.music-dock__vinyl::after { content: ""; position: absolute; inset: 0; border-radius: 50%; background: linear-gradient(135deg, rgb(255 255 255 / .32) 0%, transparent 38%, transparent 62%, rgb(255 255 255 / .1) 100%); mix-blend-mode: screen; }
.music-dock__vinyl-label { position: absolute; inset: 27%; width: auto; height: auto; border-radius: 50%; object-fit: cover; box-shadow: 0 0 0 1.5px #fff8f140; }
.music-dock__vinyl-fallback { position: absolute; inset: 0; margin: auto; color: #b9a68f; }
.music-dock__spindle { position: absolute; z-index: 1; width: 5px; height: 5px; border-radius: 50%; background: var(--bg-glass-strong, #fff8f1); box-shadow: 0 0 0 1px #00000030; }
/* 重连指示：声源 iframe 加载期间转轴外圈走一段旋转弧，替代"假装已在响" */
.music-dock__tuning { position: absolute; inset: -7px; border-radius: 50%; border: 2px solid transparent; border-top-color: var(--accent); animation: music-tuning-spin .9s linear infinite; }
@keyframes music-tuning-spin { to { transform: rotate(360deg); } }
.music-dock.is-tuning .music-eq i, .is-paused.is-tuning .music-eq i { animation-play-state: paused; opacity: .35; }
.music-dock__meta { display: grid; min-width: 0; flex: 1 1 auto; gap: 1px; text-align: left; }
.music-dock__meta strong { overflow: hidden; font-size: .8rem; text-overflow: ellipsis; white-space: nowrap; transition: color .2s ease; }
.music-dock__meta > span { overflow: hidden; color: var(--text-muted); font-size: .64rem; font-variant-numeric: tabular-nums; text-overflow: ellipsis; white-space: nowrap; }
.music-dock__source-badge { display: inline-block; margin-left: 5px; padding: 1px 6px; border-radius: var(--radius-full); background: var(--bg-glass); color: var(--text-muted); font-size: .58rem; font-style: normal; font-weight: 700; vertical-align: 1px; letter-spacing: .02em; }
.music-dock__source-badge.is-bilibili { background: color-mix(in srgb, #fb7299 15%, transparent); color: #fb7299; }

/* ===== 模拟音律条 ===== */
.music-eq { display: inline-flex; align-items: flex-end; gap: 2px; height: 14px; }
.music-eq i { width: 3px; border-radius: 1px; background: currentColor; transform-origin: bottom; transform: scaleY(.25); animation: music-eq-bounce .8s ease-in-out infinite alternate; }
.music-eq i:nth-child(1) { animation-duration: .62s; }
.music-eq i:nth-child(2) { animation-duration: .94s; animation-delay: -.2s; }
.music-eq i:nth-child(3) { animation-duration: .52s; animation-delay: -.35s; }
.music-eq i:nth-child(4) { animation-duration: 1.08s; animation-delay: -.12s; }
.music-eq i:nth-child(5) { animation-duration: .78s; animation-delay: -.5s; }
@keyframes music-eq-bounce { from { transform: scaleY(.22); } to { transform: scaleY(1); } }
.is-paused .music-eq i { animation-play-state: paused; opacity: .45; }
@keyframes music-vinyl-spin { to { transform: rotate(360deg); } }

.music-mini__controls { display: flex; align-items: center; gap: 2px; margin-left: auto; flex: 0 0 auto; }
.music-mini__btn { display: grid; width: 28px; height: 28px; place-items: center; border: 0; border-radius: 50%; background: transparent; color: var(--text-muted); cursor: pointer; transition: background-color .16s var(--ease-standard), transform .16s var(--ease-standard), color .16s var(--ease-standard); }
.music-mini__btn:hover, .music-mini__btn:focus-visible { background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--accent); }
.music-mini__btn:active { transform: scale(.9); }
.music-mini__btn.is-main { width: 32px; height: 32px; background: var(--accent); color: #17120f; }
.music-mini__btn.is-main:hover, .music-mini__btn.is-main:focus-visible { background: color-mix(in srgb, var(--accent) 82%, #ffffff); color: #17120f; }
.music-mini__btn.is-open { color: var(--accent); background: color-mix(in srgb, var(--accent) 10%, transparent); }
.music-mini__btn.is-open[aria-expanded='true'] { background: color-mix(in srgb, var(--accent) 20%, transparent); }
.music-eq--mini { flex: 0 0 auto; height: 12px; color: var(--accent); }
/* 形变转换：胶囊 ↔ 甲板（同位原地进行） */
.music-dock-enter-active { transition: opacity .17s var(--ease-out-expo), transform .19s var(--ease-out-expo); }
.music-dock-leave-active { transition: opacity .13s var(--ease-standard), transform .13s var(--ease-standard); }
.music-dock-enter-from, .music-dock-leave-to { opacity: 0; transform: scaleX(.92) translateY(-2px); }

/* ===== 右下队列抽屉 ===== */
/* 抽屉容器即卡片本体：固定定位 + 玻璃卡样式合一（此前拆成两层导致内层类
   未挂载，整个面板失去外观与点击能力）。grid 三行：头部/列表/页脚。 */
.music-flyout { position: fixed; right: max(24px, env(safe-area-inset-right, 0px)); bottom: 96px; z-index: calc(var(--z-popover, 1000) + 4); display: grid; grid-template-rows: auto minmax(0, 1fr) auto; width: min(400px, calc(100vw - 48px)); max-height: min(640px, calc(100vh - 140px)); overflow: hidden; transform-origin: bottom right; border: 1px solid var(--scene-shell-border, var(--border-glass)); border-radius: 20px; /* 近乎不透明的浮层表面：此前是在 0.72–0.78 的玻璃令牌上再 color-mix 到 97%，
     实际 α 只有 0.658，底下的正文与幽灵版本号会直接透出来。改用专用令牌，
     桌面端仍靠 backdrop-filter 保留玻璃质感，移动端关掉模糊后也是实心面板。 */
  background: var(--surface-popover-bg, var(--bg-glass-strong)); box-shadow: 0 24px 70px rgba(20, 14, 10, .28); backdrop-filter: blur(18px) saturate(150%); -webkit-backdrop-filter: blur(18px) saturate(150%); color: var(--text-main); }
.music-flyout__header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 16px 16px 13px; border-bottom: 1px solid var(--border-glass); }
.music-flyout__heading { display: grid; min-width: 0; gap: 2px; }
.music-flyout__eyebrow { margin: 0; color: var(--accent); font-family: 'JetBrains Mono', monospace; font-size: .6rem; font-weight: 700; letter-spacing: .13em; }
.music-flyout h2 { margin: 0; font-family: var(--font-family-display-serif); font-size: 1.12rem; }
.music-flyout__summary { margin: 3px 0 0; color: var(--text-muted); font-size: .72rem; }
.music-flyout__rotate { display: inline-flex; align-items: center; gap: 5px; justify-self: start; min-height: 26px; margin-top: 7px; padding: 3px 11px; border: 1px solid color-mix(in srgb, var(--accent) 36%, transparent); border-radius: var(--radius-full); background: transparent; color: var(--accent); cursor: pointer; font-size: .66rem; font-weight: 650; }
.music-flyout__rotate:hover:not(:disabled), .music-flyout__rotate:focus-visible:not(:disabled) { background: color-mix(in srgb, var(--accent) 10%, transparent); }
.music-flyout__rotate.is-on { background: color-mix(in srgb, var(--accent) 14%, transparent); }
.music-flyout__rotate:disabled { opacity: .45; cursor: default; }
.music-flyout__close { display: grid; width: 38px; height: 38px; flex: 0 0 38px; place-items: center; border: 0; border-radius: 50%; background: var(--bg-glass); color: var(--text-muted); cursor: pointer; }
.music-flyout__close:hover, .music-flyout__close:focus-visible { color: var(--text-main); background: color-mix(in srgb, var(--accent) 12%, var(--bg-glass)); }
.music-flyout__status { display: grid; min-height: 200px; place-items: center; align-content: center; gap: 8px; padding: 30px; color: var(--text-muted); text-align: center; }
.music-flyout__status strong { color: var(--text-main); }
.music-flyout__sync-icon { color: var(--accent); animation: music-spin 1.25s linear infinite; }
.music-flyout__retry { display: inline-flex; align-items: center; gap: 7px; min-height: 38px; margin-top: 8px; padding: 6px 14px; border: 1px solid color-mix(in srgb, var(--accent) 36%, transparent); border-radius: var(--radius-full); background: color-mix(in srgb, var(--accent) 9%, transparent); color: var(--text-main); cursor: pointer; font: inherit; }
.music-flyout__area { min-height: 0; /* 滚动交给 ScrollArea：自绘 4px 句柄、上下边缘 24px 渐隐，沿用原有的低调滚动条语言 */
  --p-scrollarea-viewport-padding: 0; --p-scrollarea-scrollbar-size: 4px; --p-scrollarea-handle-background: color-mix(in srgb, var(--text-muted) 42%, transparent); --p-scrollarea-mask-fade-size: 24px; }
.music-flyout__area :deep(.p-scrollarea-viewport) { overscroll-behavior: contain; }
.music-flyout__area :deep(.p-scrollarea-handle) { transition: background var(--transition-fast); }
.music-flyout__area :deep(.p-scrollarea-handle:hover) { background: color-mix(in srgb, var(--accent) 55%, transparent); }
.music-flyout__list { margin: 0; padding: 7px 9px; list-style: none; }
.music-flyout__footer { padding: 9px 16px calc(9px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid var(--border-glass); color: var(--text-muted); font-size: .63rem; }

/* 抽屉出入：从右下角生长收拢 */
.music-sheet-enter-active { transition: opacity .24s var(--ease-out-expo), transform .28s var(--ease-out-expo); }
.music-sheet-leave-active { transition: opacity .16s var(--ease-standard), transform .18s var(--ease-standard); }
.music-sheet-enter-from, .music-sheet-leave-to { opacity: 0; transform: translateY(12px) scale(.96); }

/* 行布局与反馈 */
.music-daily-track { display: grid; grid-template-columns: 24px 40px minmax(0, 1fr) auto 40px auto; align-items: center; gap: 9px; min-height: 56px; padding: 6px 8px; border-radius: 13px; cursor: pointer; }
.music-daily-track:hover { background: color-mix(in srgb, var(--accent) 7%, transparent); }
.music-daily-track__cover { width: 40px; height: 40px; border-radius: 10px; object-fit: cover; background: var(--bg-glass); }
.music-daily-track__cover--empty { display: grid; place-items: center; color: var(--text-muted); }
.music-daily-track__meta { display: grid; min-width: 0; gap: 3px; }
.music-daily-track__meta strong, .music-daily-track__meta > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.music-daily-track__meta strong { font-size: .82rem; }
.music-daily-track__meta > span { color: var(--text-muted); font-size: .7rem; }
.music-daily-track__index { position: relative; display: grid; width: 22px; place-items: center; color: var(--text-muted); font-family: 'JetBrains Mono', monospace; font-size: .66rem; font-variant-numeric: tabular-nums; }
.music-daily-track__duration { color: var(--text-muted); font-family: 'JetBrains Mono', monospace; font-size: .66rem; font-variant-numeric: tabular-nums; }
.music-daily-track__index-cue { position: absolute; color: var(--accent); opacity: 0; transform: translateX(-2px); transition: opacity .16s var(--ease-standard), transform .16s var(--ease-standard); }
.music-daily-track.is-playable:hover .music-daily-track__index-num, .music-daily-track.is-active .music-daily-track__index-num { opacity: 0; }
.music-daily-track.is-playable:hover .music-daily-track__index-cue, .music-daily-track.is-active .music-daily-track__index-cue { opacity: 1; transform: none; }
.music-daily-track.is-active .music-daily-track__index-cue { animation: music-cue 1.1s ease-in-out infinite; }
@keyframes music-cue { 50% { opacity: .45; } }
.music-daily-track.is-active { animation: music-row-flash .55s var(--ease-out-expo); background: color-mix(in srgb, var(--accent) 12%, transparent); box-shadow: inset 2px 0 0 var(--accent); }
@keyframes music-row-flash { 0% { background: color-mix(in srgb, var(--accent) 22%, transparent); } }
/* 暂停中的活动行：封面去饱和 + 索引定格，与甲板"已暂停"徽标同语义 */
.music-daily-track.is-suspended .music-daily-track__cover { filter: grayscale(.45) brightness(.9); }
.music-daily-track.is-suspended .music-daily-track__index-cue { animation: none; opacity: .6; }
/* 列表交错入场：前 13 行逐个浮现，其后统一到位 */
.music-flyout__list .music-daily-track { animation: music-row-in .34s var(--ease-out-expo) backwards; animation-delay: calc(min(var(--row-i, 0), 12) * 26ms); }
@keyframes music-row-in { from { opacity: 0; transform: translateY(7px); } }
.music-daily-track__availability { padding: 4px 7px; border-radius: var(--radius-full); background: var(--bg-glass); color: var(--text-muted); font-size: .62rem; white-space: nowrap; transition: background-color .18s var(--ease-standard), color .18s var(--ease-standard); }
.music-daily-track__availability.is-ready { background: color-mix(in srgb, #3aa66f 12%, transparent); color: color-mix(in srgb, #2d8b5b 86%, var(--text-main)); }
.music-daily-track__availability.is-live { background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); font-weight: 700; }
.music-daily-track__availability.is-source { background: color-mix(in srgb, #fb7299 14%, transparent); color: #fb7299; font-weight: 700; }
.music-daily-track__external { display: inline-flex; align-items: center; gap: 5px; min-height: 36px; padding: 6px 10px; border-radius: var(--radius-full); color: var(--accent); font-size: .68rem; font-weight: 650; text-decoration: none; white-space: nowrap; }
.music-daily-track__external:hover, .music-daily-track__external:focus-visible { background: color-mix(in srgb, var(--accent) 11%, transparent); }
.music-daily-toast { position: absolute; top: 64px; left: 50%; z-index: 2; translate: -50% 0; max-width: min(86%, 340px); overflow: hidden; padding: 7px 14px; border-radius: var(--radius-full); background: #17120ff2; color: #fff8f1; box-shadow: 0 10px 30px rgba(20, 14, 10, .35); font-size: .71rem; white-space: nowrap; text-overflow: ellipsis; pointer-events: none; }
.music-toast-enter-active, .music-toast-leave-active { transition: opacity .22s var(--ease-standard), translate .22s var(--ease-standard); }
.music-toast-enter-from, .music-toast-leave-to { opacity: 0; translate: -50% -6px; }

/* 极窄双岛（<980px）：中桥容不下文字，甲板收成纯控制形态
   （唱盘 + 主控），曲目信息走歌单抽屉；避免歌名挤成 0 宽的怪相 */
@media (max-width: 980px) {
  .music-dock__meta { display: none; }
}

/* 中窄屏（双岛仍可见的 901-1100px）：中桥被两侧岛挤压到最窄，
   收起音律条与次要控制（上一首/结束），保住歌名与主控不被挤出胶囊边缘。
   结束试听仍可从歌单抽屉的"停止连播"触达。 */
@media (max-width: 1100px) {
  .music-eq--mini { display: none; }
  .music-mini__btn.is-prev, .music-mini__btn.is-stop { display: none; }
  .music-mini__controls { gap: 2px; }
  .music-mini__btn { width: 26px; height: 26px; }
  .music-mini__btn.is-main { width: 30px; height: 30px; }
}

@media (max-width: 768px) {
  .music-daily-pill--compact .music-daily-pill__trigger { width: 44px; padding: 0; justify-content: center; }
  .music-daily-pill--compact .music-daily-pill__copy, .music-daily-pill--compact .music-daily-pill__count { display: none; }
  /* 抽屉改为底部上浮面板，锚定在快捷舱上方 */
  .music-flyout { right: 12px; left: 12px; bottom: calc(88px + env(safe-area-inset-bottom, 0px)); width: auto; max-height: min(62vh, 560px); }
  .music-flyout__header { padding: 14px 14px 11px; }
  .music-flyout h2 { font-size: 1.05rem; }
  .music-flyout__list { padding-inline: 6px; }
  .music-daily-track { grid-template-columns: 22px 40px minmax(0, 1fr) 34px; gap: 8px; }
  .music-daily-track__availability, .music-daily-track__duration { display: none; }
  .music-daily-track__external { width: 34px; min-height: 34px; padding: 0; justify-content: center; }
  .music-daily-track__external span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .music-flyout__footer { font-size: .6rem; }
  .music-dock__meta > span { display: none; }
  /* 甲板适配 44px 移动端顶栏：整体收进胶囊上下缘，不再顶破玻璃边 */
  .music-dock { gap: 6px; min-height: 36px; padding: 2px; }
  .music-dock__turntable { width: 30px; height: 30px; flex: 0 0 30px; }
  .music-dock__ring { inset: -2px; }
  .music-dock__tuning { inset: -5px; border-width: 1.5px; }
  .music-dock__meta strong { font-size: .72rem; }
  .music-mini__controls { gap: 1px; margin-left: auto; }
}
@media (prefers-reduced-motion: reduce) {
  .music-daily-pill__trigger.is-loading .music-daily-pill__icon, .music-flyout__sync-icon { animation: none; }
  .music-sheet-enter-active, .music-sheet-leave-active { transition: none; }
  .music-toast-enter-active, .music-toast-leave-active { transition: none; }
  .music-daily-track.is-active .music-daily-track__index-cue { animation: none; }
  .music-flyout__list .music-daily-track { animation: none; }
  .music-daily-track.is-active { animation: none; }
  .music-eq i { animation: none; transform: scaleY(.55); }
  .music-dock__vinyl { animation: none; }
  .music-dock__ring { transition: none; }
  .music-dock__tuning { animation-duration: .01ms; }
}
</style>
