<script setup lang="ts">
import { computed } from 'vue';
import { ArrowLeft, BarChart3, ExternalLink, FileText, RefreshCw, Save, X } from '@lucide/vue';
import { useRoute, useRouter } from 'vue-router';
import { resolveAdminTopBarModel } from '../../utils/topBar';
import { useSceneStore } from '../../stores/scene';
import { ADMIN_WORKSPACE_NAV, type AdminWorkspaceNavItem } from '../../utils/adminWorkspace';
import AppIcon from '../common/AppIcon.vue';
import { useAuthStore } from '../../stores/auth';
import { useViewTransition } from '../../composables/useViewTransition';
import { useAdminEditorStore } from '../../stores/adminEditor';

const route = useRoute();
const router = useRouter();
const sceneStore = useSceneStore();
const authStore = useAuthStore();
const editorState = useAdminEditorStore();
const { navigateWithTransition } = useViewTransition(router);
const model = computed(() => resolveAdminTopBarModel({ path: route.path, name: String(route.name ?? ''), meta: route.meta }));
const scenePhase = computed(() => sceneStore.transitionPhase);
const workspaceNav = ADMIN_WORKSPACE_NAV;

function isActive(item: AdminWorkspaceNavItem): boolean {
  if (item.id === 'page-copy') return route.name === 'AdminPageCopy';
  if (item.id === 'timeline') return route.name === 'AdminTimeline';
  if (item.id === 'analytics') return route.name === 'AdminAnalytics';
  if (item.id === 'home' || item.id === 'profile' || item.id === 'blog') {
    return route.name === 'AdminDashboard' && (String(route.query.tab ?? 'home') === item.id);
  }
  return false;
}

function go(item: AdminWorkspaceNavItem) {
  if (item.id === 'logout') {
    void logout();
    return;
  }
  if (item.to) void navigateWithTransition(item.to);
}

async function logout() {
  const failure = await router.push({ name: 'AdminLogin' });
  if (!failure) await authStore.logout().catch(() => undefined);
}

function back(tab: 'home' | 'blog' = 'home') {
  void navigateWithTransition({ name: 'AdminDashboard', query: { tab } });
}

function dispatch(name: 'admin-topbar-save' | 'admin-topbar-cancel' | 'admin-topbar-refresh') {
  window.dispatchEvent(new CustomEvent(name));
}
</script>

<template>
  <header class="admin-topbar" data-scene-mode="admin" :data-scene-phase="scenePhase">
    <nav class="admin-topbar__surface" aria-label="内容工作台导航">
      <div class="admin-topbar__identity">
        <button type="button" class="admin-topbar__brand" aria-label="返回内容工作台" @click="void navigateWithTransition({ name: 'AdminDashboard', query: { tab: 'home' } })">
          <span class="admin-topbar__mark" aria-hidden="true">✦</span>
          <span>内容工作台</span>
        </button>
        <span class="admin-topbar__crumbs" aria-label="当前位置">
          <template v-for="(crumb, index) in model.breadcrumb" :key="`${crumb}-${index}`">
            <span v-if="index" aria-hidden="true">/</span>
            <span>{{ crumb }}</span>
          </template>
        </span>
      </div>

      <div v-if="model.kind === 'dashboard' || model.kind === 'copy' || model.kind === 'timeline'" class="admin-topbar__links">
        <button
          v-for="item in workspaceNav"
          :key="item.id"
          type="button"
          class="admin-topbar__link"
          :class="{ 'is-active': isActive(item) }"
          :aria-current="isActive(item) ? 'page' : undefined"
          :aria-label="item.label"
          @click="go(item)"
        >
          <AppIcon :name="item.icon" :size="15" aria-hidden="true" />
          <span>{{ item.label }}</span>
        </button>
      </div>

      <div class="admin-topbar__context">
        <template v-if="model.kind === 'editor'">
          <button type="button" class="admin-topbar__action" aria-label="返回博客管理" @click="back('blog')"><ArrowLeft :size="15" aria-hidden="true" />返回</button>
          <span class="admin-topbar__title" :title="model.title"><FileText :size="15" aria-hidden="true" />{{ model.title }}</span>
          <span class="admin-topbar__autosave" role="status">{{ editorState.status }}</span>
          <button type="button" class="admin-topbar__action admin-topbar__action--quiet" aria-label="取消编辑" :disabled="editorState.saving" @click="dispatch('admin-topbar-cancel')"><X :size="15" aria-hidden="true" />取消</button>
          <button type="button" class="admin-topbar__action admin-topbar__action--primary" aria-label="保存文章" :disabled="!editorState.ready || editorState.saving" :aria-busy="editorState.saving" @click="dispatch('admin-topbar-save')"><Save :size="15" aria-hidden="true" />{{ editorState.saving ? '保存中…' : '保存' }}</button>
        </template>
        <template v-else-if="model.kind === 'analytics'">
          <span class="admin-topbar__title"><BarChart3 :size="15" aria-hidden="true" />{{ model.title }}</span>
          <span class="admin-topbar__autosave" role="status">数据实时读取</span>
          <button type="button" class="admin-topbar__action" aria-label="返回主页内容" @click="back('home')"><ArrowLeft :size="15" aria-hidden="true" />返回</button>
          <button type="button" class="admin-topbar__action admin-topbar__action--primary" aria-label="刷新访客统计" @click="dispatch('admin-topbar-refresh')"><RefreshCw :size="15" aria-hidden="true" />刷新</button>
        </template>
        <template v-else-if="model.kind === 'timeline'">
          <span class="admin-topbar__status" role="status">Git 事实只读 · 编辑字段可保存</span>
          <button type="button" class="admin-topbar__action" aria-label="返回主页内容" @click="back('home')"><ArrowLeft :size="15" aria-hidden="true" />返回</button>
        </template>
        <template v-else>
          <span class="admin-topbar__status" role="status">文件化内容管理</span>
          <button type="button" class="admin-topbar__action" aria-label="查看公开网站" @click="void navigateWithTransition('/')"><ExternalLink :size="15" aria-hidden="true" />查看网站</button>
        </template>
      </div>
    </nav>
  </header>
