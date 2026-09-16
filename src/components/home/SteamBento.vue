<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';

type SteamStatus = 'loading' | 'playing' | 'online' | 'offline';

interface GameInfo {
  name: string;
  playtime: number; // 分钟
  capsuleUrl: string;
}

interface GameDetails {
  shortDescription: string;
  headerImage: string;
  developers: string[];
  publishers: string[];
  genres: string[];
  releaseDate: string;
  price: string;
}

interface Achievements {
  unlocked: number;
  total: number;
}

interface SteamApiResponse {
  status: 'playing' | 'online' | 'offline';
  gameInfo: GameInfo | null;
  gameDetails: GameDetails | null;
  achievements: Achievements | null;
  lastSeen: string | null;
}

const status = ref<SteamStatus>('loading');
const gameInfo = ref<GameInfo | null>(null);
const gameDetails = ref<GameDetails | null>(null);
const achievements = ref<Achievements | null>(null);
const lastSeen = ref<string>('');
const currentTime = ref('');
const isExpanded = ref(false);
let pollTimer: number | null = null;
let clockTimer: number | null = null;
let kaomojiTimer: number | null = null;
let loadingTimeout: number | null = null;

async function fetchSteamStatus() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch('/api/steam-status', { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: SteamApiResponse = await res.json();
    status.value = data.status;
    gameInfo.value = data.gameInfo;
    gameDetails.value = data.gameDetails;
    achievements.value = data.achievements;
    lastSeen.value = data.lastSeen ?? '';
    refreshKaomoji();
  } catch {
    status.value = 'offline';
    gameInfo.value = null;
    gameDetails.value = null;
    achievements.value = null;
  } finally {
    clearTimeout(timeoutId);
  }
}

function updateClock() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  currentTime.value = `${h}:${m}:${s} CST`;
}

function toggleExpand() {
  if (status.value === 'playing') {
    isExpanded.value = !isExpanded.value;
  }
}

function handleKeydown(event: KeyboardEvent) {
  if ((event.key === 'Enter' || event.key === ' ') && status.value === 'playing') {
    event.preventDefault();
    toggleExpand();
  }
}

// 在线状态随机颜文字
const onlineKaomojis = [
  '( ˘ω˘ )',
  '( ´͈ ᵕ `͈ )',
  '(⌐■_■)',
  '( ¬‿¬)',
  '(´꒳`)´꒳`)',
  '( ͡° ͜ʖ ͡°)',
  '( •̀ ω •́ )✧',
  '(◕ᴗ◕✿)',
  '(￣ω￣)',
  '(⌒‿⌒)',
];

const offlineKaomojis = [
  '( -_- ) . z Z',
  '(￣o￣) . z Z',
  '(－ω－) zzZ',
  '(´～`) zzZ',
  '(︶︹︺)',
];

const randomKaomoji = ref(onlineKaomojis[0]);

function refreshKaomoji() {
  const pool = status.value === 'offline' ? offlineKaomojis : onlineKaomojis;
  randomKaomoji.value = pool[Math.floor(Math.random() * pool.length)];
}

const statusIcon = computed(() => {
  switch (status.value) {
    case 'playing': return '[\u25CF]';
    case 'online': return '[\u25CB]';
    case 'offline': return '[\u2014]';
    default: return '[...]';
  }
});

const statusLabel = computed(() => {
  switch (status.value) {
    case 'playing': return 'PLAYING';
    case 'online': return 'ONLINE';
    case 'offline': return 'OFFLINE';
    default: return 'CONNECTING';
  }
});

const accessibleLabel = computed(() => {
  if (status.value === 'playing' && gameInfo.value) {
    return `Steam 正在游玩 ${gameInfo.value.name}${isExpanded.value ? '，详情已展开' : '，点击展开详情'}`;
  }
  return `Steam ${statusLabel.value.toLowerCase()}`;
});

const playtimeDisplay = computed(() => {
  if (gameInfo.value?.playtime && gameInfo.value.playtime > 0) {
    const hours = (gameInfo.value.playtime / 60).toFixed(1);
    return `PLAYTIME: ${hours} hrs`;
  }
  return '';
});

