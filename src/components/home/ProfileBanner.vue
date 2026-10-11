<script setup lang="ts">
import PoemLead from '../common/PoemLead.vue';
import { computed, ref, watch } from 'vue';
import AppIcon from '../common/AppIcon.vue';
import type { BlogPostMeta, ProfileInfo } from '../../types/models';
import type { ResolvedPageCopy } from '../../utils/pageCopy';
import { getExternalLinkAttrs, resolveContactLinks } from '../../utils/contactLinks';
import { trackSpotlightMove } from '../../composables/useSpotlight';
import { useMagnetic } from '../../composables/useMagnetic';

interface Props {
  profile: ProfileInfo | null;
  copy: ResolvedPageCopy['about'];
  motionActive?: boolean;
  /** 从已发布文章列表解析出的详细介绍文章；null（未配置/被删/下架）时不渲染跳转按钮 */
  aboutPost: BlogPostMeta | null;
}

const props = defineProps<Props>();
const emit = defineEmits<{ (e: 'open-about-post', slug: string, coverEl: HTMLElement | null): void }>();
const magnetic = useMagnetic({ strength: 0.28, maxPull: 5 });
const contacts = computed(() => resolveContactLinks(props.profile));
const avatarLoaded = ref(false);
const avatarFailed = ref(false);
// 头像作为封面转场源元素：跳转文章详情时 morph 到详情页头图
const avatarEl = ref<HTMLElement | null>(null);

function handleAboutMoreClick() {
  const post = props.aboutPost;
  if (!post) return;
  emit('open-about-post', post.slug, avatarEl.value);
}

watch(
  () => props.profile?.avatar,
  () => {
    avatarLoaded.value = false;
    avatarFailed.value = false;
  },
);


// 聚光灯只写光标坐标（rAF 合并 + 矩形缓存，见 useSpotlight）；显隐交给
// .spotlight-card:hover 的 CSS 规则——行内 opacity 在翻页离开时可能残留
// （元素移走 mouseleave 不触发），纯 CSS 显隐天然自愈
function handleTagSpotlight(e: MouseEvent) {
  trackSpotlightMove(e, e.currentTarget as HTMLElement);
}
</script>

