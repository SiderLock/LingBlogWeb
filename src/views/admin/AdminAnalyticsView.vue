<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import Card from 'primevue/card';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Skeleton from 'primevue/skeleton';
import { api } from '../../services/api';
import type { AnalyticsStats, VisitorsResponse } from '../../types/models';

const stats = ref<AnalyticsStats | null>(null);
const visitors = ref<VisitorsResponse | null>(null);
const loading = ref(true);
const error = ref('');
const currentPage = ref(1);
const rowsPerPage = ref(20);

// 计算地区分布数据（用于简单柱状图）
const regionData = computed(() => {
  if (!stats.value?.byRegion) return [];
  return Object.entries(stats.value.byRegion)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([region, count]) => ({
      region,
      count,
      percentage: stats.value ? (count / stats.value.summary.totalVisits * 100).toFixed(1) : 0,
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
      percentage: stats.value ? (count / stats.value.summary.totalVisits * 100).toFixed(1) : 0,
    }));
});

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

async function loadStats() {
  try {
    loading.value = true;
    error.value = '';
    stats.value = await api.fetchAnalyticsStats();
  } catch (err: any) {
    error.value = err.message || '加载统计数据失败';
  } finally {
    loading.value = false;
  }
}

async function loadVisitors(page = 1) {
  try {
    visitors.value = await api.fetchVisitors({
      page,
      limit: rowsPerPage.value,
    });
    currentPage.value = page;
  } catch (err: any) {
    error.value = err.message || '加载访客记录失败';
  }
}

function onPageChange(event: any) {
  loadVisitors(event.page + 1);
}

function formatDate(date: string) {
  return new Date(date).toLocaleString('zh-CN');
}

onMounted(() => {
  loadStats();
  loadVisitors();
  window.addEventListener('admin-topbar-refresh', loadStats);
});

onBeforeUnmount(() => {
  window.removeEventListener('admin-topbar-refresh', loadStats);
});
</script>

<template>
  <div class="analytics-view">
    <h1 class="analytics-view__title">访客统计</h1>
    <p v-if="error" class="analytics-view__error">{{ error }}</p>
    
    <!-- 概览卡片 -->
    <div class="analytics-view__summary">
      <Card v-if="loading" class="summary-card">
        <template #content>
          <Skeleton height="80px" />
        </template>
      </Card>
      <template v-else>
        <Card class="summary-card">
          <template #content>
            <div class="summary-card__icon">📊</div>
            <div class="summary-card__value">{{ stats?.summary.totalVisits || 0 }}</div>
            <div class="summary-card__label">总访问量</div>
          </template>
        </Card>
        <Card class="summary-card">
          <template #content>
            <div class="summary-card__icon">👥</div>
            <div class="summary-card__value">{{ stats?.summary.uniqueVisitors || 0 }}</div>
            <div class="summary-card__label">独立访客</div>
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
          <div v-if="!loading" class="bar-chart">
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
          <Skeleton v-else height="400px" />
        </template>
      </Card>
      
      <Card class="chart-card">
        <template #title>国家分布 Top 10</template>
        <template #content>
          <div v-if="!loading" class="bar-chart">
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
          <Skeleton v-else height="400px" />
        </template>
      </Card>
    </div>
    
    <!-- 访客记录表格 -->
    <Card class="visitors-card">
      <template #title>访客记录</template>
      <template #content>
        <DataTable 
          :value="visitors?.records || []" 
          :loading="loading"
          striped-rows
          paginator
          :rows="rowsPerPage"
          :total-records="visitors?.total || 0"
          @page="onPageChange"
        >
          <Column field="timestamp" header="时间" style="width: 180px">
            <template #body="{ data }">
              {{ formatDate(data.timestamp) }}
            </template>
          </Column>
          <Column field="path" header="访问页面" />
          <Column field="geo.country" header="国家" style="width: 120px" />
          <Column field="geo.region" header="地区" style="width: 120px" />
          <Column field="geo.city" header="城市" style="width: 120px" />
          <Column field="ip" header="IP" style="width: 140px" />
        </DataTable>
      </template>
    </Card>
  </div>
</template>

<style scoped>
.analytics-view {
  max-width: var(--container-2xl);
  margin: 0 auto;
  padding: var(--spacing-2xl);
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
  grid-template-columns: repeat(auto-fit, minmax(400px, 1fr));
  gap: var(--spacing-xl);
  margin-bottom: var(--spacing-2xl);
}

.chart-card {
  min-height: 450px;
}

.bar-chart {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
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

@media (max-width: 768px) {
  .analytics-view {
    padding: var(--spacing-lg);
  }

  .analytics-view__charts {
    grid-template-columns: 1fr;
  }

  .chart-card {
    min-height: 350px;
  }

  .bar-chart__item {
    grid-template-columns: 80px 1fr 50px;
  }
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