const achievementsDisplay = computed(() => {
  if (achievements.value && achievements.value.total > 0) {
    return `ACH: ${achievements.value.unlocked}/${achievements.value.total}`;
  }
  return '';
});

const genresDisplay = computed(() => {
  return gameDetails.value?.genres?.join(' / ') || '';
});

const developersDisplay = computed(() => {
  return gameDetails.value?.developers?.join(', ') || '';
});

onMounted(() => {
  updateClock();
  clockTimer = window.setInterval(updateClock, 1000);
  refreshKaomoji();
  fetchSteamStatus();
  pollTimer = window.setInterval(fetchSteamStatus, 60000);
  // 每 30 秒换一个颜文字
  kaomojiTimer = window.setInterval(refreshKaomoji, 30000);
  loadingTimeout = window.setTimeout(() => {
    if (status.value === 'loading') {
      status.value = 'offline';
    }
  }, 5000);
});

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer);
  if (clockTimer) clearInterval(clockTimer);
  if (kaomojiTimer) clearInterval(kaomojiTimer);
  if (loadingTimeout) clearTimeout(loadingTimeout);
});
</script>

<template>
  <div
    class="steam-terminal"
    :class="[`is-${status}`, { 'is-expanded': isExpanded }]"
    :role="status === 'playing' ? 'button' : 'status'"
    :tabindex="status === 'playing' ? 0 : undefined"
    :aria-label="accessibleLabel"
    :aria-expanded="status === 'playing' ? isExpanded : undefined"
    :aria-live="status === 'playing' ? undefined : 'polite'"
    @keydown="handleKeydown"
  >
    <div v-if="status === 'playing' && gameInfo?.capsuleUrl" class="terminal-dynamic-bg" :style="{ backgroundImage: `url(${gameInfo.capsuleUrl})` }"></div>
    <div class="terminal-glass-overlay"></div>
    <div v-if="status === 'playing'" class="terminal-scanline"></div>
    <div class="terminal-glow-bar"></div>

    <!-- 左侧：主信息区（双行） -->
    <div class="terminal-main" :class="{ 'clickable': status === 'playing' }" @click="toggleExpand">
      <!-- 第一行：状态 + 游戏名/颜文字 + 展开箭头 -->
      <div class="terminal-row">
        <span class="terminal-status" :class="`status-${status}`">
          {{ statusIcon }} {{ statusLabel }}
        </span>
        <span v-if="status === 'playing' && gameInfo" class="info-game">&gt; {{ gameInfo.name }}</span>
        <span v-else-if="status === 'online'" class="info-kaomoji">{{ randomKaomoji }}</span>
        <span v-else-if="status === 'offline'" class="info-kaomoji">{{ randomKaomoji }}</span>
        <span v-else class="info-loading">正在连接...</span>
        <span v-if="status === 'playing'" class="terminal-expand-hint">{{ isExpanded ? '▼' : '▶' }}</span>
      </div>
      <!-- 第二行：数据标签 -->
      <div v-if="status === 'playing'" class="terminal-row terminal-row--meta">
        <span v-if="playtimeDisplay" class="info-playtime">{{ playtimeDisplay }}</span>
        <span v-if="achievementsDisplay" class="info-achievements">{{ achievementsDisplay }}</span>
        <span v-if="genresDisplay" class="info-genre">{{ genresDisplay }}</span>
        <span v-if="developersDisplay" class="info-dev">{{ developersDisplay }}</span>
        <span class="terminal-time terminal-time--inline" aria-hidden="true">{{ currentTime }}</span>
      </div>
      <div v-else class="terminal-row terminal-row--meta">
        <span v-if="status === 'online'" class="info-online-msg">随时可以来找我玩</span>
        <span v-else-if="status === 'offline' && lastSeen" class="info-offline-detail">LAST: {{ lastSeen }}</span>
        <span v-else-if="status === 'offline'" class="info-offline-detail">暂时不在</span>
        <span class="terminal-time terminal-time--inline" aria-hidden="true">{{ currentTime }}</span>
      </div>
    </div>

    <!-- 右侧：展开详情面板 -->
    <Transition name="slide-left">
      <div v-if="isExpanded && status === 'playing'" class="terminal-detail-panel">
        <!-- 游戏封面作为背景，渐变遮罩 -->
        <div class="detail-bg" :style="{ backgroundImage: `url(${gameDetails?.headerImage || gameInfo?.capsuleUrl})` }"></div>
        <div class="detail-bg-overlay"></div>
        <div class="detail-content">
          <div class="detail-grid">
            <div v-if="playtimeDisplay && gameInfo" class="detail-cell">
              <span class="detail-key">PLAY</span>
              <span class="detail-val">{{ (gameInfo.playtime / 60).toFixed(1) }}h</span>
            </div>
            <div v-if="achievementsDisplay && achievements" class="detail-cell">
              <span class="detail-key">ACH</span>
              <span class="detail-val">{{ achievements.unlocked }}/{{ achievements.total }}</span>
            </div>
            <div v-if="gameDetails?.price" class="detail-cell">
              <span class="detail-key">PRICE</span>
              <span class="detail-val">{{ gameDetails.price }}</span>
            </div>
            <div v-if="gameDetails?.releaseDate" class="detail-cell">
              <span class="detail-key">REL</span>
              <span class="detail-val">{{ gameDetails.releaseDate }}</span>
            </div>
            <div v-if="genresDisplay" class="detail-cell detail-cell--wide">
              <span class="detail-key">GENRE</span>
              <span class="detail-val">{{ genresDisplay }}</span>
            </div>
            <div v-if="developersDisplay" class="detail-cell detail-cell--wide">
              <span class="detail-key">DEV</span>
              <span class="detail-val">{{ developersDisplay }}</span>
            </div>
          </div>
          <p v-if="gameDetails?.shortDescription" class="detail-desc">
            {{ gameDetails.shortDescription }}
          </p>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.steam-terminal {
  --steam-surface: rgba(239, 248, 252, 0.82);
  --steam-overlay-start: rgba(253, 255, 255, 0.94);
  --steam-overlay-end: rgba(229, 242, 248, 0.88);
  --steam-border: rgba(43, 111, 143, 0.2);
  --steam-text: #233943;
  --steam-muted: rgba(35, 57, 67, 0.72);
  --steam-faint: rgba(35, 57, 67, 0.44);
  --steam-playing: #16753d;
  --steam-online: #006f9e;
  --steam-offline: rgba(35, 57, 67, 0.7);
  /* 脉动下限 0.78 已定，此处再按 AA 反推加深：原 #9b5b00 在脉动最暗帧只有 3.4:1 */
  --steam-loading: #663c00;
  --steam-detail-overlay-start: rgba(248, 253, 255, 0.95);
  --steam-detail-overlay-end: rgba(229, 241, 246, 0.89);
  position: relative;
  border-radius: 10px;
  overflow: hidden;
  font-family: 'JetBrains Mono', 'Cascadia Code', 'Fira Code', monospace;
  font-size: 0.75rem;
  letter-spacing: 0.2px;
  color: var(--steam-text);
  background: var(--steam-surface);
  border: 1px solid var(--steam-border);
  backdrop-filter: blur(16px) saturate(140%);
  -webkit-backdrop-filter: blur(16px) saturate(140%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.72),
    0 6px 18px rgba(48, 96, 116, 0.13);
  transition:
    background 0.44s var(--ease-standard),
    border-color 0.4s ease,
    box-shadow 0.44s ease,
    color 0.4s ease;
  display: flex;
  align-items: stretch;
}

