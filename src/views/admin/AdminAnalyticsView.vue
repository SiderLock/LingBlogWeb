<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import Card from 'primevue/card';
import DataTable from 'primevue/datatable';
import type { DataTablePageEvent } from 'primevue/datatable';
import Column from 'primevue/column';
import Skeleton from 'primevue/skeleton';
import { api } from '../../services/api';
import type { AnalyticsStats, VisitorsResponse } from '../../types/models';

const stats = ref<AnalyticsStats | null>(null);
const visitors = ref<VisitorsResponse | null>(null);
const loading = ref(true);
const visitorsLoading = ref(false);
const statsError = ref('');
const visitorsError = ref('');
const currentPage = ref(1);
const rowsPerPage = ref(20);

// 时间范围筛选（服务端按 startDate 过滤）
type RangeKey = 'today' | '7d' | '30d' | 'all';
const rangeOptions: { key: RangeKey; label: string }[] = [
  { key: 'today', label: '今日' },
  { key: '7d', label: '近 7 天' },
  { key: '30d', label: '近 30 天' },
  { key: 'all', label: '全部' },
];
const activeRange = ref<RangeKey>('30d');
const searchQuery = ref('');

function rangeStart(range: RangeKey): string | undefined {
  if (range === 'all') return undefined;
  const now = new Date();
  if (range === 'today') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return start.toISOString();
  }
  const start = new Date(now);
  start.setDate(start.getDate() - (range === '7d' ? 7 : 30));
  return start.toISOString();
}

// 把 UA 归纳成「浏览器 · 系统」的短标签，完整 UA 放在 title 提示里
function describeUserAgent(ua: string): string {
  const agent = ua || '';
  const browser = /edg\//i.test(agent) ? 'Edge'
    : /opr\/|opera/i.test(agent) ? 'Opera'
    : /firefox\//i.test(agent) ? 'Firefox'
    : /chrome\/|crios\//i.test(agent) ? 'Chrome'
    : /safari\//i.test(agent) ? 'Safari'
    : /powershell/i.test(agent) ? 'PowerShell'
    : /curl/i.test(agent) ? 'curl'
    : /wget/i.test(agent) ? 'Wget'
    : /python|urllib/i.test(agent) ? 'Python'
    : /bot|crawler|spider/i.test(agent) ? '爬虫'
    : '其他';
  const os = /windows/i.test(agent) ? 'Windows'
    : /android/i.test(agent) ? 'Android'
    : /iphone|ipad|ipod/i.test(agent) ? 'iOS'
    : /mac os x|macintosh/i.test(agent) ? 'macOS'
    : /linux/i.test(agent) ? 'Linux'
    : '';
  return os ? `${browser} · ${os}` : browser;
}

function describeReferer(referer: string): string {
  if (!referer || referer === 'Direct') return '直达';
  try {
    return new URL(referer).host;
  } catch {
    return referer;
  }
}

// 计算地区分布数据（用于简单柱状图）
const regionData = computed(() => {
  if (!stats.value?.byRegion) return [];
  return Object.entries(stats.value.byRegion)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([region, count]) => ({
      region,
      count,
      percentage: stats.value?.summary.totalVisits ? (count / stats.value.summary.totalVisits * 100).toFixed(1) : 0,
    }));
});

// 计算国家分布数据
const countryData = computed(() => {
  if (!stats.value?.byCountry) return [];
  return Object.entries(stats.value.byCountry)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([country, count]) => ({
      country,
      count,
      percentage: stats.value?.summary.totalVisits ? (count / stats.value.summary.totalVisits * 100).toFixed(1) : 0,
    }));
});

const topPages = computed(() => stats.value?.topPages ?? []);
const maxPageVisits = computed(() => Math.max(1, ...topPages.value.map((item) => item.visits)));
const pageVisitsTotal = computed(() => topPages.value.reduce((sum, item) => sum + item.visits, 0) || 1);

const colors = [
  '#f59e42',
  '#ff8a80',
  '#ce93d8',
  '#81d4fa',
  '#e67e22',
  '#f06292',
  '#9575cd',
  '#ff9800',
  '#aed581',
  '#ffb74d',
];

let statsRequest: AbortController | undefined;
let visitorsRequest: AbortController | undefined;
let visitorsGeneration = 0;
let searchTimer: number | undefined;

async function loadStats() {
  statsRequest?.abort();
  const request = new AbortController();
  statsRequest = request;
  try {
    loading.value = true;
    statsError.value = '';
    const response = await api.fetchAnalyticsStats(request.signal);
    if (!request.signal.aborted) stats.value = response;
  } catch {
    if (!request.signal.aborted) statsError.value = '加载统计数据失败，请重试';
  } finally {
    if (!request.signal.aborted) loading.value = false;
  }
}

