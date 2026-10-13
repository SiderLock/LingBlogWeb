<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { storeToRefs } from 'pinia';
import Tabs from 'primevue/tabs';
import TabList from 'primevue/tablist';
import Tab from 'primevue/tab';
import TabPanels from 'primevue/tabpanels';
import TabPanel from 'primevue/tabpanel';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import Dialog from 'primevue/dialog';
import InputTags from 'primevue/inputtags';
import ToggleSwitch from 'primevue/toggleswitch';
import DataTable from 'primevue/datatable';
import type { DataTableRowEditSaveEvent } from 'primevue/datatable';
import Column from 'primevue/column';
import ConfirmPopup from 'primevue/confirmpopup';
import Tag from 'primevue/tag';
import { useToast } from 'primevue/usetoast';
import { useConfirm } from 'primevue/useconfirm';
import { useAppStore } from '../../stores/app';
import { useAuthStore } from '../../stores/auth';
import { api } from '../../services/api';
import AppIcon from '../../components/common/AppIcon.vue';
import CommandPalette from '../../components/admin/CommandPalette.vue';
import type { BlogPostMeta, FriendLink, ProfileInfo, SiteConfig } from '../../types/models';
import { canonicalizeFriendUrl, resolveContactLinks } from '../../utils/contactLinks';
import { CONTACT_ICON_OPTIONS, normalizeAdminContactIcon, validateAdminContactUrl } from '../../utils/adminWorkspace';
import { useViewTransition } from '../../composables/useViewTransition';
import { useUnsavedChanges } from '../../composables/useUnsavedChanges';
import { sameDraft, reconcileDraft } from '../../utils/adminDraft';

const route = useRoute();
const router = useRouter();
const { navigateWithTransition } = useViewTransition(router);
const toast = useToast();
const confirm = useConfirm();
const appStore = useAppStore();
const authStore = useAuthStore();

const { config, profile, posts } = storeToRefs(appStore);
const ready = ref(false);
const loadError = ref('');
const configSaving = ref(false);
const profileSaving = ref(false);
const configBaseline = ref<SiteConfig | null>(null);
const profileBaseline = ref<ProfileInfo | null>(null);
const configDirty = computed(() => ready.value && !sameDraft(configDraft, configBaseline.value));
const profileDirty = computed(() => ready.value && !sameDraft(profileDraft, profileBaseline.value));
useUnsavedChanges(() => configDirty.value || profileDirty.value || configSaving.value || profileSaving.value);

function deepClone<T>(value: T): T {
  // 先转换为普通对象，移除 Proxy 包装
  return JSON.parse(JSON.stringify(value));
}

const configDraft = reactive<SiteConfig>({
  siteTitle: '翎巡の避风港',
  heroTitle: '星际创作者的 Blog',
  heroSubtitle: '沉浸式交互设计与前端探索记录站',
  splashTagline: 'Interactive Web Odyssey',
  splashEnabled: true,
  homeSignatures: ['保持热爱，奔赴山海。', '代码改变世界', '创造属于未来的作品'],
  backgroundImages: [],
});

const profileDraft = reactive<ProfileInfo>({
  displayName: '未来之名',
  title: 'Creative Technologist',
  bio: '在这里写下自我介绍，讲述你的故事。',
  avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=300&q=80',
  contacts: [],
  friendLinks: [],
  username: '',
  email: '',
  tags: [],
  techStack: [],
  aboutPostSlug: '',
  socials: [],
});

let contactKeySequence = 0;
const contactKeys = ref<string[]>([]);

function createContactKey(): string {
  contactKeySequence += 1;
  return `contact-draft-${contactKeySequence}`;
}

function syncContactKeys(length: number) {
  while (contactKeys.value.length < length) contactKeys.value.push(createContactKey());
  if (contactKeys.value.length > length) contactKeys.value.splice(length);
}

function hydrateDrafts() {
  if (config.value) {
    Object.assign(configDraft, deepClone(config.value));
    configBaseline.value = deepClone(configDraft);
  }
  if (profile.value) {
    const nextProfile = deepClone(profile.value);
    // contacts is the only visible/editable collection. Keep legacy socials
    // as a read-only migration source for the first canonical save.
    nextProfile.contacts = resolveContactLinks(profile.value);
    Object.assign(profileDraft, nextProfile);
    syncContactKeys(profileDraft.contacts.length);
    contactErrors.value = {};
    profileBaseline.value = deepClone(profileDraft);
  }
}

async function loadWorkspace() {
  ready.value = false;
  loadError.value = '';
  await appStore.bootstrap(true);
  if (appStore.error || !config.value || !profile.value) {
    loadError.value = '工作台数据载入失败，请重试。当前不可保存，以免覆盖已有内容。';
    return;
  }
  hydrateDrafts();
  ready.value = true;
}
onMounted(() => { void loadWorkspace(); });

async function saveConfig() {
  if (!ready.value || configSaving.value) return;
  const submitted = deepClone(configDraft);
  configSaving.value = true;
  try {
    await appStore.saveConfig(submitted);
    if (appStore.config) {
      Object.assign(configDraft, reconcileDraft(deepClone(configDraft), submitted, appStore.config));
      configBaseline.value = deepClone(appStore.config);
    }
    toast.add({ severity: 'success', summary: '已保存', detail: '主页配置已更新', life: 3000 });
  } catch (error: any) {
    console.error('[admin] save config failed', error);
    const errorMessage = error?.response?.data?.message || error?.message || '请稍后重试';
    toast.add({ severity: 'error', summary: '保存失败', detail: errorMessage, life: 3200 });
  } finally {
    configSaving.value = false;
  }
}

function addTagCard() {
  if (!profileDraft.tags) profileDraft.tags = [];
  profileDraft.tags.push({ title: '', subtitle: '' });
}

interface ContactFieldErrors {
  label?: string;
  url?: string;
}

const contactErrors = ref<Record<number, ContactFieldErrors>>({});

function validateContacts(): boolean {
  const nextErrors: Record<number, ContactFieldErrors> = {};
  profileDraft.contacts.forEach((contact, index) => {
    const urlError = validateAdminContactUrl(contact.url);
    const fieldErrors: ContactFieldErrors = {};
    if (urlError) fieldErrors.url = urlError;
    if (!contact.label.trim()) fieldErrors.label = '请输入联系人名称';
    if (fieldErrors.url || fieldErrors.label) nextErrors[index] = fieldErrors;
  });
  contactErrors.value = nextErrors;
  return Object.keys(nextErrors).length === 0;
}

async function saveProfile() {
  await persistProfile('个人信息已更新');
}