<template>
  <div class="profile-panel surface-sheen" v-if="props.profile">
    <header class="profile-identity" data-stagger>
      <div ref="avatarEl" class="profile-panel__avatar" :class="{ 'is-loaded': avatarLoaded || avatarFailed || !props.profile.avatar }">
        <img v-if="props.profile.avatar && !avatarFailed" :src="props.profile.avatar" :alt="props.profile.displayName" width="96" height="96" loading="eager" decoding="async" fetchpriority="high" referrerpolicy="no-referrer" @load="avatarLoaded = true" @error="avatarFailed = true" />
        <span v-else class="avatar-fallback">{{ props.profile.displayName?.charAt(0) }}</span>
      </div>
      <div class="profile-panel__name">
        <span class="profile-eyebrow">{{ props.copy.eyebrow }}</span>
        <h2 class="profile-panel__username">{{ props.profile.displayName }}</h2>
        <div class="profile-panel__identity-details">
          <p class="profile-panel__title">{{ props.profile.username ? `@${props.profile.username}` : props.profile.title }}</p>
          <p v-if="props.profile.email" class="profile-panel__email">
            <AppIcon name="mail" :size="13" aria-hidden="true" />
            <span>{{ props.profile.email }}</span>
          </p>
        </div>
      </div>
      <nav v-if="contacts.length > 0" class="profile-links" aria-label="社交链接">
        <a v-for="contact in contacts" :key="`${contact.label}-${contact.url}`" class="profile-link" :href="contact.url || undefined" v-bind="getExternalLinkAttrs(contact.url)">
          <AppIcon :name="contact.icon" :size="15" aria-hidden="true" />
          <span>{{ contact.label }}</span>
        </a>
      </nav>
      <div class="profile-status" v-if="props.copy.statusText !== ''">
        <span class="profile-status__dot" aria-hidden="true"></span>
        <span>{{ props.copy.statusText }}</span>
      </div>
    </header>

    <div class="profile-story" data-stagger>
      <div class="profile-story__copy">
        <span class="profile-story__label">PROFILE / 个人叙事</span>
        <p v-if="props.profile.bio" class="profile-panel__bio">{{ props.profile.bio }}</p>
        <PoemLead
          v-if="props.copy.supportingText"
          :text="props.copy.supportingText"
          :highlight="props.copy.highlightText"
          variant="about"
          :active="props.motionActive !== false"
          class="profile-panel__poem"
        />
        <button
          v-if="props.aboutPost"
          type="button"
          class="profile-about-more"
          :title="props.aboutPost.title"
          @click="handleAboutMoreClick"
          @pointermove="(e) => magnetic.track(e, e.currentTarget as HTMLElement)"
          @pointerleave="(e) => magnetic.reset(e.currentTarget as HTMLElement)"
        >
          <span>{{ props.copy.aboutMoreLabel }}</span>
          <AppIcon name="arrow-right" :size="15" aria-hidden="true" />
        </button>
      </div>
      <div v-if="props.profile.tags && props.profile.tags.length > 0" class="profile-panel__signals">
        <span class="profile-signals__title">CURRENT SIGNALS</span>
        <div class="profile-panel__tags">
          <div
            v-for="(tag, index) in props.profile.tags"
            :key="index"
            class="tag-card spotlight-card"
            @mousemove="handleTagSpotlight"
          >
            <span class="tag-card__number">{{ index + 1 }}</span>
            <div class="tag-card__info">
              <span class="tag-card__title">{{ tag.title }}</span>
              <span class="tag-card__subtitle">{{ tag.subtitle }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="props.profile.techStack && props.profile.techStack.length > 0" class="profile-panel__tech" data-stagger>
      <span class="tech-label">TOOLBOX</span>
      <div class="tech-tags">
        <span v-for="tech in props.profile.techStack" :key="tech" class="tech-tag">
          {{ tech }}
        </span>
      </div>
    </div>

  </div>
</template>

<style scoped>
.profile-panel {
  position: relative;
  width: 100%;
  max-width: 960px;
  display: flex;
  flex-direction: column;
  gap: 28px;
  padding: clamp(24px, 3vw, 36px);
  border: 1px solid transparent;
  border-radius: 28px;
  background:
    var(--home-liquid-surface) padding-box,
    var(--home-liquid-rim, var(--home-liquid-border)) border-box;
  -webkit-backdrop-filter: var(--home-liquid-filter);
  backdrop-filter: var(--home-liquid-filter);
  box-shadow: var(--home-liquid-shadow);
}

/* 沿边折射细环（与首页卡片一致，scoped 自持） */
.profile-panel::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 1.5px;
  pointer-events: none;
  background: linear-gradient(
    162deg,
    rgba(255, 255, 255, 0.55) 0%,
    rgba(255, 255, 255, 0.06) 28%,
    transparent 46%,
    rgba(255, 255, 255, 0.08) 62%,
    rgba(255, 255, 255, 0.36) 100%
  );
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  mask-composite: exclude;
  opacity: 0.9;
}

/* 头像 */
.profile-panel__avatar {
  width: 96px;
  height: 96px;
  border-radius: 50%;
  overflow: hidden;
  flex-shrink: 0;
  border: 3px solid var(--border-glass);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
  position: relative;
  background: linear-gradient(135deg, color-mix(in srgb, var(--color-primary) 18%, transparent), color-mix(in srgb, var(--color-secondary) 10%, transparent));
}

.profile-panel__avatar::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(105deg, transparent 25%, rgba(255, 255, 255, 0.32) 48%, transparent 70%);
  transform: translateX(-110%);
  animation: avatar-shimmer 1.35s ease-in-out infinite;
}

