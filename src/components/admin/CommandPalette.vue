<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, nextTick, watch } from 'vue';
import { useRouter } from 'vue-router';
import { storeToRefs } from 'pinia';
import { useAppStore } from '../../stores/app';
import AppIcon from '../common/AppIcon.vue';
import { useViewTransition } from '../../composables/useViewTransition';

const router = useRouter();
const appStore = useAppStore();
const { posts } = storeToRefs(appStore);
const { navigateWithTransition } = useViewTransition(router);

const isOpen = ref(false);
const query = ref('');
const selectedIndex = ref(0);
const inputRef = ref<HTMLInputElement | null>(null);

// 命令项定义
interface CommandItem {
  id: string;
  label: string;
  description?: string;
  icon: string;
  action: () => void;
  keywords: string[];
}

// 静态命令
const staticCommands: CommandItem[] = [
  {
    id: 'dashboard',
    label: '控制台',
    description: '返回管理后台首页',
    icon: 'layout-dashboard',
    action: () => void navigateWithTransition({ name: 'AdminDashboard', query: { tab: 'home' } }),
    keywords: ['dashboard', '控制台', '首页', 'home'],
  },
  {
    id: 'analytics',
    label: '访客分析',
    description: '查看访问统计数据',
    icon: 'bar-chart-3',
    action: () => void navigateWithTransition({ name: 'AdminAnalytics' }),
    keywords: ['analytics', '分析', '统计', '访客'],
  },
  {
    id: 'new-post',
    label: '新建文章',
    description: '创建一篇新的博客文章',
    icon: 'file-plus',
    action: () => void navigateWithTransition({ name: 'AdminBlogNew' }),
    keywords: ['new', '新建', '文章', '博客', 'create', 'post'],
  },
  {
    id: 'view-site',
    label: '查看站点',
    description: '在新标签页打开前台首页',
    icon: 'external-link',
    action: () => window.open('/', '_blank'),
    keywords: ['view', '查看', '站点', '首页', 'site'],
  },
  {
    id: 'profile',
    label: '个人资料',
    description: '编辑个人资料与联系方式',
    icon: 'users',
    action: () => void navigateWithTransition({ name: 'AdminDashboard', query: { tab: 'profile' } }),
    keywords: ['profile', '个人', '联系人'],
  },
  {
    id: 'friends',
    label: '友链管理',
    description: '编辑个人主页的友链列表',
    icon: 'link',
    action: () => void navigateWithTransition({ name: 'AdminDashboard', query: { tab: 'profile' } }),
    keywords: ['friends', '友链', 'links', '关系'],
  },
  {
    id: 'page-copy',
    label: '页面文案',
    description: '编辑关于我、博客、友链和编年史文案',
    icon: 'type',
    action: () => void navigateWithTransition({ name: 'AdminPageCopy' }),
    keywords: ['copy', '文案', '页面', 'about', 'chronicle'],
  },
];

// 动态命令：博客文章
const blogCommands = computed<CommandItem[]>(() =>
  (posts.value || []).map((post) => ({
    id: `post-${post.slug}`,
    label: post.title,
    description: post.published ? '已发布' : '草稿',
    icon: 'file-text',
    action: () => void navigateWithTransition({ name: 'AdminBlogEdit', params: { slug: post.slug } }),
    keywords: [post.title.toLowerCase(), post.slug, ...post.tags],
  }))
);

// 合并所有命令
const allCommands = computed(() => [...staticCommands, ...blogCommands.value]);

// 模糊搜索
const filteredCommands = computed(() => {
  const q = query.value.toLowerCase().trim();
  if (!q) return allCommands.value;

  return allCommands.value.filter((cmd) => {
    const searchable = [cmd.label, cmd.description || '', ...cmd.keywords].join(' ').toLowerCase();
    return q.split('').every((char) => searchable.includes(char));
  });
});

// 键盘导航
function onKeydown(e: KeyboardEvent) {
  if (!isOpen.value) return;

  switch (e.key) {
    case 'ArrowDown':
      e.preventDefault();
      selectedIndex.value = (selectedIndex.value + 1) % filteredCommands.value.length;
      break;
    case 'ArrowUp':
      e.preventDefault();
      selectedIndex.value = (selectedIndex.value - 1 + filteredCommands.value.length) % filteredCommands.value.length;
      break;
    case 'Enter':
      e.preventDefault();
      executeSelected();
      break;
    case 'Escape':
      e.preventDefault();
      close();
      break;
  }
}

function executeSelected() {
  const cmd = filteredCommands.value[selectedIndex.value];
  if (cmd) {
    close();
    cmd.action();
  }
}

function executeCommand(cmd: CommandItem) {
  close();
  cmd.action();
}

function open() {
  isOpen.value = true;
  query.value = '';
  selectedIndex.value = 0;
  nextTick(() => inputRef.value?.focus());
}

function close() {
  isOpen.value = false;
  query.value = '';
}

// 全局快捷键监听
function handleGlobalKeydown(e: KeyboardEvent) {
  // Cmd/Ctrl + K 打开
  if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
    e.preventDefault();
    if (isOpen.value) close();
    else open();
  }
}

onMounted(() => {
  document.addEventListener('keydown', handleGlobalKeydown);
});

onUnmounted(() => {
  document.removeEventListener('keydown', handleGlobalKeydown);
});

// 搜索词变化时重置选中索引
watch(query, () => {
  selectedIndex.value = 0;
});
</script>