async function persistProfile(detail: string) {
  if (!ready.value || profileSaving.value) return;
  profileSaving.value = true;
  try {
    if (!validateContacts()) {
      toast.add({ severity: 'warn', summary: '请检查联系方式', detail: '链接地址必须使用 http、https 或 mailto', life: 3200 });
      return;
    }
    const submitted = deepClone(profileDraft);
    const savedProfile = await appStore.saveProfileContacts(submitted);
    Object.assign(profileDraft, reconcileDraft(deepClone(profileDraft), submitted, savedProfile));
    profileBaseline.value = deepClone(savedProfile);
    syncContactKeys(profileDraft.contacts.length);
    delete profileDraft.socials;
    toast.add({ severity: 'success', summary: '已保存', detail, life: 3000 });
  } catch (error: any) {
    console.error('[admin] save profile failed', error);
    const errorMessage = error?.response?.data?.message || error?.message || '请稍后重试';
    toast.add({ severity: 'error', summary: '保存失败', detail: errorMessage, life: 3200 });
  } finally {
    profileSaving.value = false;
  }
}

async function onFriendRowEditSave(event: DataTableRowEditSaveEvent) {
  if (profileSaving.value) return;
  const candidate = event.newData as FriendLink;
  const url = canonicalizeFriendUrl(candidate.url);
  if (!url) {
    // 不落盘也不退出编辑态：地址过不了安全归一化的话，主页胶囊会静默消失
    toast.add({ severity: 'warn', summary: '链接地址无法识别', detail: '请填写完整网址（如 https://example.com），中间不要有空格或全角字符', life: 3600 });
    return;
  }
  profileDraft.friendLinks[event.index] = { ...candidate, url };
  await persistProfile('友链变更已保存并同步到主页');
}

