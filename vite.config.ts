import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { compression } from 'vite-plugin-compression2';

/**
 * 是否跑在 WSL 挂载的 Windows 盘上（/mnt/c、/mnt/e …）。
 *
 * DrvFs 不把 inotify 事件跨这一层传上来，Vite 的文件监听会**静默失效**：
 * 改完源码浏览器仍拿旧模块，现象是「改了没生效」，极易误判成改错地方。
 * 轮询能救回来，但要持续遍历目录付 CPU 代价——所以只在检测到 DrvFs 时打开，
 * 原生 Linux 与 Windows 保持事件监听。可用 DEV_FORCE_POLLING=1/0 显式覆盖。
 */
const onDrvFs = process.platform === 'linux' && /^\/mnt\/[a-z]\//i.test(`${process.cwd()}/`);
const usePolling =
  process.env.DEV_FORCE_POLLING === '1' || (process.env.DEV_FORCE_POLLING !== '0' && onDrvFs);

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

      // 交给 Vite 8 / Rolldown 按动态 import 边界自动分包。
      // 手写 manualChunks 会让预加载辅助代码落入重型异步包，
      // 反而导致首页提前下载 Mermaid、Markdown 和 Tiptap。
    },

    server: {
      host: '0.0.0.0',
      // DrvFs 上退化为轮询；其余平台保持事件监听（见文件顶部的判定）
      watch: usePolling ? { usePolling: true, interval: 300 } : undefined,
      proxy: {
        '/api': {
          target: 'http://localhost:4000',
          changeOrigin: true,
        },
        '/media-cache': {
          target: 'http://localhost:4000',
          changeOrigin: true,
        },
        // Express 独占的三条爬虫路由。不代理的话它们会落进 Vite 的 SPA 兜底，
        // dev 下返回 index.html 而不是 XML/纯文本——curl 一验就是 200 text/html，
        // 很容易被当成后端路由坏了（生产由 Express 直接处理，没有这个问题）。
        '/rss.xml': { target: 'http://localhost:4000', changeOrigin: true },
        '/sitemap.xml': { target: 'http://localhost:4000', changeOrigin: true },
        '/robots.txt': { target: 'http://localhost:4000', changeOrigin: true },
      },
    },
  };
});
