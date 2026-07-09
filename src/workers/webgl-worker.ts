/**
 * WebGL Worker - OffscreenCanvas 渲染引擎
 *
 * 在 Web Worker 中运行 WebGL，完全剥离主线程渲染压力。
 * 通过 postMessage 接收 init/resize/uniforms/theme/visibility 指令。
 */
import vertexSource from '../shaders/quad.vert?raw';
import fragmentSource from '../shaders/nebula.frag?raw';

// ── WebGL 状态 ──
let gl: WebGLRenderingContext | null = null;
let program: WebGLProgram | null = null;
let rafId: number | null = null;
let startTime = 0;

// ── Uniform 值（普通变量，不触发响应式）──
let mouseX = 0;
let mouseY = 0;
let scrollVelocity = 0;
let isDark = 0;

// ── Uniform 位置 ──
let timeLoc: WebGLUniformLocation | null = null;
let resLoc: WebGLUniformLocation | null = null;
let mouseLoc: WebGLUniformLocation | null = null;
let velLoc: WebGLUniformLocation | null = null;
let darkLoc: WebGLUniformLocation | null = null;

// ── 消息类型 ──
interface InitMessage {
  type: 'init';
  canvas: OffscreenCanvas;
  width: number;
  height: number;
}
interface ResizeMessage { type: 'resize'; width: number; height: number }
interface UniformsMessage { type: 'uniforms'; mouse: [number, number]; velocity: number }
interface ThemeMessage { type: 'theme'; isDark: boolean }
interface VisibilityMessage { type: 'visibility'; hidden: boolean }

type WorkerMessage = InitMessage | ResizeMessage | UniformsMessage | ThemeMessage | VisibilityMessage;

// ── 消息处理 ──
self.onmessage = (e: MessageEvent<WorkerMessage>) => {
  const msg = e.data;

  switch (msg.type) {
    case 'init':
      init(msg.canvas, msg.width, msg.height);
      break;
    case 'resize':
      resize(msg.width, msg.height);
      break;
    case 'uniforms':
      mouseX = msg.mouse[0];
      mouseY = msg.mouse[1];
      scrollVelocity = msg.velocity;
      break;
    case 'theme':
      isDark = msg.isDark ? 1 : 0;
      break;
    case 'visibility':
      if (msg.hidden) {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        if (rafId === null && gl) {
          rafId = requestAnimationFrame(render);
        }
      }
      break;
  }
};

// ── 初始化 ──
function init(canvas: OffscreenCanvas, width: number, height: number): void {
  gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: false,
    desynchronized: true,
    powerPreference: 'high-performance',
  });

  if (!gl) {
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ type: 'error', message: 'WebGL not supported' });
    return;
  }

  // 编译着色器
  const vs = compileShader(gl.VERTEX_SHADER, vertexSource);
  const fs = compileShader(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vs || !fs) return;

  program = createProgram(vs, fs);
  if (!program) return;
  gl.useProgram(program);

  // 全屏四边形（两个三角形）
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1, -1,  1, -1, -1,  1,
    -1,  1,  1, -1,  1,  1,
  ]), gl.STATIC_DRAW);

  const posLoc = gl.getAttribLocation(program, 'a_position');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  // 获取 Uniform 位置
  timeLoc = gl.getUniformLocation(program, 'u_time');
  resLoc = gl.getUniformLocation(program, 'u_resolution');
  mouseLoc = gl.getUniformLocation(program, 'u_mouse');
  velLoc = gl.getUniformLocation(program, 'u_scrollVelocity');
  darkLoc = gl.getUniformLocation(program, 'u_isDark');

  // 设置画布尺寸
  gl.canvas.width = width;
  gl.canvas.height = height;
  gl.viewport(0, 0, width, height);

  // 启动渲染循环
  startTime = performance.now();
  rafId = requestAnimationFrame(render);

  (self as unknown as DedicatedWorkerGlobalScope).postMessage({ type: 'ready' });
}

function resize(width: number, height: number): void {
  if (!gl) return;
  gl.canvas.width = width;
  gl.canvas.height = height;
  gl.viewport(0, 0, width, height);
}

// ── 渲染循环 ──
function render(): void {
  if (!gl || !program) return;

  const time = (performance.now() - startTime) * 0.001;

  gl.uniform1f(timeLoc, time);
  gl.uniform2f(resLoc, gl.canvas.width, gl.canvas.height);
  gl.uniform2f(mouseLoc, mouseX, mouseY);
  gl.uniform1f(velLoc, scrollVelocity);
  gl.uniform1f(darkLoc, isDark);

  gl.drawArrays(gl.TRIANGLES, 0, 6);

  // 速度衰减
  scrollVelocity *= 0.92;

  rafId = requestAnimationFrame(render);
}

// ── 着色器编译辅助 ──
function compileShader(type: number, source: string): WebGLShader | null {
  if (!gl) return null;
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ type: 'error', message: `Shader compile error: ${log}` });
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(vs: WebGLShader, fs: WebGLShader): WebGLProgram | null {
  if (!gl) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ type: 'error', message: `Program link error: ${log}` });
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}
