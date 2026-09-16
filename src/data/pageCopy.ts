export interface ResolvedPageCopy {
  about: {
    eyebrow: string;
    supportingText: string;
    statusText: string;
    highlightText: string;
    aboutMoreLabel: string;
  };
  blog: {
    eyebrow: string;
    title: string;
    intro: string;
  };
  friends: {
    title: string;
    intro: string;
  };
  chronicle: {
    coverEyebrow: string;
    coverTitle: string;
    coverIntro: string;
    openLabel: string;
    scoreTitle: string;
    scoreHighlightText: string;
  };
}

/**
 * Display copy used when older config files do not yet include pageCopy.
 * Functional controls, accessibility labels, and error messages stay in their components.
 */
export const DEFAULT_PAGE_COPY: ResolvedPageCopy = {
  about: {
    eyebrow: '关于我',
    supportingText: '在代码与创意之间寻找平衡，用交互讲述故事。',
    statusText: '',
    highlightText: '交互',
    aboutMoreLabel: '阅读完整介绍',
  },
  blog: {
    eyebrow: 'LATEST POST',
    title: '博客',
    intro: '翎巡的博客文章列表',
  },
  friends: {
    title: '友链',
    // 面向访客的措辞：旧文案"在管理后台添加友链。"是给站长看的操作提示，
    // 空态时直接暴露在公开页面上，读者会以为看到了后台。
    intro: '这里还没有友链，欢迎来交换链接。',
  },
  chronicle: {
    coverEyebrow: 'repository / changelog',
    coverTitle: '网站编年史',
    coverIntro: '记录这个空间的每一次迭代与进化',
    openLabel: '启动时光机',
    scoreTitle: 'Life & Code Commits_',
    scoreHighlightText: 'Code',
  },
};
