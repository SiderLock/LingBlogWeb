<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { storeToRefs } from 'pinia';
import TabView from 'primevue/tabview';
import TabPanel from 'primevue/tabpanel';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import AutoComplete from 'primevue/autocomplete';
import Dialog from 'primevue/dialog';
import InputSwitch from 'primevue/inputswitch';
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
import RichEditor from '../../components/admin/RichEditor.vue';
import { useDraft, type DraftData } from '../../composables/useDraft';
import type { BlogPostMeta, BlogPostPayload, FriendLink, ProfileInfo, SiteConfig } from '../../types/models';

const router = useRouter();
const toast = useToast();
const confirm = useConfirm();
const appStore = useAppStore();
const authStore = useAuthStore();

const { config, profile, posts } = storeToRefs(appStore);

function deepClone<T>(value: T): T {
  // 先转换为普通对象，移除 Proxy 包装
  return JSON.parse(JSON.stringify(value));
}

const configDraft = reactive<SiteConfig>({
  siteTitle: 'Nebula Nexus',
  heroTitle: '星际创作者的 Blog',
  heroSubtitle: '沉浸式交互设计与前端探索记录站',
  heroButtonLabel: '展开更多',
  splashTagline: 'Interactive Web Odyssey',
  splashEnabled: true,
  homeSignature: '保持热爱，奔赴山海。',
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
});

// 标签自动补全：从已有文章中提取所有标签
const allTags = computed(() => {
  const tagSet = new Set<string>();
  for (const post of posts.value) {
    for (const tag of post.tags) {
      tagSet.add(tag);
    }
  }
  return [...tagSet].sort();
});
const filteredTags = ref<string[]>([]);

function searchTags(event: { query: string }) {
  const query = event.query.toLowerCase();
  filteredTags.value = query
    ? allTags.value.filter((t) => t.toLowerCase().includes(query))
    : [...allTags.value];
}

const editorVisible = ref(false);
const editorDraft = reactive<BlogPostPayload>({
  slug: '',
  title: '',
  summary: '',
  tags: [],
  cover: '',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  published: true,
  content: '',
});

// 自动保存草稿
const { lastSaved, loadDraft, clearDraft, hasNewerDraft, debouncedSave, cancelPendingSave } = useDraft(
  () => editorDraft.slug || '_new',
);
const draftConfirmVisible = ref(false);
const pendingDraft = ref<DraftData | null>(null);

const isEditing = computed(() => Boolean(editorDraft.slug));

function hydrateDrafts() {
  if (config.value) {
    Object.assign(configDraft, deepClone(config.value));
  }
  if (profile.value) {
    Object.assign(profileDraft, deepClone(profile.value));
  }
}

onMounted(async () => {
  if (!appStore.config) {
    await appStore.bootstrap();
  } else {
    await appStore.refreshPosts();
  }
  hydrateDrafts();
});

watch(config, hydrateDrafts);
watch(profile, hydrateDrafts);

async function saveConfig() {
  try {
    await appStore.saveConfig(deepClone(configDraft));
    toast.add({ severity: 'success', summary: '已保存', detail: '主页配置已更新', life: 3000 });
  } catch (error: any) {
    console.error('[admin] save config failed', error);
    const errorMessage = error?.response?.data?.message || error?.message || '请稍后重试';
    toast.add({ severity: 'error', summary: '保存失败', detail: errorMessage, life: 3200 });
  }
}

async function saveProfile() {
  try {
    await appStore.saveProfile(deepClone(profileDraft));
    toast.add({ severity: 'success', summary: '已保存', detail: '个人信息已更新', life: 3000 });
  } catch (error: any) {
    console.error('[admin] save profile failed', error);
    const errorMessage = error?.response?.data?.message || error?.message || '请稍后重试';
    toast.add({ severity: 'error', summary: '保存失败', detail: errorMessage, life: 3200 });
  }
}

function newPostDraft() {
  Object.assign(editorDraft, {
    slug: '',
    title: '',
    summary: '',
    tags: [],
    cover: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    published: true,
    content: '# 新文章\n\n在此处书写内容。',
  });
  // 检查是否有未保存的草稿
  const draft = loadDraft();
  if (draft && draft.savedAt) {
    pendingDraft.value = draft;
    draftConfirmVisible.value = true;
  }
  editorVisible.value = true;
}

function editPost(post: BlogPostMeta) {
  Object.assign(editorDraft, {
    ...post,
    content: '',
  });
  editorVisible.value = true;
  // 拉取正文
  api.fetchPost(post.slug).then((full) => {
    Object.assign(editorDraft, full);
    // 检查是否有比服务端更新的草稿
    if (hasNewerDraft(full.updatedAt)) {
      pendingDraft.value = loadDraft();
      if (pendingDraft.value) {
        draftConfirmVisible.value = true;
      }
    }
  });
}

