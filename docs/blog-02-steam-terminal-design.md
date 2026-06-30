# Steam 实时状态终端条：从 API 对接到前端交互的完整实践

> 如何把 Steam Web API 的数据做成一个终端风格的实时状态条，放在首页 Hero 区域。

## 需求起点

我想在首页放一个实时显示我 Steam 状态的组件。不是简单的「在线/离线」灯泡，而是要有终端感、有数据密度、能展开看详情。

最终效果是一个 560px 宽的终端条：

```
收起状态：
┌──────────────────────────────────────────────┐
│ [●] PLAYING  > 雀魂麻将(MahjongSoul)    ▶  │
│ PLAYTIME: 0h  ACH: 12/30  休闲/免费  Yostar │
└──────────────────────────────────────────────┘

展开状态（右侧滑出详情面板，游戏封面做背景）：
┌────────────────────┬─────────────────────┐
│ [●] PLAYING  > 雀魂  │░░░ 游戏封面背景 ░░░│
│ PLAYTIME ACH ...    │░ PLAY 47.2h ACH 12 ░│
│                    │░ GENRE 休闲  DEV ...░│
│                    │░ 描述文字...        ░│
└────────────────────┴─────────────────────┘
```

## 后端：三个 Steam API 的组合

整个功能依赖三个 Steam API，各有不同的限制和缓存策略：

### 1. GetPlayerSummaries — 基础状态

```
GET https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?key={key}&steamids={id}
```

返回 `personastate`（0-6）、`gameextrainfo`（游戏名）、`gameid`（App ID）、`lastlogoff`。

**缓存**：60 秒。这是主数据源，每次请求都先查缓存。

**关键逻辑**：
```javascript
const isOnline = player.personastate > 0;
const gameName = player.gameextrainfo || '';
const isPlaying = !!gameName && !isHiddenGame;
```

`gameextrainfo` 只在 Steam 隐私设置「游戏详情」为公开时才返回。这是最常踩的坑——启动了游戏但 API 返回空。

### 2. GetOwnedGames — 真实游戏时长

```
GET https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key={key}&steamid={id}
```

返回所有已拥有游戏的 `playtime_forever`（分钟）。

**缓存**：5 分钟。游戏列表不常变，可以缓存久一些。

**坑**：通过第三方平台（如雀魂的 Chrome 版）启动的游戏，Steam 不计入游戏时长。所以雀魂的 playtime 永远是 0。

### 3. GetUserStatsForGame — 成就进度

```
GET https://api.steampowered.com/ISteamUserStats/GetUserStatsForGame/v2/?key={key}&steamid={id}&appid={appId}
```

返回成就列表，每个成就有 `achieved: 0|1`。

**缓存**：5 分钟。

**限制**：部分游戏没有成就系统，API 会返回 403。需要 try-catch 降级为 null。

### 4. Steam Store API — 游戏详情（无需 Key）

```
GET https://store.steampowered.com/api/appdetails?appids={appId}&l=schinese
```

返回游戏描述、类型、开发商、发售日期、价格。

**坑**：这个 API 对数据中心 IP 经常返回 `success: false`。解决方案是加 SteamSpy API 作为 fallback：

```javascript
const [storeResp, spyResp] = await Promise.all([
  fetch(`https://store.steampowered.com/api/appdetails?appids=${appId}&l=schinese`, {
    headers: { 'User-Agent': 'Mozilla/5.0 ...' },
  }).catch(() => null),
  fetch(`https://steamspy.com/api.php?request=appdetails&appid=${appId}`, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
  }).catch(() => null),
]);
```

两个请求并行发出，Store API 失败时用 SteamSpy 补充。

## 并行获取 + Promise.all

游戏中状态需要三个 API 同时请求，用 `Promise.all` 并行：

```javascript
const [playtimeMinutes, gameDetails, achievements] = await Promise.all([
  fetchGamePlaytime(apiKey, steamId, gameId),
  fetchGameDetails(gameId),
  fetchGameAchievements(apiKey, steamId, gameId),
]);
```

三个请求并行，总耗时 = 最慢的那个，而不是三者之和。

## 前端：终端条设计

### 四态状态机

```typescript
type SteamStatus = 'loading' | 'playing' | 'online' | 'offline';
```

- `loading`：首次加载，显示 `[...] CONNECTING`，5 秒超时降级为 offline
- `playing`：显示游戏名 + 时长 + 成就，可展开
- `online`：显示随机颜文字 + 提示语
- `offline`：显示睡觉颜文字 + last seen

### Loading 超时兜底

Steam API 可能很慢，前端不能永久卡在 loading：

```javascript
loadingTimeout = window.setTimeout(() => {
  if (status.value === 'loading') {
    status.value = 'offline';
  }
}, 5000);
```

### Fetch 超时兜底

后端请求也可能 hang 住，用 `AbortController`：

```javascript
const controller = new AbortController();
const timeoutId = setTimeout(() => controller.abort(), 8000);
try {
  const res = await fetch('/api/steam-status', { signal: controller.signal });
  // ...
} finally {
  clearTimeout(timeoutId);
}
```

### 随机颜文字

在线和离线状态都有颜文字池，每 30 秒轮换：

```javascript
const onlineKaomojis = [
  '( ˘ω˘ )', '(⌐■_■)', '( ͡° ͜ʖ ͡°)', '( •̀ ω •́ )✧',
  '(◕ᴗ◕✿)', '(￣ω￣)', '(⌒‿⌒)',
];
```

### 左右展开布局

收起时是纯左侧双行，点击后右侧 280px 面板滑出：

```css
.terminal-detail-panel {
  width: 300px;
  border-left: 1px solid rgba(92, 255, 92, 0.1);
  overflow: hidden;
}

.slide-left-enter-from {
  width: 0;
  opacity: 0;
}
.slide-left-enter-to {
  width: 300px;
  opacity: 1;
}
```

### 游戏封面做背景

展开面板不用独立的 `<img>`，而是把封面图作为整个面板的背景 + 渐变遮罩：

```css
.detail-bg {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
}

.detail-bg-overlay {
  background: linear-gradient(
    135deg,
    rgba(10, 14, 20, 0.92) 0%,
    rgba(10, 14, 20, 0.55) 100%
  );
}
```

左侧深（保证文字可读），右侧浅（透出游戏封面的色彩）。

## 踩过的坑

| 坑 | 原因 | 解决方案 |
|---|---|---|
| playtime 永远为 0 | GetPlayerSummaries 不返回总时长 | 加 GetOwnedGames 接口 |
| 启动游戏但显示 online | Steam 隐私设置「游戏详情」非公开 | 日志提示 + 用户手动改隐私 |
| Store API 返回空 | 数据中心 IP 被 Steam 限制 | SteamSpy API fallback |
| 前端永久卡 loading | API 超时但前端无兜底 | 5 秒 loading 超时 + 8 秒 fetch 超时 |
| debug 端点泄露 API Key | `/api/steam-debug` 暴露 key 前 8 位 | 移除该端点 |

## 总结

一个看似简单的「显示 Steam 状态」功能，涉及 4 个外部 API、多层缓存、并行请求、IP 限制 fallback、前端状态机、展开动画。关键经验：

1. **永远给外部 API 请求加超时和 fallback**
2. **缓存分层**——状态 60 秒、游戏列表 5 分钟、详情 10 分钟
3. **前端要有自己的 loading 超时**——不能依赖后端一定快速返回
4. **数据中心 IP 会被 Steam Store API 限制**——准备好替代数据源
