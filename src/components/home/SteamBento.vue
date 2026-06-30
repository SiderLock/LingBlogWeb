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
  fetchSteamStatus();
  pollTimer = window.setInterval(fetchSteamStatus, 60000);
  loadingTimeout = window.setTimeout(() => {
    if (status.value === 'loading') {
      status.value = 'offline';
    }
  }, 5000);
});

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer);
  if (clockTimer) clearInterval(clockTimer);
  if (loadingTimeout) clearTimeout(loadingTimeout);
});
</script>

<template>
  <div class="steam-terminal" :class="[`is-${status}`, { 'is-expanded': isExpanded }]">
    <!-- 游戏中：模糊封面背景 -->
    <div v-if="status === 'playing' && gameInfo?.capsuleUrl" class="terminal-dynamic-bg" :style="{ backgroundImage: `url(${gameInfo.capsuleUrl})` }"></div>

    <!-- 玻璃遮罩 -->
    <div class="terminal-glass-overlay"></div>

    <!-- 游戏中：扫描线 -->
    <div v-if="status === 'playing'" class="terminal-scanline"></div>

    <!-- 底部发光条 -->
    <div class="terminal-glow-bar"></div>

    <!-- 主行内容 -->
    <div class="terminal-content" :class="{ 'clickable': status === 'playing' }" @click="toggleExpand">
      <!-- 左侧：状态指示器 -->
      <span class="terminal-status" :class="`status-${status}`">
        {{ statusIcon }} {{ statusLabel }}
      </span>

      <!-- 中部：状态内容 -->
      <span class="terminal-info">
        <template v-if="status === 'playing' && gameInfo">
          <span class="info-separator">|</span>
          <span class="info-game">&gt; {{ gameInfo.name }}</span>
          <span v-if="playtimeDisplay" class="info-playtime">{{ playtimeDisplay }}</span>
          <span v-if="achievementsDisplay" class="info-achievements">{{ achievementsDisplay }}</span>
        </template>
        <template v-else-if="status === 'online'">
          <span class="info-separator">|</span>
          <span class="info-idle">&gt; 等待启动...</span>
        </template>
        <template v-else-if="status === 'offline'">
          <span class="info-separator">|</span>
          <span class="info-offline-detail" v-if="lastSeen">LAST SEEN: {{ lastSeen }}</span>
          <span class="info-offline-detail" v-else>( -_- ) . z Z</span>
        </template>
        <template v-else>
          <span class="info-separator">|</span>
          <span class="info-loading">正在连接 Steam...</span>
        </template>
      </span>

      <!-- 展开提示（仅游戏中显示） -->
      <span v-if="status === 'playing'" class="terminal-expand-hint">
        {{ isExpanded ? '▼' : '▶' }}
      </span>

      <!-- 右侧：时间戳 -->
      <span class="terminal-time">{{ currentTime }}</span>
    </div>

    <!-- 展开面板：游戏详情 -->
    <Transition name="expand">
      <div v-if="isExpanded && status === 'playing'" class="terminal-detail-panel">
        <div class="detail-header">
          <img v-if="gameDetails?.headerImage || gameInfo?.capsuleUrl" :src="gameDetails?.headerImage || gameInfo?.capsuleUrl" :alt="gameInfo?.name" class="detail-header-img" />
          <div class="detail-meta">
            <div v-if="playtimeDisplay && gameInfo" class="detail-row">
              <span class="detail-label">PLAYTIME</span>
              <span class="detail-value">{{ (gameInfo.playtime / 60).toFixed(1) }} hrs</span>
            </div>
            <div v-if="achievementsDisplay && achievements" class="detail-row">
              <span class="detail-label">ACHIEVEMENTS</span>
              <span class="detail-value">{{ achievements.unlocked }} / {{ achievements.total }}</span>
            </div>
            <div v-if="genresDisplay" class="detail-row">
              <span class="detail-label">GENRE</span>
              <span class="detail-value">{{ genresDisplay }}</span>
            </div>
            <div v-if="developersDisplay" class="detail-row">
              <span class="detail-label">DEV</span>
              <span class="detail-value">{{ developersDisplay }}</span>
            </div>
            <div v-if="gameDetails?.releaseDate" class="detail-row">
              <span class="detail-label">RELEASE</span>
              <span class="detail-value">{{ gameDetails.releaseDate }}</span>
            </div>
            <div v-if="gameDetails?.price" class="detail-row">
              <span class="detail-label">PRICE</span>
              <span class="detail-value">{{ gameDetails.price }}</span>
            </div>
          </div>
        </div>
        <p v-if="gameDetails?.shortDescription" class="detail-description">
          {{ gameDetails.shortDescription }}
        </p>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.steam-terminal {
  position: relative;
  width: 100%;
  border-radius: 12px;
  overflow: hidden;
  font-family: 'JetBrains Mono', 'Cascadia Code', 'Fira Code', monospace;
  font-size: 0.8rem;
  letter-spacing: 0.3px;
  background: rgba(20, 24, 30, 0.75);
  border: 1px solid rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(16px) saturate(140%);
  -webkit-backdrop-filter: blur(16px) saturate(140%);
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}

.is-expanded {
  border-color: rgba(92, 255, 92, 0.15);
}

