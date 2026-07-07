import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { compression } from 'vite-plugin-compression2';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const isProd = mode === 'production';

  return {
    plugins: [
      vue(),

      // ── 产物压缩：构建时生成 .gz + .br 预压缩文件 ──────────────────
      // 配合 Express/Nginx 静态文件中间件，传输层直接发送预压缩文件，
      // 省去运行时压缩的 CPU 开销，JS/CSS 体积可缩减 70-85%。
      compression({
        algorithms: ['gz', 'br'],
        threshold: 1024, // 仅压缩 > 1KB 的文件
        skipIfLargerOrEqual: true, // 压缩后更大则跳过（小文件 / 已压缩格式）
        exclude: [/\.(br|gz)$/, /\.(png|jpe?g|gif|webp|avif|ico|woff2?|ttf|eot|otf)$/],
      }),
    ],

    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },

    build: {
      // 生产环境关闭 SourceMap（节省内存 + 减小产物体积）
      sourcemap: false,
      // 单 chunk 超过 600KB 时发出警告（便于发现意外的体积膨胀）
      chunkSizeWarningLimit: 600,

      // ── 生产环境清理：Terser 剔除 console.log + debugger ──────────
      // Vite 8 的 Oxc 压缩器暂未暴露 dropConsole 配置入口，
      // 生产构建切换到 Terser 压缩器并启用 drop_console + drop_debugger。
      // dev 仍用默认 Oxc 压缩器（仅 build 阶段受影响，dev server 不压缩）。
      minify: isProd ? 'terser' : 'oxc',
      terserOptions: {
        compress: {
          drop_console: isProd,
          drop_debugger: isProd,
        },
      },

      rollupOptions: {
        output: {
          // ── 依赖分包：将重型依赖拆分为独立 chunk ──────────────────
          // 首页只需加载 vue-core + primevue + vueuse，
          // tiptap（编辑器）和 markdown（博客渲染）按需加载。
          manualChunks(id) {
            if (!id.includes('node_modules')) return;

            // Vue 核心运行时 — 每个页面都需要，体积小且稳定
            if (
              id.includes('node_modules/vue/') ||
              id.includes('node_modules/@vue/') ||
              id.includes('node_modules/vue-router/') ||
              id.includes('node_modules/pinia/')
            ) {
              return 'vue-core';
            }

            // PrimeVue UI 组件库 — 全站通用
            if (
              id.includes('node_modules/primevue/') ||
              id.includes('node_modules/@primevue/')
            ) {
              return 'primevue';
            }

            // Tiptap 富文本编辑器 — 仅管理后台使用，首页不加载
            if (
              id.includes('node_modules/@tiptap/') ||
              id.includes('node_modules/tiptap-markdown/') ||
              id.includes('node_modules/tippy.js/')
            ) {
              return 'tiptap';
            }

            // Markdown 渲染 + 代码高亮 — 仅博客详情页
            // 注意：katex 和 @traptitech 已改为动态 import，
            // 不放入静态 chunk，让 Vite 自动拆为按需加载的独立 chunk
            if (
              id.includes('node_modules/markdown-it/') ||
              id.includes('node_modules/dompurify/') ||
              id.includes('node_modules/highlight.js/') ||
              id.includes('node_modules/lowlight/')
            ) {
              return 'markdown';
            }

            // Mermaid 图表 — 动态 import，确保独立 chunk
            if (id.includes('node_modules/mermaid/')) {
              return 'mermaid';
            }

            // KaTeX 数学公式 — 动态 import，不分配到静态 chunk
            // 让 Vite 自动拆为按需加载的独立 chunk（仅检测到 $...$ 时才拉取）
            if (
              id.includes('node_modules/katex/') ||
              id.includes('node_modules/@traptitech/')
            ) {
              return undefined;
            }

            // Motion (WAAPI) 动效引擎 — 首页 + 博客详情页使用
            if (id.includes('node_modules/motion/') || id.includes('node_modules/motion-dom/') || id.includes('node_modules/motion-utils/')) {
              return 'motion';
            }

            // Lenis 滚动物理引擎 — 首页使用
            if (id.includes('node_modules/lenis/')) {
              return 'lenis';
            }

            // VueUse 组合式函数库
            if (id.includes('node_modules/@vueuse/')) {
              return 'vueuse';
            }

            // 其余第三方依赖（howler / axios / dayjs / fuse.js / lucide 等）
            return 'vendor';
          },
        },
      },
    },

    server: {
      host: '0.0.0.0',
      proxy: {
        '/api': {
          target: 'http://localhost:4000',
          changeOrigin: true,
        },
      },
    },
  };
});