<template>
  <Teleport to="body">
    <Transition name="palette">
      <div v-if="isOpen" class="command-palette-overlay" @click.self="close">
        <div class="command-palette" @keydown="onKeydown">
          <!-- 搜索框 -->
          <div class="command-palette__header">
            <AppIcon name="search" :size="18" class="command-palette__search-icon" />
            <input
              ref="inputRef"
              v-model="query"
              class="command-palette__input"
              placeholder="搜索文章、页面或操作..."
              autocomplete="off"
              spellcheck="false"
            />
            <kbd class="command-palette__kbd">ESC</kbd>
          </div>

          <!-- 结果列表 -->
          <ul class="command-palette__list" role="listbox">
            <li
              v-for="(cmd, index) in filteredCommands"
              :key="cmd.id"
              class="command-palette__item"
              :class="{ 'command-palette__item--selected': index === selectedIndex }"
              role="option"
              :aria-selected="index === selectedIndex"
              @click="executeCommand(cmd)"
              @mouseenter="selectedIndex = index"
            >
              <AppIcon :name="cmd.icon" :size="16" class="command-palette__item-icon" />
              <div class="command-palette__item-text">
                <span class="command-palette__item-label">{{ cmd.label }}</span>
                <span v-if="cmd.description" class="command-palette__item-desc">{{ cmd.description }}</span>
              </div>
              <span v-if="index === selectedIndex" class="command-palette__item-hint">
                <kbd>↵</kbd>
              </span>
            </li>

            <li v-if="filteredCommands.length === 0" class="command-palette__empty">
              没有匹配的结果
            </li>
          </ul>

          <!-- 底部提示 -->
          <div class="command-palette__footer">
            <span><kbd>↑</kbd><kbd>↓</kbd> 导航</span>
            <span><kbd>↵</kbd> 执行</span>
            <span><kbd>ESC</kbd> 关闭</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* 遮罩 */
.command-palette-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: rgba(0, 0, 0, 0.4);
  backdrop-filter: blur(4px);
  display: flex;
  justify-content: center;
  padding-top: 20vh;
}

/* 主面板 */
.command-palette {
  width: min(560px, calc(100vw - 32px));
  max-height: 420px;
  background: var(--color-bg-primary);
  border: 1px solid var(--color-border-light);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-xl), 0 0 0 1px rgba(0, 0, 0, 0.05);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* 搜索框区域 */
.command-palette__header {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  padding: var(--spacing-md) var(--spacing-lg);
  border-bottom: 1px solid var(--color-border-light);
}

.command-palette__search-icon {
  color: var(--text-muted);
  flex-shrink: 0;
}

.command-palette__input {
  flex: 1;
  border: none;
  outline: none;
  background: transparent;
  font-size: var(--font-size-base);
  color: var(--text-main);
  font-family: var(--font-family);
}

.command-palette__input::placeholder {
  color: var(--text-dim);
}

.command-palette__kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 4px;
  font-size: 11px;
  font-family: var(--font-family-mono);
  color: var(--text-muted);
  background: var(--color-bg-secondary);
  border: 1px solid var(--color-border-light);
  border-radius: 4px;
  flex-shrink: 0;
}

/* 结果列表 */
.command-palette__list {
  list-style: none;
  margin: 0;
  padding: var(--spacing-xs);
  overflow-y: auto;
  flex: 1;
}

.command-palette__item {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  padding: var(--spacing-sm) var(--spacing-md);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: background var(--transition-fast);
}

.command-palette__item--selected {
  background: rgba(var(--color-primary-rgb), 0.08);
}

.command-palette__item-icon {
  color: var(--text-muted);
  flex-shrink: 0;
}

.command-palette__item--selected .command-palette__item-icon {
  color: var(--color-primary);
}

.command-palette__item-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.command-palette__item-label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--text-main);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.command-palette__item-desc {
  font-size: var(--font-size-xs);
  color: var(--text-muted);
}

.command-palette__item-hint {
  flex-shrink: 0;
}

.command-palette__item-hint kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 4px;
  font-size: 10px;
  font-family: var(--font-family-mono);
  color: var(--color-primary);
  background: rgba(var(--color-primary-rgb), 0.1);
  border: 1px solid rgba(var(--color-primary-rgb), 0.2);
  border-radius: 4px;
}

/* 空状态 */
.command-palette__empty {
  padding: var(--spacing-2xl) var(--spacing-lg);
  text-align: center;
  color: var(--text-muted);
  font-size: var(--font-size-sm);
}

/* 底部提示 */
.command-palette__footer {
  display: flex;
  gap: var(--spacing-lg);
  padding: var(--spacing-sm) var(--spacing-lg);
  border-top: 1px solid var(--color-border-light);
  font-size: var(--font-size-xs);
  color: var(--text-dim);
}

.command-palette__footer kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 3px;
  margin: 0 2px;
  font-size: 10px;
  font-family: var(--font-family-mono);
  color: var(--text-muted);
  background: var(--color-bg-secondary);
  border: 1px solid var(--color-border-light);
  border-radius: 3px;
}

/* 入场/退场动画 */
.palette-enter-active {
  transition: opacity 0.15s ease;
}

.palette-leave-active {
  transition: opacity 0.1s ease;
}

.palette-enter-from,
.palette-leave-to {
  opacity: 0;
}

.palette-enter-active .command-palette {
  transition: transform 0.15s var(--ease-out-expo);
}

.palette-enter-from .command-palette {
  transform: translateY(-8px) scale(0.98);
}

/* 深色模式 */
:global([data-theme="dark"]) .command-palette {
  background: var(--color-bg-secondary);
  border-color: var(--color-border-medium);
  box-shadow: var(--shadow-xl), 0 0 0 1px rgba(255, 255, 255, 0.05);
}
</style>
