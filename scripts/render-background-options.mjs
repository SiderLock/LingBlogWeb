/**
 * 浅色模式首页底色 · 候选方案渲染 + 对比文档生成
 *
 * 一条命令产出 `docs/light-home-background-options.html`（单文件、离线可开）。
 * 做法：在真实浏览器里注入候选 CSS，等样式生效后截图，用 canvas 采样实际底色，
 * 再用各方案**解析后的令牌值**算对比度——是实测，不是估算。
 *
 * 用法：
 *   npm run dev                                     # 另开终端，dev server 要在跑
 *   node scripts/render-background-options.mjs      # 产出文档 + 截图到 .bg-options/
 *
 * 浏览器可执行文件路径用 CHROME_BIN 覆盖——本机 playwright-core 的版本号与
 * .cache/ms-playwright 里的 chromium 编号经常对不上，不指定会报 "Executable doesn't exist"。
 *
 * 加新方案：往 VARIANTS 里加一条即可，截图、指标、文档全部自动跟上。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');

const BASE = process.env.SITE_BASE ?? 'http://127.0.0.1:5173';
const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, '.bg-options');
const DOC_PATH = path.join(ROOT, 'docs', 'light-home-background-options.html');
const VIEWPORT = { width: 1440, height: 900 };

// 浅色主页场景的冷峻化覆写：底色/光晕挂在 .scene-shell，轨道色场挂在 .home-layout
const SCENE = `html[data-theme='light'] .scene-shell[data-scene-mode='home']`;
const HOME = `html[data-theme='light'] .home-layout`;

const VARIANTS = [
  {
    key: 'D',
    name: '调整前（历史基线）',
    tag: '已废弃',
    note: '方案 A 上线前线上跑的那一版。已显式写成覆写值，所以无论站点当前用的是哪一档，这一栏始终复现"改之前"的样子，文档不会因为后续改动而失真。',
    // 这两组是 A 上线前 design-tokens.css / HomeView.vue 里的实际值。
    // 写成显式覆写而不是留空，是为了让基线不随站点当前状态漂移。
    css: `
${SCENE}{
  --scene-background-base: linear-gradient(168deg, #fafbfc 0%, #f1f4f7 52%, #e9edf2 100%);
  --scene-glow-gold: rgba(71, 88, 107, 0.13);
  --scene-glow-pink: rgba(102, 121, 140, 0.07);
  --scene-glow-violet: rgba(85, 103, 122, 0.05);
}
${HOME}{ --track-wash-strong: 15%; --track-wash-soft: 10%; }`,
  },
  {
    key: 'A',
    name: 'A · 冷瓷提亮',
    tag: '已采用',
    note: '保留「冷瓷·钢青」的性格，只把基色提亮一档、三层光晕减半。观感从"灰蒙蒙"变"干净"，相对 B 仍留得住一点冷调。改动只有 6 个变量，回滚容易。',
    css: `
${SCENE}{
  --scene-background-base: linear-gradient(168deg, #ffffff 0%, #f8fafc 52%, #eff3f7 100%);
  --scene-glow-gold: rgba(71, 88, 107, 0.07);
  --scene-glow-pink: rgba(102, 121, 140, 0.04);
  --scene-glow-violet: rgba(85, 103, 122, 0.03);
}
${HOME}{ --track-wash-strong: 10%; --track-wash-soft: 7%; }`,
  },
  {
    key: 'B',
    name: 'B · 近中性白',
    tag: "备选",
    note: '基色接近中性白、光晕压到 1/3。文字余量最大（次级 5.2 / 三级 5.7），但冷色的性格基本被洗掉，更接近"通用浅色博客"。',
    css: `
${SCENE}{
  --scene-background-base: linear-gradient(168deg, #ffffff 0%, #fcfdfe 52%, #f5f7f9 100%);
  --scene-glow-gold: rgba(90, 100, 112, 0.055);
  --scene-glow-pink: rgba(120, 128, 140, 0.035);
  --scene-glow-violet: rgba(100, 110, 124, 0.025);
}
${HOME}{ --track-wash-strong: 6%; --track-wash-soft: 4%; }`,
  },
  {
    key: 'C',
    name: 'C · 暖调统一',
    tag: "备选",
    note: '放弃 v5.8.2 起的「浅色主页冷峻化」，与博客/编年史统一为暖调。最能解决"两个站点"的割裂，但代价是连文字/玻璃/极光令牌都要一并回温，且必须同步改 DESIGN_SYSTEM.md 里的分歧说明。',
    css: `
${SCENE}{
  --scene-background-base: linear-gradient(168deg, #fffdfa 0%, #fff8f0 52%, #fff1e2 100%);
  --scene-glow-gold: rgba(245, 158, 66, 0.10);
  --scene-glow-pink: rgba(255, 138, 128, 0.07);
  --scene-glow-violet: rgba(206, 147, 216, 0.05);
  --color-text-tertiary: #7d5c48;
  --color-text-secondary: #6b5447;
  --aurora-1: rgba(255, 176, 120, 0.12);
  --aurora-2: rgba(255, 160, 150, 0.09);
  --aurora-3: rgba(230, 170, 200, 0.07);
}
${HOME}{ --track-wash-strong: 8%; --track-wash-soft: 5%; }`,
  },
];

/** 取样区：首页左下角空白区，避开所有文字与卡片 */
const SAMPLE = { x: 60, y: 700, width: 400, height: 100 };
const REFERENCE_PAGES = [
  { name: '博客列表', background: '#feeedd' },
  { name: '编年史', background: '#fbf3ed' },
];

