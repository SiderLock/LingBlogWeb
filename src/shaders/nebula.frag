precision highp float;

uniform float u_time;
uniform vec2  u_resolution;
uniform vec2  u_mouse;
uniform float u_scrollVelocity;
uniform float u_isDark;

/* ── Simplex Noise 2D (Ashima Arts / Stefan Gustavson) ── */
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187,
                      0.366025403784439,
                     -0.577350269189626,
                      0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0))
                          + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

/* ── Fractal Brownian Motion (5 octaves) ── */
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * snoise(p);
    p *= 2.0;
    a *= 0.5;
  }
  return v;
}

/* ── Main ── */
void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  vec2 p = uv;
  p.x *= u_resolution.x / u_resolution.y;

  /* 滚动速度驱动：加速 + 方向偏移 */
  float vel = u_scrollVelocity;
  float t = u_time * 0.04 + vel * 0.3;

  /* 域扭曲（Domain Warping）- 流体感核心 */
  vec2 q = vec2(
    fbm(p + vec2(0.0, t)),
    fbm(p + vec2(5.2, 1.3) + t)
  );
  vec2 r = vec2(
    fbm(p + 4.0 * q + vec2(1.7, 9.2) + t * 0.5),
    fbm(p + 4.0 * q + vec2(8.3, 2.8) + t * 0.5)
  );
  float f = fbm(p + 4.0 * r);

  vec3 col;

  if (u_isDark > 0.5) {
    /* ── 暗色模式：宇宙星云 ── */
    vec3 c1 = vec3(0.035, 0.025, 0.055);   // 深空底色
    vec3 c2 = vec3(0.824, 0.314, 0.078);   // 极光暖橙
    vec3 c3 = vec3(0.580, 0.388, 1.000);   // 极光紫
    vec3 c4 = vec3(1.000, 0.702, 0.412);   // 日照金

    col = mix(c1, c2, clamp(f * f * 4.0, 0.0, 1.0));
    col = mix(col, c3, clamp(length(q) * 0.8, 0.0, 1.0) * 0.5);
    col = mix(col, c4, clamp(r.x, 0.0, 1.0) * 0.3);
  } else {
    /* ── 亮色模式：水彩底噪 ── */
    vec3 c1 = vec3(1.000, 0.988, 0.973);   // 暖奶油
    vec3 c2 = vec3(0.961, 0.620, 0.259);   // 日照金
    vec3 c3 = vec3(1.000, 0.541, 0.502);   // 晨曦粉

    col = mix(c1, c2, clamp(f * f * 2.0, 0.0, 0.12));
    col = mix(col, c3, clamp(length(q) * 0.5, 0.0, 0.08));
  }

  /* 鼠标光晕：跟随光标的柔和辉光 */
  float mouseDist = distance(gl_FragCoord.xy, u_mouse);
  float mouseGlow = exp(-mouseDist * 0.004) * 0.12;
  if (u_isDark > 0.5) {
    col += mouseGlow * vec3(0.4, 0.3, 0.6);
  } else {
    col += mouseGlow * vec3(0.5, 0.35, 0.15);
  }

  gl_FragColor = vec4(col, 1.0);
}