/** 恢复草稿 */
function restoreDraft() {
  if (pendingDraft.value) {
    Object.assign(editorDraft, {
      title: pendingDraft.value.title || editorDraft.title,
      summary: pendingDraft.value.summary || editorDraft.summary,
      content: pendingDraft.value.content || editorDraft.content,
    });
  }
  pendingDraft.value = null;
  draftConfirmVisible.value = false;
}

/** 丢弃草稿 */
function discardDraft() {
  clearDraft();
  pendingDraft.value = null;
  draftConfirmVisible.value = false;
}

/** 内容变化时触发自动保存 */
function onContentChange(markdown: string) {
  editorDraft.content = markdown;
  debouncedSave({
    content: markdown,
    markdown,
    title: editorDraft.title,
    summary: editorDraft.summary,
  });
}

async function savePost() {
  try {
    if (!editorDraft.title.trim()) {
      toast.add({ severity: 'warn', summary: '提醒', detail: '请填写标题', life: 2800 });
      return;
    }
    let saved: BlogPostMeta;
    if (isEditing.value) {
      editorDraft.updatedAt = new Date().toISOString();
      saved = await api.updatePost(editorDraft.slug, {
        ...editorDraft,
      });
    } else {
  saved = await api.createPost(deepClone(editorDraft));
    }
    await appStore.refreshPosts();
    editorVisible.value = false;
    clearDraft(); // 保存成功后清除草稿
    toast.add({ severity: 'success', summary: '已保存', detail: '文章已更新', life: 3200 });
    router.push({ name: 'BlogDetail', params: { slug: saved.slug } });
  } catch (error) {
    console.error('[admin] save post failed', error);
    toast.add({ severity: 'error', summary: '保存失败', detail: '请稍后重试', life: 3200 });
  }
}

function onFriendRowEditSave(event: DataTableRowEditSaveEvent) {
  profileDraft.friendLinks[event.index] = event.newData as FriendLink;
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

function confirmAddFriendLink() {
  if (!newFriendLink.name.trim()) {
    toast.add({ severity: 'warn', summary: '请填写友链名称', life: 2000 });
    return;
  }
  if (!newFriendLink.url.trim()) {
    toast.add({ severity: 'warn', summary: '请填写友链地址', life: 2000 });
    return;
  }
  
  profileDraft.friendLinks.push({
    id: generateUUID(),
    name: newFriendLink.name.trim(),
    url: newFriendLink.url.trim(),
    avatar: newFriendLink.avatar.trim() || 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=120&q=80',
    description: newFriendLink.description.trim(),
  });
  
  friendLinkDialogVisible.value = false;
  toast.add({ severity: 'success', summary: '已添加', detail: `友链「${newFriendLink.name}」已添加`, life: 2000 });
}

// 社交平台预设
const socialPlatforms = [
  { label: 'GitHub', icon: 'github', placeholder: 'https://github.com/username' },
  { label: 'Bilibili', icon: 'tv', placeholder: 'https://space.bilibili.com/uid' },
  { label: '微博', icon: 'message-circle', placeholder: 'https://weibo.com/u/uid' },
  { label: 'QQ', icon: 'message-square', placeholder: 'https://qm.qq.com/q/your-qq-url' },
  { label: 'Email', icon: 'mail', placeholder: 'mailto:your@email.com' },
  { label: 'Twitter', icon: 'twitter', placeholder: 'https://twitter.com/username' },
  { label: 'Steam', icon: 'gamepad-2', placeholder: 'https://store.steampowered.com/username' },
  { label: '知乎', icon: 'book-open', placeholder: 'https://zhihu.com/people/username' },
];

const contactDialogVisible = ref(false);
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
  contactDialogVisible.value = true;
}

function onPlatformChange(platform: typeof socialPlatforms[0]) {
  newContact.label = platform.label;
  newContact.icon = platform.icon;
  newContact.url = ''; // 清空URL让用户输入
}

function confirmAddContact() {
  if (!newContact.url.trim()) {
    toast.add({ severity: 'warn', summary: '请填写链接地址', life: 2000 });
    return;
  }
  profileDraft.contacts.push({
    label: newContact.label,
    icon: newContact.icon,
    url: newContact.url,
  });
  contactDialogVisible.value = false;
  toast.add({ severity: 'success', summary: '已添加', detail: `${newContact.label} 链接已添加`, life: 2000 });
}