/* === 动态背景 === */
.terminal-dynamic-bg {
  position: absolute;
  inset: -10px;
  filter: blur(24px) saturate(180%);
  opacity: 0.4;
  z-index: 0;
  transition: opacity 0.8s ease;
}

.terminal-glass-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, rgba(20, 24, 30, 0.85), rgba(28, 32, 40, 0.75));
  z-index: 1;
}

/* === 扫描线 === */
.terminal-scanline {
  position: absolute;
  inset: 0;
  z-index: 1;
  background: linear-gradient(180deg, transparent 0%, rgba(92, 255, 92, 0.04) 50%, transparent 100%);
  background-size: 100% 6px;
  animation: scanline-move 3s linear infinite;
  pointer-events: none;
}
@keyframes scanline-move {
  0% { background-position: 0 0; }
  100% { background-position: 0 6px; }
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
.is-offline .terminal-glow-bar {
  background: rgba(255, 255, 255, 0.1);
  opacity: 0.3;
}
.is-loading .terminal-glow-bar {
  background: rgba(255, 200, 100, 0.2);
  opacity: 0.4;
}
@keyframes glow-bar-slide {
  0%, 100% { transform: translateX(-30%); }
  50% { transform: translateX(30%); }
}

/* === 状态发光 === */
.is-playing { box-shadow: 0 0 24px rgba(92, 255, 92, 0.06); }
.is-online { box-shadow: 0 0 24px rgba(0, 174, 255, 0.05); }

/* === 主行内容 === */
.terminal-content {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  height: 44px;
  padding: 0 16px;
  gap: 10px;
  white-space: nowrap;
  overflow: hidden;
}

.terminal-content.clickable {
  cursor: pointer;
}
.terminal-content.clickable:hover {
  background: rgba(255, 255, 255, 0.03);
}

/* 状态指示器 */
.terminal-status {
  font-weight: 700;
  text-transform: uppercase;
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

/* 信息块 */
.terminal-info {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
}
.info-separator {
  color: rgba(255, 255, 255, 0.15);
  flex-shrink: 0;
}
.info-game {
  color: rgba(255, 255, 255, 0.9);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
}
.info-playtime {
  color: rgba(92, 255, 92, 0.6);
  font-size: 0.72rem;
  flex-shrink: 0;
}
.info-achievements {
  color: rgba(255, 200, 100, 0.6);
  font-size: 0.72rem;
  flex-shrink: 0;
}
.info-idle {
  color: rgba(0, 174, 255, 0.7);
}
.info-offline-detail {
  color: rgba(255, 255, 255, 0.3);
  font-size: 0.72rem;
}
.info-loading {
  color: rgba(255, 200, 100, 0.5);
}

/* 展开提示 */
.terminal-expand-hint {
  color: rgba(92, 255, 92, 0.4);
  font-size: 0.6rem;
  flex-shrink: 0;
  transition: transform 0.3s ease;
}

/* 时间戳 */
.terminal-time {
  color: rgba(255, 255, 255, 0.25);
  font-size: 0.7rem;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

/* === 展开面板：游戏详情 === */
.terminal-detail-panel {
  position: relative;
  z-index: 2;
  border-top: 1px solid rgba(92, 255, 92, 0.1);
  padding: 14px 16px;
  background: rgba(10, 14, 20, 0.6);
}

.detail-header {
  display: flex;
  gap: 12px;
  margin-bottom: 10px;
}

.detail-header-img {
  width: 184px;
  height: 69px;
  object-fit: cover;
  border-radius: 6px;
  flex-shrink: 0;
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.detail-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
  min-width: 0;
}

.detail-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 0.7rem;
  line-height: 1.4;
}

.detail-label {
  color: rgba(92, 255, 92, 0.5);
  font-weight: 700;
  flex-shrink: 0;
  min-width: 60px;
}

.detail-value {
  color: rgba(255, 255, 255, 0.7);
  overflow: hidden;
  text-overflow: ellipsis;
}

.detail-description {
  margin: 0;
  font-size: 0.72rem;
  line-height: 1.6;
  color: rgba(255, 255, 255, 0.5);
  font-family: 'JetBrains Mono', 'Cascadia Code', monospace;
}

/* 展开动画 */
.expand-enter-active,
.expand-leave-active {
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  overflow: hidden;
}
.expand-enter-from,
.expand-leave-to {
  opacity: 0;
  max-height: 0;
  padding-top: 0;
  padding-bottom: 0;
}
.expand-enter-to,
.expand-leave-from {
  opacity: 1;
  max-height: 300px;
}

/* === 移动端 === */
@media (max-width: 768px) {
  .terminal-content {
    height: 40px;
    padding: 0 12px;
    gap: 8px;
  }

  .steam-terminal {
    font-size: 0.7rem;
    border-radius: 10px;
  }

  .terminal-time {
    font-size: 0.62rem;
  }

  .info-playtime {
    display: none;
  }

  .info-achievements {
    display: none;
  }

  .terminal-expand-hint {
    display: none;
  }

  .detail-header {
    flex-direction: column;
  }

  .detail-header-img {
    width: 100%;
    height: auto;
    aspect-ratio: 16/3;
  }
}

/* === 深色模式 === */
:global([data-theme="dark"]) .steam-terminal {
  background: rgba(15, 18, 24, 0.8);
  border-color: rgba(255, 255, 255, 0.06);
}
</style>
