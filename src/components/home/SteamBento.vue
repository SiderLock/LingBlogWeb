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
  <div class="steam-terminal" :class="[`is-${status}`, { 'is-expanded': isExpanded }]">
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
        <span class="terminal-time terminal-time--inline">{{ currentTime }}</span>
      </div>
      <div v-else class="terminal-row terminal-row--meta">
        <span v-if="status === 'online'" class="info-online-msg">随时可以来找我玩</span>
        <span v-else-if="status === 'offline' && lastSeen" class="info-offline-detail">LAST: {{ lastSeen }}</span>
        <span v-else-if="status === 'offline'" class="info-offline-detail">暂时不在</span>
        <span class="terminal-time terminal-time--inline">{{ currentTime }}</span>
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
  position: relative;
  border-radius: 10px;
  overflow: hidden;
  font-family: 'JetBrains Mono', 'Cascadia Code', 'Fira Code', monospace;
  font-size: 0.75rem;
  letter-spacing: 0.2px;
  background: rgba(20, 24, 30, 0.75);
  border: 1px solid rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(16px) saturate(140%);
  -webkit-backdrop-filter: blur(16px) saturate(140%);
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
  display: flex;
  align-items: stretch;
}

.is-expanded {
  border-color: rgba(92, 255, 92, 0.15);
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
  background: linear-gradient(135deg, rgba(20, 24, 30, 0.88), rgba(28, 32, 40, 0.78));
  z-index: 1;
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
.is-offline .terminal-glow-bar { background: rgba(255, 255, 255, 0.1); opacity: 0.3; }
.is-loading .terminal-glow-bar { background: rgba(255, 200, 100, 0.2); opacity: 0.4; }
@keyframes glow-bar-slide {
  0%, 100% { transform: translateX(-30%); }
  50% { transform: translateX(30%); }
}

.is-playing { box-shadow: 0 0 20px rgba(92, 255, 92, 0.05); }
.is-online { box-shadow: 0 0 20px rgba(0, 174, 255, 0.04); }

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
.terminal-main.clickable:hover { background: rgba(255, 255, 255, 0.03); }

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
  transition: color 0.4s ease;
}
.status-playing { color: #5cff5c; }
.status-online { color: #00aeff; }
.status-offline { color: rgba(255, 255, 255, 0.35); }
.status-loading { color: rgba(255, 200, 100, 0.7); animation: loading-pulse 1.5s ease-in-out infinite; }
@keyframes loading-pulse {
  0%, 100% { opacity: 0.5; }
  50% { opacity: 1; }
}

.info-game {
  color: rgba(255, 255, 255, 0.9);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
}
.info-idle { color: rgba(0, 174, 255, 0.7); }
.info-kaomoji {
  color: rgba(255, 255, 255, 0.7);
  font-size: 0.7rem;
}
.info-online-msg {
  color: rgba(0, 174, 255, 0.5);
  font-size: 0.65rem;
}
.info-offline-detail { color: rgba(255, 255, 255, 0.3); font-size: 0.65rem; }
.info-loading { color: rgba(255, 200, 100, 0.5); }
.info-playtime { color: rgba(92, 255, 92, 0.6); }
.info-achievements { color: rgba(255, 200, 100, 0.6); }
.info-genre { color: rgba(129, 212, 250, 0.5); }
.info-dev { color: rgba(206, 147, 216, 0.5); }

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
  color: rgba(255, 255, 255, 0.2);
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
    radial-gradient(ellipse at 30% 50%, rgba(0, 0, 0, 0.3), transparent 70%),
    linear-gradient(
      135deg,
      rgba(10, 14, 20, 0.94) 0%,
      rgba(10, 14, 20, 0.82) 50%,
      rgba(10, 14, 20, 0.78) 100%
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
  color: rgba(92, 255, 92, 0.6);
  font-weight: 700;
  flex-shrink: 0;
}

.detail-val {
  color: rgba(255, 255, 255, 0.85);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.detail-desc {
  margin: 0;
  font-size: 0.58rem;
  line-height: 1.4;
  color: rgba(255, 255, 255, 0.6);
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
:global([data-theme="dark"]) .steam-terminal {
  background: rgba(15, 18, 24, 0.8);
  border-color: rgba(255, 255, 255, 0.06);
}
</style>