// 生成兼容的 UUID
function generateUUID(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // 降级方案：生成简单的唯一ID
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

// 友链对话框
const friendLinkDialogVisible = ref(false);
const editingFriendRows = ref<FriendLink[]>([]);
const newFriendLink = reactive({
  name: '',
  url: '',
  avatar: '',
  description: '',
});

function addFriendLink() {
  // 重置表单
  newFriendLink.name = '';
  newFriendLink.url = '';
  newFriendLink.avatar = '';
  newFriendLink.description = '';
  friendLinkDialogVisible.value = true;
}

async function confirmAddFriendLink() {
  if (profileSaving.value) return;
  if (!newFriendLink.name.trim()) {
    toast.add({ severity: 'warn', summary: '请填写友链名称', life: 2000 });
    return;
  }
  if (!newFriendLink.url.trim()) {
    toast.add({ severity: 'warn', summary: '请填写友链地址', life: 2000 });
    return;
  }
  const url = canonicalizeFriendUrl(newFriendLink.url);
  if (!url) {
    // 对话框保持打开，让用户当场改：存下去主页也渲染不出来（NODES 计数会 +1、胶囊不出现）
    toast.add({ severity: 'warn', summary: '链接地址无法识别', detail: '请填写完整网址（如 https://example.com），中间不要有空格或全角字符', life: 3600 });
    return;
  }

  const name = newFriendLink.name.trim();
  profileDraft.friendLinks.push({
    id: generateUUID(),
    name,
    url,
    avatar: newFriendLink.avatar.trim() || 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=120&q=80',
    description: newFriendLink.description.trim(),
  });
  
  friendLinkDialogVisible.value = false;
  await persistProfile(`友链「${name}」已保存并同步到主页`);
}

// The selector is deliberately derived from the Lucide allowlist; legacy
// PrimeIcons are normalized by the persistence adapter, never authored here.
const socialPlatforms = CONTACT_ICON_OPTIONS.map((item) => ({
  label: item.label,
  icon: item.value,
  placeholder: item.value === 'mail' ? 'mailto:your@email.com' : 'https://example.com/your-profile',
}));

const contactDialogVisible = ref(false);
const newContactError = ref('');
const newContact = reactive({
  label: 'GitHub',
  icon: 'github',
  url: 'https://github.com/',
});

function openAddContactDialog() {
  // 重置为默认值
  const defaultPlatform = socialPlatforms[0];
  if (defaultPlatform) {
    newContact.label = defaultPlatform.label;
    newContact.icon = defaultPlatform.icon;
  }
  newContact.url = '';
  newContactError.value = '';
  contactDialogVisible.value = true;
}

function onPlatformChange(platform: typeof socialPlatforms[0]) {
  newContact.label = platform.label;
  newContact.icon = platform.icon;
  newContact.url = ''; // 清空URL让用户输入
}

function confirmAddContact() {
  const urlError = validateAdminContactUrl(newContact.url);
  if (urlError) {
    newContactError.value = urlError;
    return;
  }
  profileDraft.contacts.push({
    label: newContact.label,
    icon: normalizeAdminContactIcon(newContact.icon),
    url: newContact.url.trim(),
  });
  contactKeys.value.push(createContactKey());
  contactErrors.value = {};
  contactDialogVisible.value = false;
  toast.add({ severity: 'success', summary: '已添加', detail: `${newContact.label} 链接已添加`, life: 2000 });
}

function addContact() {
  openAddContactDialog();
}

function removeContact(index: number) {
  profileDraft.contacts.splice(index, 1);
  contactKeys.value.splice(index, 1);
  const nextErrors: Record<number, ContactFieldErrors> = {};
  Object.entries(contactErrors.value).forEach(([key, message]) => {
    const oldIndex = Number(key);
    if (oldIndex < index) nextErrors[oldIndex] = message;
    if (oldIndex > index) nextErrors[oldIndex - 1] = message;
  });
  contactErrors.value = nextErrors;
}

function moveContact(index: number, direction: -1 | 1) {
  const target = index + direction;
  if (target < 0 || target >= profileDraft.contacts.length) return;
  const current = profileDraft.contacts[index];
  const next = profileDraft.contacts[target];
  if (!current || !next) return;
  profileDraft.contacts[index] = next;
  profileDraft.contacts[target] = current;
  const currentKey = contactKeys.value[index];
  contactKeys.value[index] = contactKeys.value[target] ?? createContactKey();
  contactKeys.value[target] = currentKey ?? createContactKey();
  const currentError = contactErrors.value[index];
  const targetError = contactErrors.value[target];
  const nextErrors = { ...contactErrors.value };
  if (currentError) nextErrors[target] = currentError; else delete nextErrors[target];
  if (targetError) nextErrors[index] = targetError; else delete nextErrors[index];
  contactErrors.value = nextErrors;
}

function contactError(index: number, field: keyof ContactFieldErrors = 'url'): string | undefined {
  return contactErrors.value[index]?.[field];
}

const tabNames = ['home', 'profile', 'blog'] as const;
type TabName = (typeof tabNames)[number];

// PrimeVue 5 的 Tabs 以「值」而不是「下标」标识当前页签。
const activeTab = computed<TabName>(() => {
  const tab = String(route.query.tab ?? 'home');
  return (tabNames as readonly string[]).includes(tab) ? (tab as TabName) : 'home';
});

function onTabChange(value: string | number) {
  const tab = (tabNames as readonly string[]).includes(String(value)) ? (String(value) as TabName) : 'home';
  void navigateWithTransition({ name: 'AdminDashboard', query: { tab } });
}

function removeFriendLink(event: MouseEvent, idx: number) {
  confirm.require({
    target: event.currentTarget as HTMLElement,
    message: '确认删除该友链？',
    icon: 'alert-triangle',
    acceptLabel: '删除',
    rejectLabel: '取消',
    accept: () => profileDraft.friendLinks.splice(idx, 1),
  });
}

async function togglePublishStatus(post: BlogPostMeta) {
  if (pendingPosts.value.has(post.slug)) return;
  pendingPosts.value.add(post.slug);
  try {
    const updatedPost = await api.updatePost(post.slug, {
      published: !post.published,
    });
    appStore.savePost(updatedPost);
    const status = updatedPost.published ? '已发布' : '已下架';
    toast.add({ severity: 'success', summary: status, detail: `《${post.title}》${status}`, life: 2500 });
  } catch (error) {
    console.error('[admin] toggle publish failed', error);
    toast.add({ severity: 'error', summary: '操作失败', detail: '请稍后重试', life: 3000 });
  } finally {
    pendingPosts.value.delete(post.slug);
  }
}

async function deletePost(event: MouseEvent, post: BlogPostMeta) {
  if (pendingPosts.value.has(post.slug)) return;
  confirm.require({
    target: event.currentTarget as HTMLElement,
    message: `确认删除《${post.title}》？此操作不可恢复。`,
    icon: 'alert-triangle',
    acceptLabel: '删除',
    rejectLabel: '取消',
    acceptClass: 'p-button-danger',
    accept: async () => {
      if (pendingPosts.value.has(post.slug)) return;
      pendingPosts.value.add(post.slug);
      try {
        await api.deletePost(post.slug);
        appStore.posts = appStore.posts.filter(item => item.slug !== post.slug);
        if (profileDraft.aboutPostSlug === post.slug) profileDraft.aboutPostSlug = '';
        if (profileBaseline.value?.aboutPostSlug === post.slug) profileBaseline.value.aboutPostSlug = '';
        toast.add({ severity: 'success', summary: '已删除', detail: `《${post.title}》已删除`, life: 2500 });
      } catch (error) {
        console.error('[admin] delete post failed', error);
        toast.add({ severity: 'error', summary: '删除失败', detail: '请稍后重试', life: 3000 });
      } finally {
        pendingPosts.value.delete(post.slug);
      }
    },
  });
}

async function logout() {
  const failure = await router.push({ name: 'AdminLogin' });
  if (!failure) await authStore.logout().catch(() => undefined);
}

const pendingPosts = ref(new Set<string>());
const totalPosts = computed(() => posts.value.length);
const postSearch = ref('');
const postStatus = ref('all');
const filteredPosts = computed(() => {
  const query = postSearch.value.trim().toLowerCase();
  return posts.value.filter(post => (postStatus.value === 'all' || post.published === (postStatus.value === 'published'))
    && (!query || `${post.title} ${post.tags.join(' ')}`.toLowerCase().includes(query)));
});
const publishedCount = computed(() => posts.value.filter((post) => post.published).length);

// 档案"阅读完整介绍"按钮的目标文章。只列已发布：
// 草稿对游客不可见（/api/posts/:slug 按发布状态过滤），选了会导致首页按钮 404
const publishedPostOptions = computed(() => posts.value.filter((post) => post.published));
// 当前选中值对应的文章已下架/删除时，保留一个占位选项避免下拉框显示成空白
const aboutPostOptionMissing = computed(() => {
  const slug = profileDraft.aboutPostSlug;
  return Boolean(slug) && !publishedPostOptions.value.some((post) => post.slug === slug);
});
</script>

<template>
  <div class="admin-dashboard">
    <header class="admin-dashboard__header card">
      <div>
        <h1>管理控制台</h1>
        <p>维护主页、个人资料、友链与博客内容。</p>
      </div>
      <div class="admin-dashboard__stats">
        <div>
          <span class="label">文章总数</span>
          <span class="value">{{ totalPosts }}</span>
        </div>
        <div>
          <span class="label">已发布</span>
          <span class="value">{{ publishedCount }}</span>
        </div>
        <Button label="访客统计" outlined @click="void navigateWithTransition({ name: 'AdminAnalytics' })">
          <template #icon>
            <AppIcon name="bar-chart" :size="16" />
          </template>
        </Button>
        <Button label="退出登录" text @click="logout">
          <template #icon>
            <AppIcon name="log-out" :size="16" />
          </template>
        </Button>
      </div>
    </header>

    <div v-if="loadError" class="admin-load-state" role="alert"><p>{{ loadError }}</p><Button label="重新载入" @click="loadWorkspace" /></div>
    <p v-else-if="!ready" class="admin-load-state" role="status">正在载入工作台…</p>
    <Tabs v-else :value="activeTab" scrollable @update:value="onTabChange">
      <TabList>
        <Tab value="home">主页内容</Tab>
        <Tab value="profile">个人信息与友链</Tab>
        <Tab value="blog">博客管理</Tab>
      </TabList>
      <div v-if="activeTab !== 'blog'" class="admin-savebar">
        <span role="status">{{ activeTab === 'home' ? (configDirty ? '主页内容有未保存的更改' : '主页内容已同步') : (profileDirty ? '个人信息与友链有未保存的更改' : '个人信息与友链已同步') }}</span>
        <Button v-if="activeTab === 'home'" label="保存主页内容" :loading="configSaving" :disabled="!configDirty || configSaving" @click="saveConfig" />
        <Button v-else label="保存个人与友链" :loading="profileSaving" :disabled="!profileDirty || profileSaving" @click="saveProfile" />
      </div>
      <TabPanels>
        <TabPanel value="home">
        <section class="panel-grid">
          <div class="panel card">
            <h2 class="panel-title">
              <AppIcon name="home" :size="24" />
              基础信息
            </h2>
            <div class="form-grid">
              <label class="form-field">
                <span class="field-label">站点标题</span>
                <InputText v-model="configDraft.siteTitle" placeholder="输入站点标题" />
              </label>
              <label class="form-field">
                <span class="field-label">Hero 标题</span>
                <InputText v-model="configDraft.heroTitle" placeholder="输入 Hero 标题" />
              </label>
              <label class="form-field full-width">
                <span class="field-label">Hero 副标题</span>
                <Textarea v-model="configDraft.heroSubtitle" auto-resize rows="2" placeholder="输入 Hero 副标题" />
              </label>
              <label class="form-field">
                <span class="field-label">开屏 Tagline</span>
                <InputText v-model="configDraft.splashTagline" placeholder="Interactive Web Odyssey" />
              </label>
              <label class="form-field switch-field">
                <span class="field-label">启用开屏动画</span>
                <ToggleSwitch v-model="configDraft.splashEnabled" />
              </label>
              <div class="form-field full-width chips-field">
                <span class="field-label">背景图片（可填远程地址）</span>
                <InputTags v-model="configDraft.backgroundImages" delimiter="," placeholder="按回车添加图片地址" />
                <small class="field-hint">支持多张图片,按回车键添加</small>
              </div>
            </div>
            <div class="panel-actions">
              <Button label="保存主页配置" severity="success" :loading="configSaving" :disabled="configSaving || !configDirty" @click="saveConfig">
                <template #icon>
                  <AppIcon name="save" :size="16" />
                </template>
              </Button>
            </div>
          </div>
        </section>
      </TabPanel>
        <TabPanel value="profile">
        <section class="panel-grid">
          <div class="panel card">
            <h2 class="panel-title">
              <AppIcon name="user" :size="24" />
              个人资料
            </h2>
            <div class="form-grid">
              <label class="form-field">
                <span class="field-label">昵称</span>
                <InputText v-model="profileDraft.displayName" placeholder="输入昵称" />
              </label>
              <label class="form-field">
                <span class="field-label">头衔</span>
                <InputText v-model="profileDraft.title" placeholder="输入头衔" />
              </label>
              <label class="form-field">
                <span class="field-label">用户名</span>
                <InputText v-model="profileDraft.username" placeholder="GitHub / 社交平台用户名" />
              </label>
              <label class="form-field">
                <span class="field-label">邮箱</span>
                <InputText v-model="profileDraft.email" placeholder="your@email.com" />
              </label>
              <label class="form-field full-width">
                <span class="field-label">头像地址</span>
                <InputText v-model="profileDraft.avatar" placeholder="输入头像 URL" />
              </label>
              <label class="form-field full-width">
                <span class="field-label">简介</span>
                <Textarea v-model="profileDraft.bio" auto-resize rows="3" placeholder="介绍一下自己" />
              </label>
              <label class="form-field full-width">
                <span class="field-label">详细介绍文章</span>
                <select v-model="profileDraft.aboutPostSlug" class="contact-icon-select" aria-label="选择档案轨道跳转的文章">
                  <option value="">不设置（隐藏跳转按钮）</option>
                  <option v-for="post in publishedPostOptions" :key="post.slug" :value="post.slug">{{ post.title }}</option>
                  <option v-if="aboutPostOptionMissing" :value="profileDraft.aboutPostSlug">当前文章（已下架或已删除）</option>
                </select>
              </label>
            </div>

            <!-- 标签卡片 -->
            <div class="contact-list">
              <div class="contact-list__header">
                <h3 class="sub-title">
                  <AppIcon name="tag" :size="20" />
                  标签卡片
                </h3>
                <Button label="新增" size="small" @click="addTagCard">
                  <template #icon>
                    <AppIcon name="plus" :size="14" />
                  </template>
                </Button>
              </div>
              <div v-if="profileDraft.tags && profileDraft.tags.length" class="contact-list__items">
                <div v-for="(tag, index) in profileDraft.tags" :key="index" class="contact-item">
                  <InputText v-model="tag.title" placeholder="标签标题" size="small" />
                  <InputText v-model="tag.subtitle" placeholder="标签副标题" size="small" />
                  <Button severity="danger" text size="small" @click="profileDraft.tags?.splice(index, 1)"><template #icon><AppIcon name="x" :size="14" /></template></Button>
                </div>
              </div>
            </div>

            <!-- 技术栈 -->
            <div class="contact-list">
              <h3 class="sub-title">
                <AppIcon name="code" :size="20" />
                技术栈
              </h3>
              <InputTags v-model="profileDraft.techStack" delimiter="," placeholder="输入技术名称后按回车" />
            </div>

            <div class="contact-list">
              <div class="contact-list__header">
                <h3 class="sub-title">
                  <AppIcon name="link" :size="20" />
                  联系方式
                </h3>
                <Button label="新增" size="small" @click="addContact">
                  <template #icon>
                    <AppIcon name="plus" :size="14" />
                  </template>
                </Button>
              </div>
              <div v-if="profileDraft.contacts.length" class="contact-list__items">
                <div v-for="(contact, index) in profileDraft.contacts" :key="contactKeys[index]" class="contact-item contact-item--editable" :class="{ 'contact-item--invalid': contactError(index) || contactError(index, 'label') }">
                  <div class="contact-label-field">
                    <InputText v-model="contact.label" placeholder="名称 (如: GitHub)" size="small" aria-label="联系人名称" />
                    <small v-if="contactError(index, 'label')" class="contact-field-error" role="alert">{{ contactError(index, 'label') }}</small>
                  </div>
                  <select v-model="contact.icon" class="contact-icon-select" aria-label="联系人图标">
                    <option v-for="icon in CONTACT_ICON_OPTIONS" :key="icon.value" :value="icon.value">{{ icon.label }}</option>
                  </select>
                  <div class="contact-url-field">
                    <InputText v-model="contact.url" placeholder="https://example.com 或 mailto:…" size="small" aria-label="联系人链接" @blur="validateContacts" />
                    <small v-if="contactError(index)" class="contact-field-error" role="alert">{{ contactError(index) }}</small>
                  </div>
                  <div class="contact-item__actions">
                    <Button text size="small" :disabled="index === 0" aria-label="上移联系人" @click="moveContact(index, -1)"><template #icon><AppIcon name="chevron-up" :size="14" /></template></Button>
                    <Button text size="small" :disabled="index === profileDraft.contacts.length - 1" aria-label="下移联系人" @click="moveContact(index, 1)"><template #icon><AppIcon name="chevron-down" :size="14" /></template></Button>
                    <Button size="small" text severity="danger" aria-label="删除联系人" @click="removeContact(index)"><template #icon><AppIcon name="trash" :size="14" /></template></Button>
                  </div>
                </div>
              </div>
              <div v-else class="contact-list__empty">
                <AppIcon name="inbox" :size="32" />
                <p>暂未添加联系方式</p>
              </div>
            </div>
            
            <div class="panel-actions">
              <Button label="保存资料" severity="success" :loading="profileSaving" :disabled="profileSaving || !profileDirty" @click="saveProfile">
                <template #icon>
                  <AppIcon name="save" :size="16" />
                </template>
              </Button>
            </div>
          </div>

          <div class="panel card">
            <h2 class="panel-title">
              <AppIcon name="users" :size="24" />
              友链管理
            </h2>
            <div class="friend-table">
              <Button label="新增友链" outlined :disabled="profileSaving" @click="addFriendLink">
                <template #icon>
                  <AppIcon name="plus" :size="16" />
                </template>
              </Button>
              <DataTable v-model:editing-rows="editingFriendRows" :value="profileDraft.friendLinks" :inert="profileSaving" :aria-busy="profileSaving" edit-mode="row" data-key="id" @row-edit-save="onFriendRowEditSave">
                <Column field="name" header="名称" style="min-width: 140px">
                  <template #editor="{ data, field }">
                    <InputText v-model="data[field]" size="small" />
                  </template>
                </Column>
                <Column field="url" header="链接" style="min-width: 200px">
                  <template #editor="{ data, field }">
                    <InputText v-model="data[field]" size="small" />
                  </template>
                </Column>
                <Column field="avatar" header="头像" style="min-width: 200px">
                  <template #editor="{ data, field }">
                    <InputText v-model="data[field]" size="small" />
                  </template>
                </Column>
                <Column field="description" header="描述" style="min-width: 220px">
                  <template #editor="{ data, field }">
                    <InputText v-model="data[field]" size="small" />
                  </template>
                </Column>
                <Column :row-editor="true" header="编辑" style="width: 90px" />
                <Column header="删除" style="width: 90px">
                  <template #body="{ index }">
                    <Button size="small" text severity="danger" aria-label="删除友链" @click="(event) => removeFriendLink(event, index)">
                      <template #icon>
                        <AppIcon name="trash" :size="14" />
                      </template>
                    </Button>
                  </template>
                </Column>
              </DataTable>
            </div>
            <div class="panel-actions">
              <Button label="保存友链" severity="success" :loading="profileSaving" :disabled="profileSaving || !profileDirty" @click="saveProfile">
                <template #icon>
                  <AppIcon name="save" :size="16" />
                </template>
              </Button>
            </div>
          </div>
        </section>
      </TabPanel>
        <TabPanel value="blog">
        <section class="panel-grid">
          <div class="panel card">
            <div class="panel__header">
              <h2 class="panel-title">
                <AppIcon name="book" :size="24" />
                文章列表
              </h2>
              <Button label="新建文章" severity="success" @click="void navigateWithTransition({ name: 'AdminBlogNew' })">
                <template #icon>
                  <AppIcon name="edit" :size="16" />
                </template>
              </Button>
            </div>
            <div class="admin-post-filters">
              <InputText v-model="postSearch" type="search" aria-label="搜索文章标题或标签" placeholder="搜索标题或标签" />
              <select v-model="postStatus" aria-label="文章状态"><option value="all">全部状态</option><option value="published">已发布</option><option value="draft">草稿</option></select>
              <span role="status">{{ filteredPosts.length }} 篇文章</span>
            </div>
            <DataTable 
              :value="filteredPosts"
              data-key="slug" 
              striped-rows
              responsive-layout="scroll"
              :paginator="filteredPosts.length > 10"
              :rows="10"
            >
              <template #empty>
                <div class="table-empty">
                  <AppIcon name="inbox" :size="48" />
                  <p>{{ posts.length ? '没有符合筛选条件的文章，试试其他标题、标签或状态。' : '还没有文章，点击“新建文章”开始创作吧！' }}</p>
                </div>
              </template>
              <Column field="title" header="标题" sortable style="min-width: 220px"></Column>
              <Column field="createdAt" header="创建时间" sortable style="min-width: 180px">
                <template #body="{ data }">
                  <span class="date-text">{{ new Date(data.createdAt).toLocaleString('zh-CN') }}</span>
                </template>
              </Column>
              <Column field="updatedAt" header="修改时间" sortable style="min-width: 180px">
                <template #body="{ data }">
                  <span class="date-text">{{ new Date(data.updatedAt).toLocaleString('zh-CN') }}</span>
                </template>
              </Column>
              <Column field="tags" header="标签" style="min-width: 180px">
                <template #body="{ data }">
                  <div class="tags-cell">
                    <Tag v-for="tag in data.tags" :key="tag" :value="tag" severity="info" />
                  </div>
                </template>
              </Column>
              <Column field="published" header="状态" style="min-width: 100px">
                <template #body="{ data }">
                  <Tag :value="data.published ? '已发布' : '草稿'" :severity="data.published ? 'success' : 'warn'" />
                </template>
              </Column>
              <Column header="操作" style="min-width: 280px">
                <template #body="{ data }">
                  <div class="action-buttons" :inert="pendingPosts.has(data.slug)" :aria-busy="pendingPosts.has(data.slug)">
                    <Button 
                      label="编辑" 
                      size="small" 
                      outlined 
                      @click="void navigateWithTransition({ name: 'AdminBlogEdit', params: { slug: data.slug } })"
                    >
                      <template #icon>
                        <AppIcon name="edit" :size="14" />
                      </template>
                    </Button>
                    <Button 
                      :label="data.published ? '下架' : '发布'" 
                      size="small" 
                      :severity="data.published ? 'warning' : 'success'"
                      @click="togglePublishStatus(data)" 
                    >
                      <template #icon>
                        <AppIcon :name="data.published ? 'eye-off' : 'check'" :size="14" />
                      </template>
                    </Button>
                    <Button 
                      label="删除" 
                      size="small" 
                      severity="danger"
                      @click="(event) => deletePost(event, data)" 
                    >
                      <template #icon>
                        <AppIcon name="trash" :size="14" />
                      </template>
                    </Button>
                  </div>
                </template>
              </Column>
            </DataTable>
          </div>
        </section>
      </TabPanel>
      </TabPanels>
    </Tabs>

    <!-- 添加社交链接对话框 -->
    <Dialog v-model:visible="contactDialogVisible" modal header="添加社交链接" :style="{ width: 'min(500px, calc(100vw - 32px))' }">
      <div class="contact-dialog">
        <div class="form-field">
          <span class="field-label">选择平台</span>
          <div class="platform-select">
            <Button
              v-for="platform in socialPlatforms"
              :key="platform.label"
              :label="platform.label"
              :outlined="newContact.label !== platform.label"
              :severity="newContact.label === platform.label ? 'primary' : 'secondary'"
              size="small"
              @click="onPlatformChange(platform)"
            ><template #icon><AppIcon :name="platform.icon" :size="14" /></template></Button>
          </div>
        </div>
        <div class="form-field">
          <span class="field-label">链接地址</span>
          <InputText 
            v-model="newContact.url" 
            :placeholder="socialPlatforms.find(p => p.label === newContact.label)?.placeholder || '输入链接地址'"
          />
          <small v-if="newContactError" class="contact-field-error" role="alert">{{ newContactError }}</small>
        </div>
      </div>
      <template #footer>
        <Button label="取消" text @click="contactDialogVisible = false" />
        <Button label="确认添加" @click="confirmAddContact">
          <template #icon>
            <AppIcon name="check" :size="16" />
          </template>
        </Button>
      </template>
    </Dialog>

    <!-- 添加友链对话框 -->
    <Dialog v-model:visible="friendLinkDialogVisible" modal header="添加友链" :style="{ width: 'min(500px, calc(100vw - 32px))' }">
      <div class="friend-link-dialog">
        <div class="form-field">
          <span class="field-label">名称 <span class="required">*</span></span>
          <InputText 
            v-model="newFriendLink.name" 
            placeholder="输入友链名称"
          />
        </div>
        <div class="form-field">
          <span class="field-label">网址 <span class="required">*</span></span>
          <InputText 
            v-model="newFriendLink.url" 
            placeholder="https://example.com"
          />
        </div>
        <div class="form-field">
          <span class="field-label">头像链接</span>
          <InputText 
            v-model="newFriendLink.avatar" 
            placeholder="https://example.com/avatar.jpg (可选)"
          />
          <small class="field-hint">留空将使用默认头像</small>
        </div>
        <div class="form-field">
          <span class="field-label">描述</span>
          <Textarea 
            v-model="newFriendLink.description" 
            placeholder="简短描述这个友链 (可选)"
            rows="3"
          />
        </div>
      </div>
      <template #footer>
        <Button label="取消" text @click="friendLinkDialogVisible = false" />
        <Button label="确认添加" @click="confirmAddFriendLink">
          <template #icon>
            <AppIcon name="check" :size="16" />
          </template>
        </Button>
      </template>
    </Dialog>

    <ConfirmPopup />

    <!-- 全局指令面板 -->
    <CommandPalette />
  </div>
</template>

<style scoped>
.admin-dashboard {
  max-width: var(--container-2xl);
  margin: 0 auto;
  padding: var(--spacing-2xl) var(--spacing-xl) var(--spacing-4xl);
  display: grid;
  gap: var(--spacing-2xl);
}

.admin-dashboard__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--spacing-xl);
  padding: var(--spacing-2xl) var(--spacing-3xl);
  border-radius: var(--radius-xl);
  background: linear-gradient(135deg, rgba(var(--color-primary-rgb), 0.08), rgba(var(--color-secondary-rgb), 0.05));
  border: 1px solid rgba(var(--color-primary-rgb), 0.15);
  box-shadow: var(--shadow-sm);
}