function addContact() {
  openAddContactDialog();
}

function removeContact(index: number) {
  profileDraft.contacts.splice(index, 1);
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
  try {
    const updatedPost = await api.updatePost(post.slug, {
      ...post,
      published: !post.published,
      updatedAt: new Date().toISOString(),
    });
    await appStore.refreshPosts();
    const status = updatedPost.published ? '已发布' : '已下架';
    toast.add({ severity: 'success', summary: status, detail: `《${post.title}》${status}`, life: 2500 });
  } catch (error) {
    console.error('[admin] toggle publish failed', error);
    toast.add({ severity: 'error', summary: '操作失败', detail: '请稍后重试', life: 3000 });
  }
}

async function deletePost(event: MouseEvent, post: BlogPostMeta) {
  confirm.require({
    target: event.currentTarget as HTMLElement,
    message: `确认删除《${post.title}》？此操作不可恢复。`,
    icon: 'alert-triangle',
    acceptLabel: '删除',
    rejectLabel: '取消',
    acceptClass: 'p-button-danger',
    accept: async () => {
      try {
        await api.deletePost(post.slug);
        await appStore.refreshPosts();
        toast.add({ severity: 'success', summary: '已删除', detail: `《${post.title}》已删除`, life: 2500 });
      } catch (error) {
        console.error('[admin] delete post failed', error);
        toast.add({ severity: 'error', summary: '删除失败', detail: '请稍后重试', life: 3000 });
      }
    },
  });
}

async function logout() {
  await authStore.logout();
  router.replace({ name: 'AdminLogin' });
}

const totalPosts = computed(() => posts.value.length);
const publishedCount = computed(() => posts.value.filter((post) => post.published).length);
</script>

