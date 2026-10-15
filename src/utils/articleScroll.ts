/** 正文目录、深链接与历史恢复使用同一顶栏让位距离。 */
export function articleHeadingTop(element: HTMLElement): number {
  const cssOffset = Number.parseFloat(getComputedStyle(element).scrollMarginTop) || 80;
  const topbar = document.querySelector('.site-topbar:not(.site-topbar--focused) .site-topbar__frame');
  const offset = Math.max(cssOffset, topbar ? topbar.getBoundingClientRect().bottom + 12 : 0);
  return Math.max(0, element.getBoundingClientRect().top + window.scrollY - offset);
}

/** 路由确认早于正文完成；等待装饰及入场完成，用户操作或切页时立即放弃。 */
export function waitForArticleLayout(slug: string, isCurrent: () => boolean): Promise<boolean> {
  return new Promise(resolve => {
    const deadline = Date.now() + 20_000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let finished = false;
    const finish = (ready: boolean) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      for (const name of ['wheel', 'touchstart', 'pointerdown']) window.removeEventListener(name, cancel);
      window.removeEventListener('keydown', onKeydown);
      resolve(ready);
    };
    const cancel = () => finish(false);
    const onKeydown = (event: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Tab'].includes(event.key)) cancel();
    };
    const check = () => {
      if (!isCurrent() || Date.now() >= deadline) return finish(false);
      const root = document.querySelector<HTMLElement>(`.blog-detail[data-article-slug="${CSS.escape(slug)}"]`);
      if (root?.dataset.articleFailed === 'true') return finish(false);
      if (root?.dataset.articleReady === 'true') return finish(true);
      timer = setTimeout(check, 40);
    };
    for (const name of ['wheel', 'touchstart', 'pointerdown']) window.addEventListener(name, cancel, { passive: true });
    window.addEventListener('keydown', onKeydown);
    check();
  });
}