.admin-dashboard__header h1 {
  margin: 0;
  font-size: var(--font-size-3xl);
  font-weight: 700;
  color: var(--color-text);
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.admin-dashboard__header p {
  margin: var(--spacing-sm) 0 0;
  color: var(--color-text-secondary);
  font-size: var(--font-size-base);
}

.admin-dashboard__stats {
  display: flex;
  align-items: center;
  gap: var(--spacing-xl);
}

.admin-dashboard__stats > div {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xs);
  padding: var(--spacing-md) var(--spacing-lg);
  background: linear-gradient(135deg, var(--glass-bg-strong), var(--glass-bg));
  backdrop-filter: blur(var(--glass-blur));
  -webkit-backdrop-filter: blur(var(--glass-blur));
  border-radius: var(--radius-lg);
  border: 1px solid var(--glass-border);
  min-width: 100px;
  text-align: center;
}

.admin-dashboard__stats .label {
  display: block;
  font-size: var(--font-size-xs);
  color: var(--color-text-tertiary);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.admin-dashboard__stats .value {
  font-size: var(--font-size-3xl);
  font-weight: 700;
  background: linear-gradient(135deg, var(--color-primary), var(--color-accent));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.panel-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--spacing-2xl);
}

.panel {
  display: grid;
  gap: var(--spacing-xl);
  padding: var(--spacing-3xl);
  background: linear-gradient(135deg, var(--glass-bg-strong), var(--glass-bg));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturation)) brightness(var(--glass-brightness));
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturation)) brightness(var(--glass-brightness));
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-xl);
  box-shadow: var(--glass-shadow);
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.panel:hover {
  border-color: rgba(var(--color-primary-rgb), 0.25);
  box-shadow: var(--shadow-md);
  transform: translateY(-2px);
}