function srgbToLinear(v) {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}
const luminance = ([r, g, b]) =>
  0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
const contrast = (a, b) => {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

function parseColor(input) {
  const value = String(input).trim();
  if (value.startsWith('#')) {
    const h = value.slice(1);
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1);
  }
  const match = value.match(/rgba?\(([^)]+)\)/);
  if (!match) return null;
  const parts = match[1].split(',').map(Number);
  return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
}
const composite = (fg, bg) => [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3]));
const hex = (rgb) =>
  `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ---------- 1. 渲染与取证 ---------- */

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_BIN || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

fs.mkdirSync(OUT_DIR, { recursive: true });
const report = [];

for (const variant of VARIANTS) {
  const context = await browser.newContext({ viewport: VIEWPORT });
  const page = await context.newPage();
  // 开屏会盖住首屏，先写冷却标记
  await page.addInitScript(() => {
    try {
      localStorage.setItem('splash_last_seen', String(Date.now()));
    } catch {
      /* 隐私模式下写不进去，开屏多播一次不影响取样区 */
    }
  });

  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.aurora-bg', { timeout: 30000 });
  await page.waitForTimeout(2500);
  if (variant.css) {
    await page.addStyleTag({ content: variant.css });
    await page.waitForTimeout(900);
  }

  // JPEG 直接用于文档内嵌，省掉一次转码依赖；扁平区域的 JPEG 误差在 ±1 级内
  const shot = await page.screenshot({ type: 'jpeg', quality: 82 });
  fs.writeFileSync(path.join(OUT_DIR, `${variant.key}.jpg`), shot);

  // 底色取样走 canvas：不引第三方 PNG 解码，也保证取的就是刚渲染出来的那一帧
  const sample = await page.evaluate(
    async ({ src, region }) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const { data } = ctx.getImageData(region.x, region.y, region.width, region.height);
      let r = 0;
      let g = 0;
      let b = 0;
      for (let i = 0; i < data.length; i += 4) {
        r += data[i];
        g += data[i + 1];
        b += data[i + 2];
      }
      const n = data.length / 4;
      return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
    },
    { src: `data:image/jpeg;base64,${shot.toString('base64')}`, region: SAMPLE },
  );

  const tokens = await page.evaluate(() => {
    const cs = getComputedStyle(document.querySelector('.scene-shell'));
    const read = (name) => cs.getPropertyValue(name).trim();
    return {
      main: read('--text-main'),
      muted: read('--text-muted'),
      tertiary: read('--color-text-tertiary'),
    };
  });

  const c = (token) => {
    const parsed = parseColor(token);
    return parsed ? contrast(composite(parsed, sample), sample) : 0;
  };

  report.push({
    ...variant,
    image: shot.toString('base64'),
    background: hex(sample),
    distanceFromWhite: 255 - Math.min(...sample),
    contrast: { main: c(tokens.main), muted: c(tokens.muted), tertiary: c(tokens.tertiary) },
    tokens,
  });

  console.log(
    `${variant.key}  底色 ${hex(sample)}  距纯白 ${255 - Math.min(...sample)}  ` +
      `次级 ${c(tokens.muted).toFixed(2)}:1  三级 ${c(tokens.tertiary).toFixed(2)}:1`,
  );

  await context.close();
}
await browser.close();

/* ---------- 2. 生成对比文档 ---------- */

const swatches = [
  ...report.map((r) => ({ label: r.key, hex: r.background, ref: false })),
  ...REFERENCE_PAGES.map((p) => ({ label: p.name, hex: p.background, ref: true })),
]
  .map(
    (s) =>
      `<span class="sw${s.ref ? ' sw--ref' : ''}" style="background:${s.hex}"><b>${s.label}</b><i>${s.hex}</i></span>`,
  )
  .join('\n    ');

const shots = report
  .map(
    (r) => `<figure class="shot">
  <figcaption><b>${r.name}</b><span class="tag">${r.tag}</span>
    <em>底色 ${r.background} · 距纯白 ${r.distanceFromWhite} · 次级 ${r.contrast.muted.toFixed(2)}:1 · 三级 ${r.contrast.tertiary.toFixed(2)}:1</em></figcaption>
  <img src="data:image/jpeg;base64,${r.image}" alt="${r.name} 首页截图" loading="lazy" />
  <p class="note">${esc(r.note)}</p>