<template>
  <div class="admin-dashboard">
    <header class="admin-dashboard__header card">
      <div>
        <h1>管理控制台</h1>
        <p>维护主页、友链与博客内容，所有数据以文件形式保存。</p>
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
        <Button label="访客统计" outlined @click="router.push({ name: 'AdminAnalytics' })">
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

    <TabView scrollable>
  <TabPanel header="主页内容" value="home">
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
                <span class="field-label">按钮文案</span>
                <InputText v-model="configDraft.heroButtonLabel" placeholder="展开更多" />
              </label>
              <label class="form-field full-width">
                <span class="field-label">底部签名（单条，兼容旧版）</span>
                <Textarea v-model="configDraft.homeSignature" auto-resize rows="2" placeholder="输入底部签名" />
              </label>
              <div class="form-field full-width chips-field">
                <span class="field-label">个性签名轮播（多条签名，自动切换）</span>
                <Chips v-model="configDraft.homeSignatures" separator="," placeholder="输入签名后按回车，支持多条" />
                <small class="field-hint">支持多条签名，首页会自动轮播切换</small>
              </div>
              <label class="form-field">
                <span class="field-label">开屏 Tagline</span>
                <InputText v-model="configDraft.splashTagline" placeholder="Interactive Web Odyssey" />
              </label>
              <label class="form-field switch-field">
                <span class="field-label">启用开屏动画</span>
                <InputSwitch v-model="configDraft.splashEnabled" />
              </label>
              <div class="form-field full-width chips-field">
                <span class="field-label">背景图片（可填远程地址）</span>
                <Chips v-model="configDraft.backgroundImages" separator="," placeholder="按回车添加图片地址" />
                <small class="field-hint">支持多张图片,按回车键添加</small>
              </div>
            </div>
            <div class="panel-actions">
              <Button label="保存主页配置" severity="success" @click="saveConfig">
                <template #icon>
                  <AppIcon name="save" :size="16" />
                </template>
              </Button>
            </div>
          </div>
        </section>
      </TabPanel>
  <TabPanel header="个人信息与友链" value="profile">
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
              <label class="form-field full-width">
                <span class="field-label">头像地址</span>
                <InputText v-model="profileDraft.avatar" placeholder="输入头像 URL" />
              </label>
              <label class="form-field full-width">
                <span class="field-label">简介</span>
                <Textarea v-model="profileDraft.bio" auto-resize rows="3" placeholder="介绍一下自己" />
              </label>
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
                <div v-for="(contact, index) in profileDraft.contacts" :key="contact.label + index" class="contact-item">
                  <InputText v-model="contact.label" placeholder="名称 (如: GitHub)" size="small" />
                  <InputText v-model="contact.icon" placeholder="图标类名 (如: pi-github)" size="small" />
                  <InputText v-model="contact.url" placeholder="链接地址" size="small" />
                  <Button size="small" text severity="danger" @click="removeContact(index)">
                    <template #icon>
                      <AppIcon name="trash" :size="14" />
                    </template>
                  </Button>
                </div>
              </div>
              <div v-else class="contact-list__empty">
                <AppIcon name="inbox" :size="32" />
                <p>暂未添加联系方式</p>
              </div>
            </div>
            
            <div class="panel-actions">
              <Button label="保存资料" severity="success" @click="saveProfile">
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
              <Button label="新增友链" outlined @click="addFriendLink">
                <template #icon>
                  <AppIcon name="plus" :size="16" />
                </template>
              </Button>
              <DataTable :value="profileDraft.friendLinks" edit-mode="row" data-key="id" @row-edit-save="onFriendRowEditSave">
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
                <Column header="操作" row-editor style="width: 140px">
                  <template #body="{ index }">
                    <Button size="small" text severity="danger" @click="(event) => removeFriendLink(event, index)">
                      <template #icon>
                        <AppIcon name="trash" :size="14" />
                      </template>
                    </Button>
                  </template>
                </Column>
              </DataTable>
            </div>
            <div class="panel-actions">
              <Button label="保存友链" severity="success" @click="saveProfile">
                <template #icon>
                  <AppIcon name="save" :size="16" />
                </template>
              </Button>
            </div>
          </div>
        </section>
      </TabPanel>
  <TabPanel header="博客管理" value="blog">
        <section class="panel-grid">
          <div class="panel card">
            <div class="panel__header">
              <h2 class="panel-title">
                <AppIcon name="book" :size="24" />
                文章列表
              </h2>
              <Button label="新建文章" severity="success" @click="newPostDraft">
                <template #icon>
                  <AppIcon name="edit" :size="16" />
                </template>
              </Button>
            </div>
            <DataTable 
              :value="posts" 
              data-key="slug" 
              striped-rows
              responsive-layout="scroll"
              :paginator="posts && posts.length > 10"
              :rows="10"
            >
              <template #empty>
                <div class="table-empty">
                  <AppIcon name="inbox" :size="48" />
                  <p>还没有文章,点击"新建文章"开始创作吧!</p>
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
                  <div class="action-buttons">
                    <Button 
                      label="编辑" 
                      size="small" 
                      outlined 
                      @click="editPost(data)" 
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
    </TabView>

    <Dialog 
      v-model:visible="editorVisible" 
      :header="isEditing ? '编辑文章' : '新建文章'" 
      modal 
      style="width: min(960px, 96vw)"
      :draggable="false"
    >
      <div class="editor-grid">
        <div class="form-grid">
          <label class="form-field full-width">
            <span class="field-label">
              <AppIcon name="heading" :size="16" />
              标题
            </span>
            <InputText v-model="editorDraft.title" placeholder="输入文章标题" />
          </label>
          <label class="form-field full-width">
            <span class="field-label">
              <AppIcon name="align-left" :size="16" />
              摘要
            </span>
            <Textarea v-model="editorDraft.summary" auto-resize rows="2" placeholder="简短介绍文章内容" />
          </label>
          <label class="form-field">
            <span class="field-label">
              <AppIcon name="image" :size="16" />
              封面图
            </span>
            <InputText v-model="editorDraft.cover" placeholder="图片 URL" />
          </label>
          <div class="form-field chips-field">
            <span class="field-label">
          <AppIcon name="tags" :size="16" />
            标签（回车添加新标签，下拉选择已有标签）
          </span>
          <AutoComplete
            v-model="editorDraft.tags"
            :suggestions="filteredTags"
            multiple
            dropdown
            :force-selection="false"
            placeholder="输入标签后按回车"
            @complete="searchTags"
          />
          </div>
          <label class="form-field switch-field">
            <span class="field-label">
              <AppIcon name="eye" :size="16" />
              发布状态
            </span>
            <InputSwitch v-model="editorDraft.published" />
          </label>
        </div>
        <label class="editor-grid__content">
          <span class="field-label">
            <AppIcon name="file-text" :size="16" />
            正文内容（支持富文本编辑）
          </span>
          <RichEditor v-model="editorDraft.content" placeholder="开始创作精彩内容..." @update:markdown="onContentChange" />
          <div v-if="lastSaved" class="editor-autosave-status">
            <AppIcon name="save" :size="12" />
            <span>已自动保存 {{ lastSaved.toLocaleTimeString() }}</span>
          </div>
        </label>
        <div class="editor-grid__actions">
          <Button label="取消" outlined @click="editorVisible = false; cancelPendingSave(); clearDraft()" />
          <Button label="保存文章" severity="success" @click="savePost">
            <template #icon>
              <AppIcon name="save" :size="16" />
            </template>
          </Button>
        </div>
      </div>
    </Dialog>

    <!-- 草稿恢复确认对话框 -->
    <Dialog v-model:visible="draftConfirmVisible" modal header="发现未保存的草稿" :style="{ width: '420px' }">
      <p>发现上次未保存的草稿（保存于 {{ pendingDraft ? new Date(pendingDraft.savedAt).toLocaleString() : '' }}），是否恢复？</p>
      <template #footer>
        <Button label="丢弃" severity="danger" text @click="discardDraft" />
        <Button label="恢复草稿" severity="success" @click="restoreDraft" />
      </template>
    </Dialog>

    <!-- 添加社交链接对话框 -->
    <Dialog v-model:visible="contactDialogVisible" modal header="添加社交链接" :style="{ width: '500px' }">
      <div class="contact-dialog">
        <div class="form-field">
          <span class="field-label">选择平台</span>
          <div class="platform-select">
            <Button
              v-for="platform in socialPlatforms"
              :key="platform.label"
              :label="platform.label"
              :icon="platform.icon"
              :outlined="newContact.label !== platform.label"
              :severity="newContact.label === platform.label ? 'primary' : 'secondary'"
              size="small"
              @click="onPlatformChange(platform)"
            />
          </div>
        </div>
        <div class="form-field">
          <span class="field-label">链接地址</span>
          <InputText 
            v-model="newContact.url" 
            :placeholder="socialPlatforms.find(p => p.label === newContact.label)?.placeholder || '输入链接地址'"
          />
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
    <Dialog v-model:visible="friendLinkDialogVisible" modal header="添加友链" :style="{ width: '500px' }">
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
  grid-template-columns: repeat(2, 1fr);
  gap: var(--spacing-xl) var(--spacing-2xl);
}