.panel-title {
  margin: 0;
  font-size: var(--font-size-2xl);
  font-weight: 700;
  color: var(--color-text);
  display: flex;
  align-items: center;
  gap: var(--spacing-md);
  padding-bottom: var(--spacing-lg);
  border-bottom: 2px solid rgba(var(--color-primary-rgb), 0.15);
}

.panel-title i {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  color: white;
  border-radius: var(--radius-md);
  font-size: 1.2rem;
  box-shadow: var(--shadow-sm);
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--spacing-xl) var(--spacing-2xl);
}

.form-field {
  min-width: 0;
  display: grid;
  gap: var(--spacing-sm);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  font-weight: 500;
}

.form-field.full-width {
  grid-column: 1 / -1;
}

.field-label {
  font-weight: 600;
  color: var(--color-text);
  font-size: var(--font-size-sm);
  display: flex;
  align-items: center;
  gap: var(--spacing-xs);
  text-transform: uppercase;
  letter-spacing: 0.3px;
}

.field-hint {
  color: var(--color-text-tertiary);
  font-size: var(--font-size-xs);
  font-style: italic;
  margin-top: -2px;
}

.switch-field {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--spacing-lg) var(--spacing-xl);
  background: linear-gradient(135deg, rgba(var(--color-primary-rgb), 0.06), rgba(var(--color-secondary-rgb), 0.04));
  border-radius: var(--radius-lg);
  border: 1px solid rgba(var(--color-primary-rgb), 0.2);
  transition: all 0.2s ease;
}