.is-expanded {
  border-color: color-mix(in srgb, var(--steam-playing) 32%, transparent);
}

/* === 动态背景 === */
.terminal-dynamic-bg {
  position: absolute;
  inset: -10px;
  filter: blur(24px) saturate(180%);
  opacity: 0.35;
  z-index: 0;
  transition: opacity 0.8s ease;
}

.terminal-glass-overlay {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(135deg, var(--steam-overlay-start), var(--steam-overlay-end));
  z-index: 1;
  pointer-events: none;
  transition: background 0.44s var(--ease-standard);
}

.terminal-scanline {
  position: absolute;
  inset: 0;
  z-index: 1;
  background: linear-gradient(180deg, transparent 0%, rgba(92, 255, 92, 0.03) 50%, transparent 100%);
  background-size: 100% 5px;
  animation: scanline-move 3s linear infinite;
  pointer-events: none;
}
@keyframes scanline-move {
  0% { background-position: 0 0; }
  100% { background-position: 0 5px; }
}

/* === 底部发光条 === */
.terminal-glow-bar {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 2px;
  z-index: 3;
  transition: background 0.5s ease, opacity 0.5s ease;
}
.is-playing .terminal-glow-bar {
  background: linear-gradient(90deg, transparent, #5cff5c, transparent);
  opacity: 0.7;
  animation: glow-bar-slide 2s ease-in-out infinite;
}
.is-online .terminal-glow-bar {
  background: linear-gradient(90deg, transparent, #00aeff, transparent);
  opacity: 0.5;
  animation: glow-bar-slide 3s ease-in-out infinite;
}
.is-offline .terminal-glow-bar { background: var(--steam-faint); opacity: 0.25; }
.is-loading .terminal-glow-bar { background: var(--steam-loading); opacity: 0.28; }
@keyframes glow-bar-slide {
  0%, 100% { transform: translateX(-30%); }
  50% { transform: translateX(30%); }
}

.is-playing { box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.7), 0 6px 18px rgba(22, 117, 61, 0.12); }
.is-online { box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.7), 0 6px 18px rgba(0, 111, 158, 0.12); }