async function loadVisitors(page = 1) {
  window.clearTimeout(searchTimer);
  visitorsRequest?.abort();
  const generation = ++visitorsGeneration;
  const request = new AbortController();
  visitorsRequest = request;
  currentPage.value = page;
  try {
    visitorsLoading.value = true;
    visitorsError.value = '';
    const response = await api.fetchVisitors({
      page,
      limit: rowsPerPage.value,
      startDate: rangeStart(activeRange.value),
      q: searchQuery.value.trim() || undefined,
    }, request.signal);
    if (generation === visitorsGeneration && !request.signal.aborted) visitors.value = response;
  } catch {
    if (generation === visitorsGeneration && !request.signal.aborted) {
      visitors.value = null;
      visitorsError.value = '加载访客记录失败，请重试';
    }
  } finally {
    if (generation === visitorsGeneration && !request.signal.aborted) visitorsLoading.value = false;
  }
}

function onPageChange(event: DataTablePageEvent) {
  rowsPerPage.value = event.rows;
  void loadVisitors(event.page + 1);
}

watch(searchQuery, () => {
  window.clearTimeout(searchTimer);
  visitorsRequest?.abort();
  visitorsGeneration += 1;
  visitorsLoading.value = true;
  searchTimer = window.setTimeout(() => { void loadVisitors(1); }, 350);
});

watch(activeRange, () => { void loadVisitors(1); });

function formatDate(date: string) {
  return new Date(date).toLocaleString('zh-CN');
}

function refreshAll() {
  void loadStats();
  void loadVisitors(currentPage.value);
}

onMounted(() => {
  loadStats();
  loadVisitors();
  window.addEventListener('admin-topbar-refresh', refreshAll);
});

onBeforeUnmount(() => {
  window.removeEventListener('admin-topbar-refresh', refreshAll);
  window.clearTimeout(searchTimer);
  statsRequest?.abort();
  visitorsRequest?.abort();
  visitorsGeneration += 1;
});
</script>

