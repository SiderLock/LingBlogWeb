import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
//阅读界面优化
export type FontSize = 'small' | 'medium' | 'large' | 'xlarge';     //设置字体大小
export type LineHeight = 'compact' | 'normal' | 'relaxed' | 'loose'; //设置粗细
//默认值
export const useReadingStore = defineStore('reading', () => {
  const fontSize = ref<FontSize>('medium');
  const lineHeight = ref<LineHeight>('normal');
  const isReadingMode = ref(false);
//定义不同大小的具体值
  const fontSizeMap: Record<FontSize, string> = {
    small: '14px',
    medium: '16px',
    large: '18px',
    xlarge: '20px',
  };

  const lineHeightMap: Record<LineHeight, string> = {
    compact: '1.5',
    normal: '1.75',
    relaxed: '2',
    loose: '2.25',
  };

  // 从 localStorage 加载设置
  function loadSettings() {
    const savedFontSize = localStorage.getItem('reading-font-size') as FontSize;
    const savedLineHeight = localStorage.getItem('reading-line-height') as LineHeight;

    if (savedFontSize && Object.keys(fontSizeMap).includes(savedFontSize)) {
      fontSize.value = savedFontSize;
    }
    if (savedLineHeight && Object.keys(lineHeightMap).includes(savedLineHeight)) {
      lineHeight.value = savedLineHeight;
    }

    applySettings();
  }

  // 应用设置到根元素
  function applySettings() {
    document.documentElement.style.setProperty('--reading-font-size', fontSizeMap[fontSize.value]);
    document.documentElement.style.setProperty('--reading-line-height', lineHeightMap[lineHeight.value]);
    document.documentElement.classList.toggle('reading-mode', isReadingMode.value);
  }

  // 设置字体大小
  function setFontSize(size: FontSize) {
    fontSize.value = size;
    localStorage.setItem('reading-font-size', size);
    applySettings();
  }

  // 设置行高
  function setLineHeight(height: LineHeight) {
    lineHeight.value = height;
    localStorage.setItem('reading-line-height', height);
    applySettings();
  }

  // 切换阅读模式
  function toggleReadingMode() {
    isReadingMode.value = !isReadingMode.value;
    applySettings();
  }

  // 监听变化
  watch([fontSize, lineHeight, isReadingMode], () => {
    applySettings();
  });

  return {
    fontSize,
    lineHeight,
    isReadingMode,
    fontSizeMap,
    lineHeightMap,
    loadSettings,
    setFontSize,
    setLineHeight,
    toggleReadingMode,
  };
});