/* === 左侧主信息区（双行） === */
.terminal-main {
  position: relative;
  z-index: 2;
  flex: 1;
  min-width: 0;
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 2px;
}

.terminal-main.clickable { cursor: pointer; }
.terminal-main.clickable:hover { background: color-mix(in srgb, var(--steam-online) 7%, transparent); }

.terminal-row {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  overflow: hidden;
}

.terminal-row--meta {
  gap: 8px;
  font-size: 0.65rem;
  opacity: 0.8;
}

/* 状态指示器 */
.terminal-status {
  font-weight: 700;
  flex-shrink: 0;
  padding: 2px 5px;
  border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
  border-radius: 6px;
  background: color-mix(in srgb, currentColor 8%, transparent);
  transition: color 0.4s ease, border-color 0.4s ease, background 0.4s ease;
}
.status-playing { color: var(--steam-playing); }
.status-online { color: var(--steam-online); }
.status-offline { color: var(--steam-offline); }
.status-loading { color: var(--steam-loading); animation: loading-pulse 1.5s ease-in-out infinite; }
@keyframes loading-pulse {
  /* 脉动下限不能太低：0.5 时这段文字只有约 2:1，动画一半时间是不可读的 */
  0%, 100% { opacity: 0.78; }
  50% { opacity: 1; }
}