<template>
  <div class="analytics-view">
    <h1 class="analytics-view__title">访客统计</h1>
    <div v-if="statsError" class="analytics-view__error" role="alert">{{ statsError }} <button type="button" @click="loadStats">重试</button></div>

    <!-- 概览卡片 -->
    <div class="analytics-view__summary">
      <Card v-if="loading" class="summary-card">
        <template #content>
          <Skeleton height="80px" />
        </template>
      </Card>
      <template v-else-if="stats">
        <Card class="summary-card">
          <template #content>
            <div class="summary-card__icon">📊</div>
            <div class="summary-card__value">{{ stats?.summary.cumulativeVisits ?? stats?.summary.totalVisits ?? 0 }}</div>
            <div class="summary-card__label">总访问量</div>
          </template>
        </Card>
        <Card class="summary-card">
          <template #content>
            <div class="summary-card__icon">👥</div>
            <div class="summary-card__value">{{ stats?.summary.uniqueVisitors || 0 }}</div>
            <div class="summary-card__label">独立访客（近 30 天）</div>
          </template>
        </Card>
        <Card class="summary-card">
          <template #content>
            <div class="summary-card__icon">📈</div>
            <div class="summary-card__value">{{ stats?.summary.last30Days || 0 }}</div>
            <div class="summary-card__label">最近30天</div>
          </template>
        </Card>
      </template>
    </div>

    <!-- 图表 -->
    <div class="analytics-view__charts">
      <Card class="chart-card">
        <template #title>地区分布 Top 10</template>
        <template #content>
          <div v-if="!loading && regionData.length" class="bar-chart">
            <div
              v-for="(item, index) in regionData"
              :key="item.region"
              class="bar-chart__item"
            >
              <div class="bar-chart__label">{{ item.region }}</div>
              <div class="bar-chart__bar-wrapper">
                <div
                  class="bar-chart__bar"
                  :style="{
                    width: `${item.percentage}%`,
                    backgroundColor: colors[index % colors.length]
                  }"
                >
                  <span class="bar-chart__value">{{ item.count }}</span>
                </div>
              </div>
              <div class="bar-chart__percentage">{{ item.percentage }}%</div>
            </div>
          </div>
          <p v-else-if="!loading" class="bar-chart__empty">暂无数据</p>
          <Skeleton v-else height="400px" />
        </template>
      </Card>

      <Card class="chart-card">
        <template #title>国家分布 Top 10</template>
        <template #content>
          <div v-if="!loading && countryData.length" class="bar-chart">
            <div
              v-for="(item, index) in countryData"
              :key="item.country"
              class="bar-chart__item"
            >
              <div class="bar-chart__label">{{ item.country }}</div>
              <div class="bar-chart__bar-wrapper">
                <div
                  class="bar-chart__bar"
                  :style="{
                    width: `${item.percentage}%`,
                    backgroundColor: colors[index % colors.length]
                  }"
                >
                  <span class="bar-chart__value">{{ item.count }}</span>
                </div>
              </div>
              <div class="bar-chart__percentage">{{ item.percentage }}%</div>
            </div>
          </div>
          <p v-else-if="!loading" class="bar-chart__empty">暂无数据</p>
          <Skeleton v-else height="400px" />
        </template>
      </Card>

      <Card class="chart-card analytics-view__pages-card">
        <template #title>热门页面 Top 10</template>
        <template #content>
          <div v-if="!loading && topPages.length" class="bar-chart">
            <div
              v-for="(item, index) in topPages"
              :key="item.path"
              class="bar-chart__item"
            >
              <div class="bar-chart__label" :title="item.path">{{ item.path }}</div>
              <div class="bar-chart__bar-wrapper">
                <div
                  class="bar-chart__bar"
                  :style="{
                    width: `${(item.visits / maxPageVisits * 100).toFixed(1)}%`,
                    backgroundColor: colors[index % colors.length]
                  }"
                >
                  <span class="bar-chart__value">{{ item.visits }}</span>
                </div>
              </div>
              <div class="bar-chart__percentage">{{ (item.visits / pageVisitsTotal * 100).toFixed(1) }}%</div>
            </div>
          </div>
          <p v-else-if="!loading" class="bar-chart__empty">暂无数据</p>
          <Skeleton v-else height="400px" />
        </template>
      </Card>
    </div>

    <!-- 访客记录表格 -->
    <Card class="visitors-card">
      <template #title>访客记录</template>
      <template #content>
        <div class="visitors-card__filters">
          <div class="visitors-card__ranges" role="group" aria-label="时间范围">
            <button
              v-for="range in rangeOptions"
              :key="range.key"
              type="button"
              class="visitors-card__range"
              :class="{ 'visitors-card__range--active': activeRange === range.key }"
              @click="activeRange = range.key"
            >{{ range.label }}</button>
          </div>
          <input
            v-model="searchQuery"
            class="visitors-card__search"
            type="search"
            placeholder="搜索 IP / 页面 / 来源 / UA…"
            aria-label="搜索访客记录"
          />
        </div>
        <div v-if="visitorsError" class="analytics-view__error" role="alert">{{ visitorsError }} <button type="button" @click="loadVisitors(currentPage)">重试</button></div>
        <div class="visitors-card__table">
          <DataTable
            :value="visitors?.records || []"
            :loading="visitorsLoading"
            striped-rows
            paginator
            lazy
            :first="(currentPage - 1) * rowsPerPage"
            :rows="rowsPerPage"
            :rows-per-page-options="[20, 50, 100]"
            :total-records="visitors?.total || 0"
            @page="onPageChange"
          >
            <template #empty>{{ visitorsError ? '访客记录尚未载入' : '当前时间范围和搜索条件下没有访客记录' }}</template>
            <Column field="timestamp" header="时间" style="width: 170px">
              <template #body="{ data }">
                {{ formatDate(data.timestamp) }}
              </template>
            </Column>
            <Column field="path" header="访问页面" style="min-width: 160px" />
            <Column field="geo.country" header="国家" style="width: 110px" />
            <Column field="geo.region" header="地区" style="width: 110px" />
            <Column field="geo.city" header="城市" style="width: 110px" />
            <Column field="ip" header="IP" style="width: 140px" />
            <Column field="referer" header="来源" style="width: 130px">
              <template #body="{ data }">
                <span :title="data.referer">{{ describeReferer(data.referer) }}</span>
              </template>
            </Column>
            <Column field="userAgent" header="环境" style="min-width: 130px">
              <template #body="{ data }">
                <span :title="data.userAgent">{{ describeUserAgent(data.userAgent) }}</span>
              </template>
            </Column>
          </DataTable>
        </div>
      </template>
    </Card>
  </div>
</template>

<style scoped>
.analytics-view {
  max-width: var(--container-2xl);
  margin: 0 auto;
  padding: 82px var(--spacing-2xl) var(--spacing-2xl);
}

.analytics-view__title {
  font-size: var(--font-size-4xl);
  font-weight: var(--font-weight-bold);
  margin-bottom: var(--spacing-2xl);
  background: var(--gradient-secondary);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.analytics-view__error {
  padding: var(--spacing-lg);
  background: rgba(var(--color-danger-rgb, 239, 68, 68), 0.1);
  color: var(--color-danger, #ff5252);
  border-radius: var(--radius-md);
  margin-bottom: var(--spacing-xl);
}

.analytics-view__summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: var(--spacing-xl);
  margin-bottom: var(--spacing-2xl);
}

.summary-card {
  text-align: center;
  transition: transform 0.3s ease, box-shadow 0.3s ease;
}

.summary-card:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow-lg);
}

