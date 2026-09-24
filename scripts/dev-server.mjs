#!/usr/bin/env node
/**
 * 后端开发进程启动器：在 WSL 挂载的 Windows 盘上改用轮询监听。
 *
 * 为什么需要这一层：nodemon 默认用 inotify，而 DrvFs（/mnt/c、/mnt/e …）不把
 * 文件事件跨这一层传上来，于是 `npm run server` 起来之后**永远不会因为改代码而重启**。
 * 现象和 Vite 那边一样——新前端打旧后端，很容易被误判成路由写错了。
 *
 * 轮询能救回来，代价是持续遍历目录。所以只在检测到 DrvFs 时打开，原生 Linux 与
 * Windows 保持事件监听、不付这份 CPU。可用 DEV_FORCE_POLLING=1/0 显式覆盖。
 *
 * 用 node 直接跑 nodemon 的入口而不是 spawn('nodemon')：后者依赖 PATH 里有
 * node_modules/.bin，从 npm script 之外直接调用就会找不到。
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import process from 'node:process';

const require = createRequire(import.meta.url);

const onDrvFs = process.platform === 'linux' && /^\/mnt\/[a-z]\//i.test(`${process.cwd()}/`);
const forced = process.env.DEV_FORCE_POLLING;
const usePolling = forced === '1' || (forced !== '0' && onDrvFs);

const args = ['--watch', 'server', '--ext', 'ts,json'];
if (usePolling) {
  // nodemon 的轮询开关沿用 chokidar 的旧名
  args.push('--legacy-watch');
  console.log(
    '[dev-server] 检测到 WSL 挂载盘（DrvFs）：inotify 不跨层传播，已切换为轮询监听。' +
      '原生文件系统上请设 DEV_FORCE_POLLING=0 关掉以免白耗 CPU。',
  );
}
args.push('--exec', 'node ./server/index.ts');

const nodemon = require.resolve('nodemon/bin/nodemon.js');
const child = spawn(process.execPath, [nodemon, ...args], { stdio: 'inherit' });

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 0);
});