.profile-panel__avatar.is-loaded::before {
  display: none;
}

.profile-panel__avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 28%;
  display: block;
  position: relative;
  z-index: 1;
  opacity: 0;
  transition: opacity 0.3s ease;
}

.profile-panel__avatar.is-loaded img {
  opacity: 1;
}

@keyframes avatar-shimmer {
  to { transform: translateX(110%); }
}

.avatar-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background: rgba(255, 255, 255, 0.08);
  font-size: 32px;
  font-weight: 700;
  color: var(--text-main);
}

/* 名称信息 */
.profile-panel__name {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.profile-panel__username {
  font-size: 28px;
  font-weight: 800;
  color: var(--text-main);
  margin: 0;
  line-height: 1.2;
}

.profile-panel__title {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  margin: 0;
}

.profile-panel__email {
  font-family: 'JetBrains Mono', monospace;
  font-size: 13px;
  color: var(--text-muted);
  margin: 2px 0 0;
}

/* 标签卡片网格 */
.profile-panel__tags {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}

.tag-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid var(--home-liquid-border, var(--surface-card-border));
  border-radius: 14px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
  transition:
    transform 0.36s var(--ease-out-expo),
    border-color 0.3s var(--ease-standard),
    background 0.3s var(--ease-standard),
    box-shadow 0.3s var(--ease-standard);
  cursor: default;
}

.tag-card:hover {
  background: rgba(255, 180, 50, 0.08);
  border-color: rgba(255, 180, 50, 0.28);
  box-shadow: 0 10px 22px rgba(53, 38, 27, 0.1);
  transform: translateY(-3px);
}

.tag-card__number {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.06);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-muted);
  flex-shrink: 0;
  font-family: 'JetBrains Mono', monospace;
}

.tag-card:hover .tag-card__number {
  background: rgba(255, 180, 50, 0.15);
  color: rgba(255, 180, 50, 0.9);
}

.tag-card__info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.tag-card__title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-main);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tag-card__subtitle {
  font-size: 12px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 个人简介 */
.profile-panel__poem {
  display: block;
  margin: 0 0 10px;
  font-size: clamp(1.05rem, 1.5vw, 1.25rem);
}
.profile-panel__bio {
  padding: 16px 20px;
  border-left: 3px solid rgba(255, 180, 50, 0.35);
  border-top: 1px solid var(--home-liquid-border, var(--surface-card-border));
  border-right: 1px solid var(--home-liquid-border, var(--surface-card-border));
  border-bottom: 1px solid var(--home-liquid-border, var(--surface-card-border));
  background: rgba(255, 255, 255, 0.055);
  border-radius: 0 8px 8px 0;
}

.profile-panel__bio p {
  font-style: italic;
  font-size: 15px;
  line-height: 1.7;
  color: var(--text-muted);
  margin: 0;
}

/* 技术栈 */
.profile-panel__tech {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.tech-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-muted);
}

.tech-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tech-tag {
  display: inline-block;
  padding: 5px 14px;
  background: rgba(255, 255, 255, 0.055);
  border: 1px solid var(--home-liquid-border, var(--surface-card-border));
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-muted);
  transition: all 0.2s var(--ease-jelly);
}

.tech-tag:hover {
  background: rgba(255, 180, 50, 0.1);
  border-color: rgba(255, 180, 50, 0.2);
  color: rgba(255, 180, 50, 0.9);
}