.summary-card__icon {
  font-size: 3rem;
  margin-bottom: var(--spacing-md);
}

.summary-card__value {
  font-size: var(--font-size-4xl);
  font-weight: var(--font-weight-bold);
  color: var(--color-primary);
  margin-bottom: var(--spacing-sm);
}

.summary-card__label {
  font-size: var(--font-size-lg);
  color: var(--color-text-secondary);
}

.analytics-view__charts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 400px), 1fr));
  gap: var(--spacing-xl);
  margin-bottom: var(--spacing-2xl);
}

.chart-card {
  min-width: 0;
}

.bar-chart {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
}

.bar-chart__empty {
  margin: 0;
  padding: var(--spacing-xl) 0;
  text-align: center;
  color: var(--color-text-secondary);
}

.bar-chart__item {
  display: grid;
  grid-template-columns: 120px 1fr 60px;
  gap: var(--spacing-md);
  align-items: center;
}

.bar-chart__label {
  font-weight: var(--font-weight-medium);
  color: var(--color-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bar-chart__bar-wrapper {
  position: relative;
  height: 32px;
  background: rgba(var(--color-primary-rgb), 0.1);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.bar-chart__bar {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding-right: var(--spacing-sm);
  border-radius: var(--radius-md);
  transition: width 0.6s cubic-bezier(0.4, 0, 0.2, 1);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.bar-chart__value {
  color: white;
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-sm);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
}

.bar-chart__percentage {
  text-align: right;
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
}

.visitors-card {
  margin-bottom: var(--spacing-xl);
}

.visitors-card__filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-md);
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--spacing-lg);
}

.visitors-card__ranges {
  display: inline-flex;
  gap: 6px;
  padding: 4px;
  border: 1px solid var(--border-glass, rgba(255, 255, 255, 0.2));
  border-radius: 999px;
}

.visitors-card__range {
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--color-text-secondary);
  font: inherit;
  font-size: var(--font-size-sm);
  padding: 5px 14px;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
}

.visitors-card__range--active {
  background: var(--color-primary, #f59e42);
  color: #fff;
}

.visitors-card__search {
  min-width: 0;
  flex: 1 1 220px;
  max-width: 320px;
  border: 1px solid var(--border-glass, rgba(255, 255, 255, 0.2));
  border-radius: 999px;
  background: color-mix(in srgb, var(--bg-glass-strong, #fff) 76%, transparent);
  color: var(--color-text-primary);
  font: inherit;
  font-size: var(--font-size-sm);
  padding: 8px 16px;
}

.visitors-card__table {
  overflow-x: auto;
}

.visitors-card__table :deep(.p-datatable-table) {
  min-width: 1080px;
}

@media (max-width: 768px) {
  .analytics-view {
    /* 顶距让过移动端固定后台顶栏（8px + 44px + 安全区） */
    padding: calc(64px + env(safe-area-inset-top, 0px)) var(--spacing-md) calc(var(--spacing-2xl) + env(safe-area-inset-bottom, 0px));
  }

  .analytics-view__title {
    font-size: var(--font-size-2xl);
    margin-bottom: var(--spacing-lg);
  }

  .analytics-view__charts {
    grid-template-columns: 1fr;
  }

  .chart-card {
    min-height: 0;
  }

  .bar-chart__item {
    grid-template-columns: 80px 1fr 50px;
  }

  .visitors-card__search {
    max-width: none;
  }

  .visitors-card__ranges { flex-wrap: wrap; }
  .visitors-card__range { padding-inline: 9px; }
  .analytics-view__summary { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .summary-card :deep(.p-card-body) { padding: 12px 6px; }
  .summary-card__icon { font-size: 1.4rem; margin-bottom: 8px; }
  .summary-card__value { font-size: 1.5rem; }
  .summary-card__label { font-size: .75rem; }
}

/* 深色模式适配 */
[data-theme="dark"] .analytics-view__error,
.dark-theme .analytics-view__error {
  background: rgba(255, 138, 128, 0.15);
  color: #ff8a80;
}

[data-theme="dark"] .bar-chart__bar-wrapper,
.dark-theme .bar-chart__bar-wrapper {
  background: rgba(var(--color-primary-rgb), 0.15);
}

[data-theme="dark"] .bar-chart__label,
.dark-theme .bar-chart__label {
  color: var(--color-text-primary);
}

[data-theme="dark"] .bar-chart__percentage,
.dark-theme .bar-chart__percentage {
  color: var(--color-text-secondary);
}
</style>