.info-game {
  color: var(--steam-text);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
}
.info-idle { color: rgba(0, 174, 255, 0.7); }
.info-kaomoji {
  color: var(--steam-muted);
  font-size: 0.7rem;
}
.info-online-msg {
  color: color-mix(in srgb, var(--steam-online) 72%, transparent);
  font-size: 0.65rem;
}
.info-offline-detail { color: var(--steam-faint); font-size: 0.65rem; }
.info-loading { color: color-mix(in srgb, var(--steam-loading) 72%, transparent); }
.info-playtime { color: color-mix(in srgb, var(--steam-playing) 78%, transparent); }
.info-achievements { color: #9a6500; }
.info-genre { color: color-mix(in srgb, var(--steam-online) 72%, transparent); }
.info-dev { color: #85519c; }

.terminal-time--inline {
  margin-left: auto;
}

.terminal-expand-hint {
  color: rgba(92, 255, 92, 0.4);
  font-size: 0.55rem;
  margin-left: auto;
  flex-shrink: 0;
}

.terminal-time {
  color: var(--steam-faint);
  font-size: 0.6rem;
  font-variant-numeric: tabular-nums;
}

/* === 右侧展开详情面板 — 图片背景 + 渐变遮罩 === */
.terminal-detail-panel {
  position: relative;
  z-index: 2;
  flex-shrink: 0;
  width: 300px;
  border-left: 1px solid rgba(92, 255, 92, 0.1);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* 游戏封面作为背景 */
.detail-bg {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  z-index: 0;
  filter: saturate(140%);
}

/* 渐变遮罩：左深右浅，保证文字可读 */
.detail-bg-overlay {
  position: absolute;
  inset: 0;
  z-index: 1;
  background:
    radial-gradient(ellipse at 30% 50%, rgba(255, 255, 255, 0.2), transparent 70%),
    linear-gradient(
      135deg,
      var(--steam-detail-overlay-start) 0%,
      var(--steam-detail-overlay-end) 100%
    );
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}

/* 内容叠加在图片上 */
.detail-content {
  position: relative;
  z-index: 2;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.detail-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 3px 8px;
}

.detail-cell {
  display: flex;
  align-items: baseline;
  gap: 4px;
  font-size: 0.6rem;
  line-height: 1.3;
  overflow: hidden;
}

.detail-cell--wide {
  grid-column: 1 / -1;
}

.detail-key {
  color: var(--steam-playing);
  font-weight: 700;
  flex-shrink: 0;
}

.detail-val {
  color: var(--steam-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.detail-desc {
  margin: 0;
  font-size: 0.58rem;
  line-height: 1.4;
  color: var(--steam-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 右侧滑出动画 */
.slide-left-enter-active,
.slide-left-leave-active {
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  overflow: hidden;
}
.slide-left-enter-from,
.slide-left-leave-to {
  opacity: 0;
  width: 0;
  border-left-width: 0;
}
.slide-left-enter-to,
.slide-left-leave-from {
  opacity: 1;
  width: 300px;
}

/* === 移动端 === */
@media (max-width: 768px) {
  .steam-terminal {
    font-size: 0.7rem;
    border-radius: 8px;
    flex-direction: column;
  }

  .terminal-detail-panel {
    width: 100%;
    border-left: none;
    border-top: 1px solid rgba(92, 255, 92, 0.1);
  }

  .slide-left-enter-from,
  .slide-left-leave-to {
    max-height: 0;
    padding-top: 0;
    padding-bottom: 0;
  }

  .slide-left-enter-to,
  .slide-left-leave-from {
    max-height: 300px;
  }

  .terminal-row--meta .info-genre,
  .terminal-row--meta .info-dev {
    display: none;
  }
}

/* === 深色模式 === */
:global([data-theme="dark"] .steam-terminal) {
  --steam-surface: rgba(15, 18, 24, 0.8);
  --steam-overlay-start: rgba(20, 24, 30, 0.9);
  --steam-overlay-end: rgba(28, 32, 40, 0.82);
  --steam-border: rgba(255, 255, 255, 0.07);
  --steam-text: rgba(255, 255, 255, 0.9);
  --steam-muted: rgba(255, 255, 255, 0.7);
  --steam-faint: rgba(255, 255, 255, 0.32);
  --steam-playing: #5cff5c;
  --steam-online: #26b8ff;
  --steam-offline: rgba(255, 255, 255, 0.42);
  --steam-loading: rgba(255, 200, 100, 0.78);
  --steam-detail-overlay-start: rgba(10, 14, 20, 0.94);
  --steam-detail-overlay-end: rgba(10, 14, 20, 0.8);
  box-shadow: 0 0 20px rgba(0, 174, 255, 0.04);
}

:global([data-theme="dark"] .detail-bg-overlay) {
  background:
    radial-gradient(ellipse at 30% 50%, rgba(0, 0, 0, 0.3), transparent 70%),
    linear-gradient(135deg, var(--steam-detail-overlay-start), var(--steam-detail-overlay-end));
}

@media (prefers-reduced-motion: reduce) {
  .steam-terminal,
  .terminal-glass-overlay,
  .terminal-status,
  .terminal-glow-bar {
    transition-duration: 0.01ms !important;
  }

  .terminal-scanline,
  .terminal-glow-bar,
  .status-loading {
    animation: none !important;
  }
}
</style>