.switch-field:hover {
  background: linear-gradient(135deg, rgba(var(--color-primary-rgb), 0.08), rgba(var(--color-secondary-rgb), 0.06));
  border-color: rgba(var(--color-primary-rgb), 0.3);
}

.panel-actions {
  display: flex;
  gap: var(--spacing-md);
  justify-content: flex-end;
  padding-top: var(--spacing-xl);
  border-top: 1px solid rgba(var(--color-primary-rgb), 0.15);
}

.panel h2 {
  margin: 0;
  font-size: var(--font-size-xl);
  font-weight: 600;
  color: var(--color-text);
}

label {
  display: grid;
  gap: var(--spacing-xs);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  font-weight: 500;
}

.switch {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--spacing-md);
  background: rgba(var(--color-primary-rgb), 0.04);
  border-radius: var(--radius-md);
  border: 1px solid rgba(var(--color-primary-rgb), 0.1);
}

.chips-field {
  display: grid;
  gap: var(--spacing-xs);
}

.sub-title {
  margin: 0;
  font-size: var(--font-size-lg);
  font-weight: 600;
  color: var(--color-text);
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
}

.sub-title i {
  color: var(--color-primary);
}

.friend-table {
  display: grid;
  gap: var(--spacing-lg);
}

.table-empty,
.contact-list__empty {
  padding: var(--spacing-3xl);
  border-radius: var(--radius-lg);
  border: 2px dashed rgba(var(--color-primary-rgb), 0.2);
  background: rgba(var(--color-primary-rgb), 0.02);
  color: var(--color-text-secondary);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-md);
  transition: all 0.3s ease;
}