.form-field {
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

.editor-grid {
  display: grid;
  gap: var(--spacing-lg);
}

.editor-grid__content {
  display: grid;
  gap: var(--spacing-xs);
}

.editor-grid__content :deep(.p-textarea) {
  font-family: 'SF Mono', 'Monaco', 'Cascadia Code', 'Courier New', monospace;
  font-size: 0.95rem;
  line-height: 1.6;
}

.editor-grid__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--spacing-md);
  padding-top: var(--spacing-lg);
  border-top: 1px solid rgba(var(--color-border-rgb), 0.3);
}

.editor-autosave-status {
  display: flex;
  align-items: center;
  gap: var(--spacing-xs);
  font-size: var(--font-size-xs);
  color: var(--color-text-tertiary);
  padding-top: var(--spacing-xs);
  opacity: 0.7;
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

:deep(.p-tabview) {
  border-radius: var(--radius-lg);
}

:deep(.p-tabview .p-tabview-nav) {
  background: linear-gradient(135deg, rgba(var(--color-primary-rgb), 0.03), rgba(var(--color-secondary-rgb), 0.03));
  border: none;
  border-bottom: 2px solid rgba(var(--color-primary-rgb), 0.15);
}

:deep(.p-tabview .p-tabview-nav li .p-tabview-nav-link) {
  background: transparent;
  border: none;
  color: var(--color-text-secondary);
  padding: var(--spacing-md) var(--spacing-xl);
  transition: all var(--transition-normal);
  font-weight: 500;
}

:deep(.p-tabview .p-tabview-nav li .p-tabview-nav-link:hover) {
  color: var(--color-primary);
  background: rgba(var(--color-primary-rgb), 0.05);
}

:deep(.p-tabview .p-tabview-nav li.p-tabview-selected .p-tabview-nav-link) {
  background: transparent;
  color: var(--color-primary);
  border-bottom: 3px solid var(--color-primary);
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
    padding: var(--spacing-lg) var(--spacing-md) var(--spacing-2xl);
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
    flex-direction: column;
    align-items: stretch;
    gap: var(--spacing-md);
  }
  
  .admin-dashboard__stats > div {
    padding: var(--spacing-md);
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
  
  :deep(.p-tabview .p-tabview-nav) {
    flex-wrap: wrap;
    gap: var(--spacing-xs);
  }
  
  :deep(.p-tabview .p-tabview-nav li) {
    flex: 1 1 auto;
    min-width: 100px;
  }
  
  :deep(.p-tabview .p-tabview-nav li .p-tabview-nav-link) {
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
  :deep(.p-datatable-wrapper) {
    overflow-x: auto;
  }
  
  .platform-select {
    justify-content: center;
  }
  
  .platform-select :deep(.p-button:hover) {
    transform: none;
  }
}
</style>

