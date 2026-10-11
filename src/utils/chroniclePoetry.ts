export interface ChronicleYearPrelude {
  inscription: string;
  poem: string;
  highlight: string;
}

// 原创卷首题诗，只是阅读氛围，不作为历史事件或古诗引文入册。
const YEAR_PRELUDES: Record<string, Omit<ChronicleYearPrelude, 'inscription'> & { chapter: string }> = {
  '2025': { chapter: '初卷', poem: '灯火初明，弦声写下第一页。', highlight: '第一页' },
  '2026': { chapter: '续章', poem: '岁序渐深，弦声仍向远山去。', highlight: '弦声' },
};
const YEAR_DIGITS = '〇一二三四五六七八九';
const NEXT_PRELUDE = { chapter: '续页', poem: '岁月添页，弦声在此留痕。', highlight: '留痕' };

export function chronicleYearPrelude(year: string): ChronicleYearPrelude | null {
  // 未发布和无日期记录不推测年份；将来的年份仍有可读的卷首。
  if (!/^[1-9]\d{3}$/.test(year)) return null;
  const prelude = YEAR_PRELUDES[year] ?? NEXT_PRELUDE;
  const yearText = Array.from(year, digit => YEAR_DIGITS[Number(digit)]).join('');
  return {
    inscription: `${yearText}年 · ${prelude.chapter}`,
    poem: prelude.poem,
    highlight: prelude.highlight,
  };
}