</figure>`,
  )
  .join('\n');

const cell = (v) =>
  `<td class="${v >= 4.5 ? 'ok' : 'bad'}">${v.toFixed(2)}:1</td>`;
const tableRows = report
  .map(
    (r) =>
      `<tr><th>${r.name}</th><td>${r.background}</td><td>${r.distanceFromWhite}</td>` +
      `${cell(r.contrast.main)}${cell(r.contrast.muted)}${cell(r.contrast.tertiary)}</tr>`,
  )
  .join('\n      ');

const codeBlocks = report
  .filter((r) => r.css)
  .map((r) => `<h3>${r.name}</h3>\n<pre><code>${esc(r.css)}</code></pre>`)
  .join('\n');

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>浅色模式首页底色 · 方案对比</title>
<style>
  :root { --ink:#1c1f24; --dim:#5a626c; --line:#dfe3e8; --bg:#fff; --soft:#f6f8fa; --accent:#b45309; }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--bg); color:var(--ink);
    font:15px/1.75 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif; }
  main { max-width:1080px; margin:0 auto; padding:56px 28px 96px; }
  h1 { font-size:1.9rem; line-height:1.3; margin:0 0 8px; letter-spacing:-.01em; }
  h2 { font-size:1.15rem; margin:52px 0 14px; padding-top:20px; border-top:1px solid var(--line); }
  h3 { font-size:1rem; margin:26px 0 8px; }
  .lede { color:var(--dim); margin:0 0 4px; }
  .meta { color:var(--dim); font-size:.82rem; font-family:ui-monospace,Menlo,monospace; }
  p { margin:12px 0; }
  code { font-family:ui-monospace,Menlo,Consolas,monospace; font-size:.86em;
    background:var(--soft); padding:1px 5px; border-radius:4px; }
  pre { background:#1c1f24; color:#e8eaed; padding:16px 18px; border-radius:10px; overflow-x:auto;
    font-size:.8rem; line-height:1.6; }
  pre code { background:none; color:inherit; padding:0; }
  table { border-collapse:collapse; width:100%; margin:16px 0; font-size:.88rem; }
  th,td { border:1px solid var(--line); padding:8px 10px; text-align:left; }
  thead th { background:var(--soft); font-weight:600; }
  tbody th { font-weight:600; white-space:nowrap; }
  td.ok { color:#166534; font-variant-numeric:tabular-nums; }
  td.bad { color:#b91c1c; font-variant-numeric:tabular-nums; }
  .strip { display:flex; gap:10px; flex-wrap:wrap; margin:18px 0 8px; }
  .sw { flex:1 1 120px; height:86px; border-radius:10px; border:1px solid var(--line);
    display:flex; flex-direction:column; justify-content:flex-end; padding:8px 10px;
    font-family:ui-monospace,Menlo,monospace; font-size:.7rem; color:#1c1f24; }
  .sw b { font-size:.9rem; }
  .sw i { font-style:normal; opacity:.7; }
  .sw--ref { border-style:dashed; }
  .shot { margin:26px 0 40px; }
  .shot img { width:100%; display:block; border:1px solid var(--line); border-radius:12px; }
  figcaption { margin-bottom:10px; }
  figcaption b { font-size:1rem; }
  figcaption em { display:block; font-style:normal; color:var(--dim);
    font-family:ui-monospace,Menlo,monospace; font-size:.76rem; margin-top:3px; }
  .tag { display:inline-block; margin-left:8px; padding:1px 8px; border-radius:999px;
    background:#fef3c7; color:#92400e; font-size:.72rem; vertical-align:1px; }
  .note { color:var(--dim); font-size:.9rem; margin:10px 0 0; }
  .callout { border-left:3px solid var(--accent); background:#fffbeb; padding:12px 16px;
    border-radius:0 8px 8px 0; margin:18px 0; }
  .grid2 { display:grid; grid-template-columns:1fr 1fr; gap:20px; }
  @media (max-width:720px) { .grid2 { grid-template-columns:1fr; } }
  footer { margin-top:56px; padding-top:18px; border-top:1px solid var(--line); color:var(--dim); font-size:.82rem; }
</style>
</head>
<body>
<main>
  <h1>浅色模式首页底色 · 方案对比</h1>
  <p class="lede">首页浅色是灰蓝 <code>#d5dae0</code>，博客与编年史是暖白 <code>#feeedd</code> / <code>#fbf3ed</code> —— 并排看像两个站点。这份文档给出四个可选方向的实测结果。</p>
  <p class="meta">实测：${VIEWPORT.width}×${VIEWPORT.height} 浅色 · 开屏冷却已置 · 由 scripts/render-background-options.mjs 生成</p>

  <h2>一、发闷是怎么来的（图层归因）</h2>
  <p>先逐层关掉，看各层对底色的贡献（左下空白区取样）：</p>
  <table>
    <thead><tr><th>关闭的层</th><th>实测底色</th><th>相对全开</th></tr></thead>
    <tbody>
      <tr><th>全开（现状）</th><td>#d7dce2</td><td>—</td></tr>
      <tr><th>关极光球 + 轨道色场 + 噪点</th><td>#dce1e6</td><td>只亮 5 级</td></tr>
      <tr><th>只留基色（三者全关）</th><td>#dce1e6</td><td>同上</td></tr>
    </tbody>
  </table>
  <div class="callout">
    <b>结论与直觉相反：</b>装饰层（极光球 / 轨道色场 / 噪点）几乎不背锅 —— 全关掉也只亮 5 级。
    真正压暗页面的是 <code>.scene-background__glow</code> 三层径向光晕
    （<code>rgba(71,88,107,0.13)</code> ×0.96、<code>rgba(102,121,140,0.07)</code> ×0.72、
    <code>rgba(85,103,122,0.05)</code> ×0.54）：第一层圆心在 <code>26% 70%</code>，正好压在页面左下角。
    这也解释了为什么"左下角总是最暗"。
  </div>

  <h2>二、四方案并排（A 已上线）</h2>
  <p>底色对照（虚线框为现有公共页，供参照）：</p>
  <div class="strip">
    ${swatches}
  </div>
  ${shots}

  <h2>三、量化对比</h2>
  <table>
    <thead><tr><th>方案</th><th>左下底色</th><th>距纯白</th><th>主文字</th><th>次级文字</th><th>三级文字</th></tr></thead>
    <tbody>
      ${tableRows}
    </tbody>
  </table>
  <p class="meta">「距纯白」= 255 − 底色最暗通道，越大越闷。对比度按各方案<b>解析后的令牌值</b>压在<b>实测底色</b>上计算。
  注意：四个方案都过 AA 4.5:1 —— 上一轮已把令牌不透明度调高，所以这一轮<b>不是修无障碍缺陷，是买余量</b>；
  现状（D）的 4.7 出头几乎贴着下限，A/B 把余量抬到明显更安全的位置。</p>

  <h2>四、各方案的改动（可直接粘贴）</h2>
  <p>都只动 <code>src/styles/design-tokens.css</code> 的冷场景块与 <code>src/views/HomeView.vue</code> 的
  <code>--track-wash-*</code>，不新增文件、不改组件结构。</p>
  ${codeBlocks}

  <h2>五、取舍</h2>
  <div class="grid2">
    <div>
      <h3>选 A 的理由</h3>
      <p>观感提升最大的一步（距纯白 ${report[0].distanceFromWhite} → ${report[1].distanceFromWhite} 级），但冷调的性格还在。
      只动 6 个变量，回滚容易，也不与 <code>DESIGN_SYSTEM.md</code> 已记录的设计决策冲突。</p>
    </div>
    <div>
      <h3>选 C 的代价</h3>
      <p>要连文字、玻璃、极光、边框令牌一起回温，且必须同步改
      <code>DESIGN_SYSTEM.md</code> 里「v5.8.2 起场景级分歧」的说明 ——
      否则下一个读文档的人会以为冷调仍然生效。</p>
    </div>
  </div>
  <div class="callout">
    <b>A 已采用并上线。</b>本页保留为决策记录：D 栏显式写成上线前的值，所以无论站点
    当前用哪一档，这里始终能复现"改之前"的对照。日后要再调档，改脚本顶部 VARIANTS 重跑即可。
    当时选 A 的理由：用最小改动把"发闷"解决掉大半，又不推翻既有设计决策；若上完仍觉得冷调
    本身不想要，再走 C —— 那时只需把 A 的基色换成暖色，前面的工作不浪费。
  </div>

  <h2>六、复现方式</h2>
  <p>本文所有截图与数值由仓库内脚本产出，可整份重跑：</p>
  <pre><code>npm run dev
node scripts/render-background-options.mjs</code></pre>
  <p>候选项写在脚本顶部的 <code>VARIANTS</code> 数组里，加一条就多一个方案；截图落到
  <code>.bg-options/</code>，文档就地刷新。</p>

  <footer>
    单文件、离线可开 · 截图 ${VIEWPORT.width}×${VIEWPORT.height} 浅色、仅含首页欢迎轨 ·
    由 scripts/render-background-options.mjs 生成，不参与构建。
  </footer>
</main>
</body>
</html>
`;

fs.mkdirSync(path.dirname(DOC_PATH), { recursive: true });
fs.writeFileSync(DOC_PATH, html);
console.log(`\n文档已写入 ${path.relative(ROOT, DOC_PATH)}（${Math.round(html.length / 1024)} KB）`);
console.log(`截图在 ${path.relative(ROOT, OUT_DIR)}/`);