</template>

<style scoped>
.admin-topbar { --admin-topbar-height: 50px; position: relative; z-index: var(--z-fixed); pointer-events: none; font-family: var(--font-family-ui); }
.admin-topbar__surface { position: fixed; inset: 12px 16px auto; z-index: var(--z-fixed); display: flex; align-items: center; gap: 18px; height: var(--admin-topbar-height); padding: 4px 10px 4px 14px; border: 1px solid var(--scene-shell-border, var(--border-glass)); border-radius: 15px; background: color-mix(in srgb, var(--scene-shell-surface-strong, var(--bg-glass-strong)) 92%, transparent); box-shadow: var(--scene-shell-shadow, var(--shadow-glass)); -webkit-backdrop-filter: blur(18px) saturate(135%); backdrop-filter: blur(18px) saturate(135%); pointer-events: auto; overflow: hidden; }
.admin-topbar__identity, .admin-topbar__context, .admin-topbar__links { display: flex; align-items: center; min-width: 0; }
.admin-topbar__identity { gap: 14px; }
.admin-topbar__brand, .admin-topbar__link, .admin-topbar__action { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 44px; min-height: 44px; padding: 0 9px; border: 0; border-radius: 9px; background: transparent; color: var(--text-muted); cursor: pointer; font: inherit; font-size: .78rem; white-space: nowrap; }
.admin-topbar__brand { gap: 7px; color: var(--text-main); font-family: var(--font-family-display-serif); font-weight: 700; }
.admin-topbar__mark { color: var(--accent); }
.admin-topbar__crumbs { display: inline-flex; gap: 7px; color: var(--text-muted); font-size: .72rem; white-space: nowrap; }
.admin-topbar__links { flex: 1 1 auto; min-width: 0; gap: 3px; padding-left: 6px; border-left: 1px solid var(--border-glass); overflow-x: auto; scrollbar-width: none; }
.admin-topbar__links::-webkit-scrollbar { display: none; }
.admin-topbar__link { flex: 0 0 auto; }
.admin-topbar__link:hover, .admin-topbar__link:focus-visible, .admin-topbar__link.is-active, .admin-topbar__action:hover, .admin-topbar__action:focus-visible { color: var(--text-main); background: var(--bg-glass); }
.admin-topbar__context { gap: 7px; margin-left: auto; }
.admin-topbar__title { display: inline-flex; align-items: center; gap: 6px; max-width: 18rem; overflow: hidden; color: var(--text-main); font-size: .8rem; text-overflow: ellipsis; white-space: nowrap; }
.admin-topbar__autosave, .admin-topbar__status { color: var(--text-muted); font-size: .68rem; white-space: nowrap; }
.admin-topbar__autosave::before { content: ''; display: inline-block; width: 6px; height: 6px; margin-right: 5px; border-radius: 50%; background: #6aa879; }
.admin-topbar__action--primary { color: var(--text-main); background: color-mix(in srgb, var(--accent) 16%, transparent); }
.admin-topbar__action:disabled { opacity: .5; cursor: not-allowed; }
.admin-topbar__action--primary:hover, .admin-topbar__action--primary:focus-visible { background: color-mix(in srgb, var(--accent) 26%, transparent); }
:where(.admin-topbar button):focus-visible { outline: 2px solid color-mix(in srgb, var(--accent) 72%, white); outline-offset: 2px; }
@media (max-width: 900px) { .admin-topbar__surface { gap: 6px; inset-inline: 10px; } .admin-topbar__crumbs, .admin-topbar__status { display: none; } .admin-topbar__links { gap: 1px; padding-left: 3px; } .admin-topbar__link { min-width: 44px; padding-inline: 5px; } .admin-topbar__link span { display: none; } .admin-topbar__title { max-width: 9rem; } }
/* 小屏与公开页顶栏取同一套几何：8px + 44px + 刘海安全区。
   后台各页的内容顶距按 64px 让位（见各 View 的移动端 padding）。 */
@media (max-width: 768px) { .admin-topbar { --admin-topbar-height: 44px; } .admin-topbar__surface { inset: calc(8px + env(safe-area-inset-top, 0px)) 8px auto; border-radius: 14px; } }
@media (max-width: 560px) { .admin-topbar__surface { inset-inline: 6px; gap: 2px; padding-inline: 4px; } .admin-topbar__identity { flex: 0 0 auto; } .admin-topbar__brand { padding-inline: 2px; } .admin-topbar__brand span:last-child, .admin-topbar__title, .admin-topbar__autosave { display: none; } .admin-topbar__context { flex: 0 0 auto; min-width: 0; justify-content: flex-end; gap: 2px; } .admin-topbar__action { width: 44px; height: 44px; padding: 0; font-size: 0; flex: 0 0 44px; } .admin-topbar__action svg { flex: 0 0 auto; } }
</style>