.table-empty:hover,
.contact-list__empty:hover {
  border-color: rgba(var(--color-primary-rgb), 0.3);
  background: rgba(var(--color-primary-rgb), 0.04);
}

.table-empty i,
.contact-list__empty i {
  font-size: 3rem;
  color: var(--color-primary);
  opacity: 0.5;
}

.table-empty p,
.contact-list__empty p {
  margin: 0;
  font-size: var(--font-size-base);
  font-weight: 500;
}

.date-text {
  font-family: 'SF Mono', 'Monaco', 'Cascadia Code', monospace;
  font-size: 0.9em;
  color: var(--color-text-secondary);
}

.tags-cell {
  display: flex;
  gap: var(--spacing-xs);
  flex-wrap: wrap;
}

.contact-list {
  display: grid;
  gap: var(--spacing-md);
  margin-top: var(--spacing-lg);
  padding-top: var(--spacing-lg);
  border-top: 1px solid rgba(var(--color-border-rgb), 0.3);
}

.contact-list__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.contact-list__items {
  display: grid;
  gap: var(--spacing-md);
}

.contact-item {
  display: grid;
  gap: var(--spacing-md);
  grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
  align-items: center;
  padding: var(--spacing-lg);
  background: linear-gradient(135deg, rgba(var(--color-primary-rgb), 0.03), rgba(var(--color-secondary-rgb), 0.03));
  border-radius: var(--radius-lg);
  border: 1px solid rgba(var(--color-border-rgb), 0.3);
  transition: all 0.3s ease;
}

.contact-item:hover {
  border-color: rgba(var(--color-primary-rgb), 0.3);
  transform: translateX(4px);
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.06);
}