/* 移动端：标签网格改为 2 列，紧凑间距 */
@media (max-width: 768px) {
  .profile-panel {
    max-width: 100%;
    gap: 16px;
    padding: 18px;
    border-radius: 22px;
    -webkit-backdrop-filter: blur(12px) saturate(135%);
    backdrop-filter: blur(12px) saturate(135%);
  }

  .profile-panel__avatar {
    width: 72px;
    height: 72px;
  }

  .profile-panel__username {
    font-size: 22px;
  }

  .profile-panel__title {
    font-size: 13px;
  }

  .profile-panel__tags {
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
  }

  .tag-card {
    padding: 10px 12px;
    gap: 8px;
  }

  .tag-card__number {
    width: 24px;
    height: 24px;
    font-size: 12px;
  }

  .tag-card__title {
    font-size: 13px;
  }

  .tag-card__subtitle {
    font-size: 11px;
  }

  .profile-panel__bio {
    padding: 12px 16px;
  }

  .profile-panel__bio p {
    font-size: 14px;
    line-height: 1.6;
  }

  .tech-tag {
    padding: 4px 12px;
    font-size: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tag-card,
  .tech-tag,
  .profile-about-more,
  .profile-about-more :deep(svg) {
    transition: none;
  }
}

/* V2: A1 identity rail + A2 narrative layout. */
.profile-panel {
  max-width: 1040px;
  gap: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
.profile-identity {
  display: grid;
  grid-template-columns: auto minmax(170px, .8fr) minmax(0, 1.2fr) auto;
  align-items: center;
  gap: 18px;
  padding: 0 2px 18px;
  border-bottom: 1px solid var(--home-liquid-border, var(--border-glass));
}
.profile-identity .profile-panel__avatar { width: 96px; height: 96px; border-width: 2px; }
.profile-eyebrow { color: var(--color-primary); font: 600 0.74rem/1.2 var(--font-family-mono); letter-spacing: .14em; text-transform: uppercase; }
.profile-identity .profile-panel__name { gap: 3px; }
.profile-identity .profile-panel__username { font: 700 clamp(1.35rem, 2vw, 1.8rem)/1.1 var(--font-family-display-serif); }
.profile-identity .profile-panel__title { font-size: .82rem; letter-spacing: .08em; }
.profile-identity .profile-panel__email { display: inline-flex; align-items: center; gap: 5px; margin: 3px 0 0; color: var(--text-muted); font: 500 .8rem/1.3 var(--font-family-mono); }
.profile-status { display: inline-flex; align-items: center; gap: 7px; color: var(--text-muted); font-size: .84rem; white-space: nowrap; }
.profile-status__dot { width: 7px; height: 7px; border-radius: 50%; background: var(--color-mint); box-shadow: 0 0 0 4px color-mix(in srgb, var(--color-mint) 15%, transparent); }
.profile-links { grid-column: auto; display: flex; flex-wrap: wrap; gap: 7px; min-width: 0; padding-left: 18px; border-left: 1px solid var(--home-liquid-border, var(--border-glass)); }
.profile-link { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 4px 10px; border: 1px solid var(--home-liquid-border, var(--border-glass)); border-radius: 999px; color: var(--text-muted); text-decoration: none; font-size: .82rem; transition: color .2s ease, border-color .2s ease, transform .2s ease, background-color .2s ease; }
.profile-link:hover, .profile-link:focus-visible { color: var(--text-main); border-color: color-mix(in srgb, var(--color-primary) 55%, transparent); background: color-mix(in srgb, var(--color-primary) 10%, transparent); transform: translateY(-1px); }
.profile-story { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(280px, .85fr); gap: clamp(24px, 5vw, 72px); align-items: start; padding: clamp(26px, 4vw, 48px) 2px 28px; }
.profile-story__copy { padding-top: 10px; max-width: 72ch; }
.profile-story .profile-panel__bio { padding: 0; border: 0; background: transparent; color: var(--text-main); font: 400 clamp(1.4rem, 2.6vw, 2.2rem)/1.35 var(--font-family-display-serif); letter-spacing: -.02em; }
.profile-supporting { max-width: 38ch; margin: 18px 0 0; color: var(--text-muted); font-size: .96rem; line-height: 1.75; }
.profile-story mark { padding: 0 .12em; color: inherit; background: color-mix(in srgb, var(--color-primary) 25%, transparent); text-decoration: underline; text-decoration-color: color-mix(in srgb, var(--color-primary) 58%, transparent); text-decoration-thickness: .08em; text-underline-offset: .18em; }
.profile-story .profile-panel__tags { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 24px; }
.profile-story .tag-card { min-width: 0; padding: 14px 0; border: 0; border-top: 1px solid var(--home-liquid-border, var(--border-glass)); border-radius: 0; background: transparent; box-shadow: none; }
.profile-story .tag-card:hover { border-color: color-mix(in srgb, var(--color-primary) 55%, var(--home-liquid-border, var(--border-glass))); background: transparent; box-shadow: none; transform: translateX(4px); }
.profile-panel__tech { flex-direction: row; align-items: center; gap: 16px; padding-top: 14px; border-top: 1px solid var(--home-liquid-border, var(--border-glass)); }
.profile-panel__tech .tech-tags { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
.profile-panel__tech .tech-tags::-webkit-scrollbar { display: none; }
@media (max-width: 768px) {
  .profile-panel { padding: 0 2px; }
  /* 纵向预算收紧：档案卡在 360x740 一档实测 703px 高（可视预算 ~582px），
     TOOLBOX 行被压出首屏。这里把非信息性留白与固定尺寸收回一档。 */
  .profile-identity { position: relative; grid-template-columns: auto minmax(0, 1fr); gap: 11px; padding-bottom: 12px; }
  .profile-identity .profile-panel__avatar { grid-row: span 2; align-self: start; width: 76px; height: 76px; }
  .profile-identity .profile-panel__name { grid-column: 2; min-width: 0; }
  .profile-identity:has(.profile-status) .profile-panel__name { padding-right: min(40%, 88px); }
  .profile-status { position: absolute; top: 0; right: 0; max-width: 40%; }
  .profile-panel__identity-details { display: grid; min-width: 0; gap: 2px; }
  .profile-panel__title,
  .profile-panel__email { min-width: 0; max-width: 100%; white-space: normal; overflow-wrap: anywhere; word-break: break-word; }
  .profile-links { grid-column: 1 / -1; flex-wrap: nowrap; overflow-x: auto; padding: 10px 0 0; border-top: 1px solid var(--home-liquid-border, var(--border-glass)); border-left: 0; scrollbar-width: none; -webkit-mask-image: var(--edge-fade-x); mask-image: var(--edge-fade-x); }
  .profile-links::-webkit-scrollbar { display: none; }
  .profile-link { flex: 0 0 auto; }
  .profile-story { grid-template-columns: 1fr; gap: 20px; }
  .profile-story { padding-block: 14px 16px; padding-inline: 0; }
  .profile-story .profile-panel__bio { line-height: 1.3; }
  .profile-story .profile-panel__tags { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .profile-panel__tech { align-items: flex-start; flex-direction: column; gap: 8px; padding-top: 10px; }
}
@media (min-width: 1200px) {
  .profile-story { grid-template-columns: minmax(0, 68fr) minmax(0, 32fr); }
}
@media (min-width: 769px) and (max-width: 1199px) {
  .profile-story { grid-template-columns: minmax(0, 60fr) minmax(0, 40fr); gap: clamp(22px, 4vw, 42px); }
}
@media (max-width: 390px) {
  .profile-panel { padding-inline: 2px; }
  .profile-identity { gap: 8px; }
  .profile-identity .profile-panel__avatar { width: 64px; height: 64px; }
  .profile-panel__email { font-size: .66rem; }
}

/* A1 identity rail + A2 story/signal hierarchy. */
.profile-links {
  gap: 15px;
  padding-left: 18px;
}

.profile-link {
  min-height: 28px;
  padding: 3px 0;
  border: 0;
  border-bottom: 1px solid transparent;
  border-radius: 0;
  background: transparent;
}

/* 触控目标：社交链接已改为下划线文本样式，28px 高在手机上点不准。
   放在这条基础规则之后，避免被上面的 min-height 覆盖。 */
@media (max-width: 768px) {
  .profile-link {
    min-height: 40px;
    padding-block: 8px;
  }
}

.profile-link:hover,
.profile-link:focus-visible {
  border-bottom-color: color-mix(in srgb, var(--color-primary) 55%, transparent);
  background: transparent;
  transform: none;
}

.profile-story__label,
.profile-signals__title {
  display: block;
  color: var(--color-primary);
  font: 600 .8rem/1.2 var(--font-family-mono);
  letter-spacing: .14em;
  text-transform: uppercase;
}

.profile-story__label {
  margin-bottom: 14px;
}

.profile-panel__signals {
  min-width: 0;
}

.profile-signals__title {
  margin-bottom: 2px;
}

.profile-story .profile-panel__tags {
  margin-top: 0;
}

.profile-story .tag-card {
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr);
  align-items: start;
  gap: 10px;
  min-height: 62px;
  padding: 12px 0 10px;
}

/* 数字序号：mono 体呼应面板的 terminal 语言（CURRENT SIGNALS/TOOLBOX 眉线），
   静息半透明可读，悬停点亮为主题色；显式压掉基础规则残留的
   椭圆橙色背景（border-radius:50% 徽章样式在 auto 尺寸下会走形） */
.profile-story .tag-card__number {
  width: auto;
  height: auto;
  justify-content: flex-start;
  background: transparent;
  border-radius: 0;
  color: color-mix(in srgb, var(--text-main) 48%, transparent);
  font: 600 1.15rem/1.6 'JetBrains Mono', monospace;
  letter-spacing: 0.04em;
  transition: color 0.25s ease;
}

.profile-story .tag-card:hover .tag-card__number {
  background: transparent;
  color: var(--color-primary);
}

.profile-story .tag-card__title {
  font: 500 1rem/1.2 var(--font-family-display-serif);
}

.profile-story .tag-card__subtitle {
  margin-top: 5px;
  font-size: .8rem;
  line-height: 1.45;
  white-space: normal;
  overflow: visible;
  text-overflow: clip;
}

.profile-panel__tech .tech-label {
  color: var(--text-main);
  font: 600 .8rem/1.2 var(--font-family-mono);
  letter-spacing: .14em;
}

.profile-panel__tech .tech-tag {
  padding: 3px 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  font: 600 .82rem/1.2 var(--font-family-mono);
}

@media (max-width: 768px) {
  .profile-links {
    gap: 14px;
    padding-top: 12px;
  }

  .profile-story .profile-panel__tags {
    gap: 0 18px;
  }

  .profile-panel__tech .tech-tags {
    width: 100%;
  }

  /* 纵向预算收尾：这两条必须排在基础 .profile-story .tag-card 规则之后才能生效 */
  .profile-story .tag-card {
    min-height: 52px;
    padding: 10px 0 8px;
  }
}

/* 宽屏时让档案成为完整的单层工作面，并把叙事区置于可用高度中心。 */
@media (min-width: 769px) {
  .profile-panel {
    max-width: 1400px;
    min-height: clamp(390px, 54dvh, 600px);
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
  }

  .profile-story {
    align-content: center;
  }
}

/* 完整介绍跳转：叙事区尾部的文本链接，mono 体呼应面板的 terminal 眉线语言 */
.profile-about-more {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 22px;
  padding: 0 0 3px;
  border: 0;
  border-bottom: 1px solid color-mix(in srgb, var(--color-primary) 35%, transparent);
  background: transparent;
  color: var(--color-primary);
  font: 600 0.84rem/1.4 var(--font-family-mono);
  letter-spacing: 0.1em;
  cursor: pointer;
  scale: 1;
  translate: var(--mag-x, 0) var(--mag-y, 0);
  transition:
    color 0.25s ease,
    border-color 0.25s ease,
    scale var(--press-out) var(--ease-spring),
    translate var(--magnetic-return, 0.32s) var(--ease-spring);
}

.profile-about-more:hover,
.profile-about-more:focus-visible {
  color: var(--color-primary);
  border-bottom-color: var(--color-primary);
}

.profile-about-more:active {
  scale: var(--press-sink);
  transition-duration: var(--press-in);
  transition-timing-function: var(--ease-standard);
}

.profile-about-more :deep(svg) {
  transition: transform 0.25s var(--ease-out-expo);
}

.profile-about-more:hover :deep(svg),
.profile-about-more:focus-visible :deep(svg) {
  transform: translateX(4px);
}

@media (max-width: 768px) {
  .profile-about-more {
    /* 档案卡在移动端纵向预算本就吃紧（见上文 703px 实测注释），按钮让出每一像素 */
    margin-top: 10px;
    font-size: 0.76rem;
  }
}

/* 档案按身份 → 主叙事 → 诗句 → 能力目录阅读，诗句只保留一份。 */
.profile-panel { max-width: none; }
.profile-panel::after { display: none; }
.profile-story { grid-template-columns: minmax(0, 1.6fr) minmax(0, 0.85fr); gap: var(--spacing-2xl); }
.profile-story__copy { padding-top: 0; min-width: 0; }
.profile-story .profile-panel__bio {
  margin: 0;
  max-width: 22em;
  font-size: clamp(1.75rem, 2.8vw, 2.6rem);
  line-height: 1.4;
  text-wrap: pretty;
  overflow-wrap: anywhere;
}
.profile-panel__poem { margin: var(--spacing-lg) 0 0; }
.profile-story .profile-panel__tags { grid-template-columns: minmax(0, 1fr); }
.profile-story .tag-card { grid-template-columns: 32px minmax(0, 1fr); padding-block: var(--spacing-sm); min-height: 56px; }
.profile-story .tag-card__title { white-space: normal; overflow-wrap: anywhere; }
.profile-panel__tech, .profile-panel__tech .tech-tags { min-width: 0; }
.profile-panel__tech .tech-tags { gap: var(--spacing-md); }
@media (min-width: 769px) {
  .profile-panel { min-height: clamp(440px, 56dvh, 560px); }
  .profile-identity { grid-template-columns: auto minmax(0, 1fr) minmax(0, 1.3fr); gap: var(--spacing-lg); padding-bottom: var(--spacing-lg); }
  .profile-status { grid-column: 2 / -1; }
  .profile-identity .profile-panel__username { font-size: clamp(1.5rem, 2.2vw, 2rem); }
  .profile-links { justify-content: flex-end; gap: var(--spacing-sm) var(--spacing-md); }
  .profile-story { padding-block: var(--spacing-xl); }
}
@media (max-width: 1024px) {
  .profile-story { gap: var(--spacing-lg); }
  .profile-story .profile-panel__bio { font-size: clamp(1.5rem, 2.8vw, 2rem); }
}
@media (max-width: 768px) {
  .profile-panel { padding: 0; }
  .profile-identity .profile-panel__avatar { grid-row: 1; }
  .profile-story { grid-template-columns: minmax(0, 1fr); gap: var(--spacing-md); padding-block: var(--spacing-md); }
  .profile-story .profile-panel__tags { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 var(--spacing-md); }
  .profile-story .tag-card { grid-template-columns: 24px minmax(0, 1fr); gap: var(--spacing-sm); }
  .profile-panel__poem { margin-top: var(--spacing-md); }
  .profile-links { padding-left: 0; }
  .profile-panel__tech { flex-direction: row; align-items: center; gap: var(--spacing-md); }
  .profile-panel__tech .tech-label { flex: 0 0 auto; }
  .profile-panel__tech .tech-tags { flex: 1; width: 0; }
  .profile-about-more { min-height: 40px; margin-top: var(--spacing-sm); }
}
</style>
