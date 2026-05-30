interface PageMeta {
  title: string;
  description?: string;
  image?: string;
  type?: 'website' | 'article';
  url?: string;
}

const SITE_NAME = '翎巡の避风港';
const DEFAULT_DESCRIPTION = '翎巡的个人主页、博客、项目记录与网站编年史。';

function setMeta(selector: string, attributes: Record<string, string>, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(selector);
  if (!element) {
    element = document.createElement('meta');
    Object.entries(attributes).forEach(([key, value]) => element?.setAttribute(key, value));
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

function setLink(selector: string, attributes: Record<string, string>) {
  let element = document.head.querySelector<HTMLLinkElement>(selector);
  if (!element) {
    element = document.createElement('link');
    document.head.appendChild(element);
  }
  Object.entries(attributes).forEach(([key, value]) => element?.setAttribute(key, value));
}

export function setPageMeta(meta: PageMeta) {
  const title = meta.title === SITE_NAME ? SITE_NAME : `${meta.title} | ${SITE_NAME}`;
  const description = meta.description?.trim() || DEFAULT_DESCRIPTION;
  const url = meta.url || window.location.href;
  const type = meta.type || 'website';

  document.title = title;
  setMeta('meta[name="description"]', { name: 'description' }, description);
  setMeta('meta[property="og:title"]', { property: 'og:title' }, title);
  setMeta('meta[property="og:description"]', { property: 'og:description' }, description);
  setMeta('meta[property="og:type"]', { property: 'og:type' }, type);
  setMeta('meta[property="og:url"]', { property: 'og:url' }, url);
  setMeta('meta[name="twitter:card"]', { name: 'twitter:card' }, meta.image ? 'summary_large_image' : 'summary');
  setMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, title);
  setMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, description);
  setLink('link[rel="canonical"]', { rel: 'canonical', href: url });

  if (meta.image) {
    const imageUrl = new URL(meta.image, window.location.origin).href;
    setMeta('meta[property="og:image"]', { property: 'og:image' }, imageUrl);
    setMeta('meta[name="twitter:image"]', { name: 'twitter:image' }, imageUrl);
  }
}

export function resetPageMeta() {
  setPageMeta({
    title: SITE_NAME,
    description: DEFAULT_DESCRIPTION,
    type: 'website',
  });
}