.contact-item--editable { grid-template-columns: minmax(120px, .7fr) minmax(125px, .65fr) minmax(220px, 1.5fr) auto; }
.contact-item--invalid { border-color: color-mix(in srgb, var(--color-danger, #c85b4f) 58%, transparent); }
.contact-icon-select { min-height: 38px; padding: 0 var(--spacing-sm); border: 2px solid rgba(var(--color-primary-rgb), 0.15); border-radius: var(--radius-md); background: var(--color-surface); color: var(--color-text); font: inherit; }
.contact-icon-select:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
/* 表单网格里的 select：原生控件默认取最长选项宽度，超长文章标题会把 grid 轨道撑出卡片 */
.form-field select { width: 100%; min-width: 0; }
.contact-url-field { display: grid; gap: 4px; min-width: 0; }
.contact-label-field { display: grid; gap: 4px; min-width: 0; }
.contact-field-error { color: var(--color-danger, #c85b4f); font-size: var(--font-size-xs); line-height: 1.35; }
.contact-item__actions { display: flex; align-items: center; gap: 2px; }

/* 操作按钮组 */
.action-buttons {
  display: flex;
  gap: var(--spacing-sm);
  flex-wrap: wrap;
}

.panel__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--spacing-lg);
  gap: var(--spacing-md);
}

:deep(.p-inputtext),
:deep(.p-textarea) {
  background: var(--color-surface);
  border: 2px solid rgba(var(--color-primary-rgb), 0.15);
  border-radius: var(--radius-md);
  color: var(--color-text);
  padding: var(--spacing-md) var(--spacing-lg);
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  font-size: var(--font-size-base);
}

:deep(.p-inputtext:hover),
:deep(.p-textarea:hover) {
  border-color: rgba(var(--color-primary-rgb), 0.35);
  box-shadow: 0 2px 8px rgba(var(--color-primary-rgb), 0.08);
}

:deep(.p-inputtext:focus),
:deep(.p-textarea:focus) {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 4px rgba(var(--color-primary-rgb), 0.12);
  outline: none;
}

/* 统一按钮样式 */
:deep(.p-button) {
  font-weight: 600;
  border-radius: var(--radius-md);
  padding: var(--spacing-md) var(--spacing-xl);
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  border: none;
  font-size: var(--font-size-sm);
}

:deep(.p-button:not(.p-button-text):not(.p-button-outlined)) {
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  color: white;
  box-shadow: 0 2px 8px rgba(var(--color-primary-rgb), 0.25);
}

:deep(.p-button:not(.p-button-text):not(.p-button-outlined):hover) {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(var(--color-primary-rgb), 0.35);
}

:deep(.p-button.p-button-outlined) {
  background: transparent;
  border: 2px solid var(--color-primary);
  color: var(--color-primary);
}

:deep(.p-button.p-button-outlined:hover) {
  background: rgba(var(--color-primary-rgb), 0.1);
  transform: translateY(-1px);
}

:deep(.p-button.p-button-text) {
  background: transparent;
  color: var(--color-text-secondary);
}

:deep(.p-button.p-button-text:hover) {
  background: rgba(var(--color-primary-rgb), 0.08);
  color: var(--color-primary);
}

:deep(.p-button-danger) {
  background: linear-gradient(135deg, #ef4444, #dc2626) !important;
}

:deep(.p-button-success) {
  background: linear-gradient(135deg, var(--color-mint), var(--color-mint-dark)) !important;
}

:deep(.p-datatable) {
  background: transparent;
  border-radius: var(--radius-lg);
  overflow: hidden;
}

:deep(.p-datatable .p-datatable-thead > tr > th) {
  background: linear-gradient(135deg, rgba(var(--color-primary-rgb), 0.08), rgba(var(--color-secondary-rgb), 0.08));
  border-bottom: 2px solid rgba(var(--color-primary-rgb), 0.2);
  font-weight: 600;
  color: var(--color-text);
}

:deep(.p-datatable .p-datatable-tbody > tr) {
  transition: all 0.2s ease;
}

:deep(.p-datatable .p-datatable-tbody > tr:hover) {
  background: rgba(var(--color-primary-rgb), 0.04) !important;
  transform: translateX(2px);
}

:deep(.p-datatable .p-datatable-tbody > tr > td) {
  background: transparent;
  border-bottom: 1px solid rgba(var(--color-border-rgb), 0.3);
  padding: var(--spacing-md);
  color: var(--color-text);
}

:deep(.p-tabs) {
  border-radius: var(--radius-lg);
}

:deep(.p-tablist) {
  background: linear-gradient(135deg, rgba(var(--color-primary-rgb), 0.03), rgba(var(--color-secondary-rgb), 0.03));
  border: none;
  border-bottom: 2px solid rgba(var(--color-primary-rgb), 0.15);
}

:deep(.p-tablist .p-tab) {
  background: transparent;
  border: none;
  color: var(--color-text-secondary);
  padding: var(--spacing-md) var(--spacing-xl);
  transition: all var(--transition-normal);
  font-weight: 500;
}

:deep(.p-tablist .p-tab:hover) {
  color: var(--color-primary);
  background: rgba(var(--color-primary-rgb), 0.05);
}

/* PrimeVue 5 的选中下划线由独立的滑动条绘制，不再挂在页签自身的 border 上 */
:deep(.p-tablist .p-tablist-active-bar) {
  background: var(--color-primary);
  height: 3px;
}

:deep(.p-tablist .p-tab.p-tab-active) {
  background: transparent;
  color: var(--color-primary);
  font-weight: 600;
}

/* 社交链接对话框 */
.contact-dialog {
  display: grid;
  gap: var(--spacing-xl);
  padding: var(--spacing-md) 0;
}

.platform-select {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
}

.platform-select :deep(.p-button) {
  flex: 0 0 auto;
  transition: all var(--transition-normal);
}

.platform-select :deep(.p-button:hover) {
  transform: translateY(-2px);
  box-shadow: var(--shadow-sm);
}

/* 友链对话框 */
.friend-link-dialog {
  display: grid;
  gap: var(--spacing-lg);
  padding: var(--spacing-md) 0;
}

.friend-link-dialog .field-label .required {
  color: #ef4444;
  margin-left: 2px;
}

.friend-link-dialog .field-hint {
  display: block;
  margin-top: var(--spacing-xs);
  color: var(--color-text-tertiary);
  font-size: var(--font-size-sm);
}

@media (max-width: 960px) {
  .admin-dashboard {
    /* 顶距让过移动端固定后台顶栏（8px + 44px + 安全区） */
    padding: calc(64px + env(safe-area-inset-top, 0px)) var(--spacing-md) calc(var(--spacing-2xl) + env(safe-area-inset-bottom, 0px));
    gap: var(--spacing-lg);
  }
  
  .admin-dashboard__header {
    flex-direction: column;
    align-items: flex-start;
    gap: var(--spacing-lg);
    padding: var(--spacing-lg);
  }
  
  .admin-dashboard__header h1 {
    font-size: var(--font-size-2xl);
  }

  .admin-dashboard__stats {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: stretch;
    gap: var(--spacing-sm);
  }
  
  .admin-dashboard__stats > div {
    padding: var(--spacing-sm);
    background: rgba(var(--color-primary-rgb), 0.05);
    border-radius: var(--radius-md);
    text-align: center;
  }
  
  .panel {
    padding: var(--spacing-lg);
  }
  
  .form-grid {
    grid-template-columns: 1fr;
    gap: var(--spacing-md);
  }
  
  .contact-item {
    grid-template-columns: 1fr;
    gap: var(--spacing-sm);
  }
  
  .action-buttons {
    flex-direction: column;
    width: 100%;
  }
  
  .action-buttons :deep(.p-button) {
    width: 100%;
    justify-content: center;
  }
  
  /* v5 的页签栏是「横向滚动 + 左右箭头」，不再是换行成多行：
     这里只收窄内边距与字号，溢出交给组件自带的滚动条带 */
  :deep(.p-tablist .p-tab) {
    padding: var(--spacing-sm) var(--spacing-md);
    font-size: 0.85rem;
    text-align: center;
  }
  
  :deep(.p-datatable) {
    font-size: 0.85rem;
  }
  
  :deep(.p-datatable .p-datatable-thead > tr > th) {
    padding: var(--spacing-sm);
  }
  
  :deep(.p-datatable .p-datatable-tbody > tr > td) {
    padding: var(--spacing-sm);
  }
  
  /* 移动端表格横向滚动 */
  :deep(.p-datatable-table-container) {
    overflow-x: auto;
  }
  
  .platform-select {
    justify-content: center;
  }
  
  .platform-select :deep(.p-button:hover) {
    transform: none;
  }
}

.admin-savebar { position: sticky; top: 72px; z-index: 4; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; border-bottom: 1px solid var(--color-border); background: var(--color-surface); }
.admin-savebar > span { font-size: var(--font-size-sm); color: var(--color-text-secondary); }
.admin-post-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.admin-post-filters :deep(input) { flex: 1 1 180px; min-width: 0; }
.admin-post-filters select { font: inherit; color: var(--color-text); background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-md); padding: 10px; }
.admin-post-filters > span { color: var(--color-text-secondary); font-size: var(--font-size-sm); }
.admin-load-state { padding: var(--spacing-lg); }
.action-buttons[aria-busy="true"] { opacity: .5; }
.panel, .friend-table, :deep(.p-tabs), :deep(.p-tabpanels), :deep(.p-tabpanel) { min-width: 0; }
:deep(.p-inputtext), :deep(.p-textarea), :deep(.p-inputtags) { max-width: 100%; }
@media (max-width: 768px) {
  .admin-savebar { top: calc(60px + env(safe-area-inset-top, 0px)); padding: 10px 4px; }
  .admin-savebar :deep(.p-button) { flex-shrink: 0; padding: 10px; }
  .admin-dashboard__stats .value { font-size: var(--font-size-xl); }
  .panel__header { flex-wrap: wrap; }
  :deep(.p-tabpanels) { padding-inline: 0; }
}
</style>

