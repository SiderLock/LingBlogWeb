/* 诗行动效实验室 · 弹簧物理 / 滚动驱动 / 光场 / 光标 */
(function () {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- 弹簧积分器（半隐式欧拉） ---------- */
  function springStep(state, target, dt, { mass = 1, stiffness = 160, damping = 14 } = {}) {
    const force = -stiffness * (state.x - target) - damping * state.v;
    const a = force / mass;
    state.v += a * dt;
    state.x += state.v * dt;
    return state;
  }

  function animateSpring(from, to, opts, onFrame, onDone) {
    const state = { x: from, v: 0 };
    const cfg = opts || {};
    const t0 = performance.now();
    let raf = 0;
    const step = (now) => {
      // 固定步长更稳
      const dt = Math.min(0.032, (now - t0) / 1000 - (state.t || 0)) || 0.016;
      state.t = (now - t0) / 1000;
      for (let i = 0; i < 2; i++) springStep(state, to, dt / 2, cfg);
      onFrame(state.x, state.v);
      if (Math.abs(state.x - to) < 0.001 && Math.abs(state.v) < 0.001) {
        onFrame(to, 0);
        onDone && onDone();
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }

  /* ---------- 字符入场：可变字重 + 弹簧位移 ---------- */
  const featherSpring = { mass: 0.7, stiffness: 120, damping: 9 };
  const scentSpring = { mass: 1.15, stiffness: 110, damping: 12 };
  const defaultSpring = { mass: 1, stiffness: 180, damping: 16 };

  function playChars(root) {
    if (!root) return;
    const chars = [...root.querySelectorAll("[data-char]")];
    const stage = root.closest(".stage");
    stage?.classList.remove("is-playing");
    root.classList.remove("is-static");
    void root.offsetWidth;
    stage?.classList.add("is-playing");

    // 文学字重目标
    chars.forEach((ch, i) => {
      const targetW = Number(ch.dataset.w || (i % 2 === 0 ? 480 : 360));
      const isFeather = ch.classList.contains("ch--feather");
      const isScent = ch.classList.contains("ch--scent");
      const isErr = ch.classList.contains("ch--err");
      const spring = isFeather ? featherSpring : isScent ? scentSpring : defaultSpring;

      if (reduceMotion) {
        ch.style.opacity = "1";
        ch.style.transform = "none";
        ch.style.fontWeight = "500";
        ch.style.setProperty("--w", "500");
        return;
      }

      const delay = 70 * i + (isFeather || isScent ? 120 : 0);

      setTimeout(() => {
        // 可变字重：220 → targetW
        animateSpring(220, targetW, { mass: 1, stiffness: 90, damping: 16 }, (w) => {
          ch.style.setProperty("--w", String(Math.round(w)));
          ch.style.fontWeight = String(Math.round(w));
        });

        // 位移：上/飘入
        const fromY = isFeather ? -36 : 18;
        animateSpring(fromY, 0, spring, (y, v) => {
          ch.style.opacity = "1";
          if (isFeather) {
            const rot = Math.max(-12, Math.min(12, v * 2.2));
            ch.style.transform = `translateY(${y}px) rotate(${rot}deg)`;
          } else {
            ch.style.transform = `translateY(${y}px)`;
          }
        });

        // 报错：一笔淡红划过即溶回墨色（280ms，不发光）
        if (isErr) {
          ch.classList.add("is-err");
          setTimeout(() => ch.classList.remove("is-err"), 280);
        }
      }, delay);
    });
  }

  /* ---------- 整卡编排 ---------- */
  /* ---------- 档案 · 铸星入轨泊云舱 三段编排 ---------- */
  function playForge(card) {
    const poem = card.querySelector("[data-forge]");
    const stage = card.querySelector(".stage--forge");
    const caret = card.querySelector("[data-caret]");
    const sheen = card.querySelector("[data-sheen]");
    const wind = card.querySelector("[data-wind]");
    if (!poem || !stage) return;

    const chars = [...poem.querySelectorAll("[data-fold]")];
    stage.classList.remove("is-playing");
    sheen?.classList.remove("is-run");
    wind?.classList.remove("is-run");
    caret?.classList.remove("is-off");
    caret?.classList.add("is-on");
    void stage.offsetWidth;
    stage.classList.add("is-playing");

    if (reduceMotion) {
      chars.forEach((ch) => {
        ch.classList.add("is-folded");
        ch.style.opacity = "1";
        ch.style.transform = "none";
      });
      caret?.classList.add("is-off");
      return;
    }

    // ① 终端唤醒：逐字敲入（打字机），光标闪
    chars.forEach((ch, i) => {
      ch.classList.remove("is-folded", "is-glow", "fold-anim");
      ch.style.opacity = "0";
      ch.style.transform = "rotateY(48deg) translateZ(-8px)";
      const typeDelay = 90 * i;
      setTimeout(() => {
        // 打字：先以平面字出现（像敲进终端），再立刻进入 3D 翻折
        ch.classList.add("fold-anim");
        ch.style.opacity = "1";
        ch.style.transform = "rotateY(48deg) translateZ(-8px)";
        // ② 高维入硅：紧接翻折展开 + 冷蓝霓虹
        requestAnimationFrame(() => {
          ch.classList.add("is-folded", "is-glow");
          ch.style.transform = "rotateY(0deg) translateZ(0)";
          // 可变字重生长
          animateSpring(220, 520, { mass: 1, stiffness: 100, damping: 18 }, (w) => {
            ch.style.setProperty("--w", String(Math.round(w)));
            ch.style.fontWeight = String(Math.round(w));
          });
          // 霓虹衰减
          setTimeout(() => ch.classList.remove("is-glow"), 360);
        });
      }, typeDelay);
    });

    // ③ 云舱启动：全部落下后光标消失 + 流光 + 数据风
    const totalType = 90 * chars.length + 180;
    setTimeout(() => {
      caret?.classList.remove("is-on");
      caret?.classList.add("is-off");
      sheen?.classList.remove("is-run");
      wind?.classList.remove("is-run");
      void sheen?.offsetWidth;
      sheen?.classList.add("is-run");
      wind?.classList.add("is-run");
    }, totalType);
  }

  function playLab(card) {
    if (!card) return;
    const lab = card.dataset.lab;

    // 档案走专用三段编排
    if (lab === "about") {
      card.querySelector(".stage")?.classList.add("is-playing");
      playForge(card);
      return;
    }

    const poem = card.querySelector("[data-poem-el]");
    const stage = card.querySelector(".stage");
    stage?.classList.remove("is-playing");
    void stage?.offsetWidth;
    stage?.classList.add("is-playing");
    playChars(poem);
    if (lab === "hero") {
      const wake = card.querySelector("[data-wake]");
      if (wake && !reduceMotion) {
        wake.style.animation = "none";
        void wake.offsetWidth;
        wake.style.animation = "ripple 1.5s var(--ease-out) 0.55s both";
      }
    }
    if (lab === "chronicle") {
      const str = card.querySelector("[data-string]");
      if (str && !reduceMotion) {
        str.style.animation = "none";
        void str.offsetWidth;
        str.style.animation = "pluck 1s var(--ease-spring) both";
      }
    }
    if (lab === "blog") {
      // 香字后缓慢呼吸缩放
      const scent = card.querySelector(".ch--scent");
      if (scent && !reduceMotion) {
        setTimeout(() => {
          animateSpring(1, 1.035, scentSpring, (s) => {
            scent.style.scale = String(s);
          }, () => {
            animateSpring(1.035, 1, scentSpring, (s) => {
              scent.style.scale = String(s);
            });
          });
        }, 900);
      }
    }
  }

  function playAll() {
    document.querySelectorAll(".lab-card").forEach((card, i) => {
      setTimeout(() => playLab(card), i * 160);
    });
  }

  /* ---------- 绑定 ---------- */
  document.querySelectorAll(".lab-card").forEach((card) => {
    card.querySelector("[data-replay]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      playCardSafe(card);
    });
    card.addEventListener("click", () => playCardSafe(card));
    if (reduceMotion) {
      card.querySelector("[data-poem-el]")?.classList.add("is-static");
    }
  });

  function playCardSafe(card) {
    try {
      playLab(card);
    } catch (err) {
      console.warn("lab play failed", err);
      card.querySelector("[data-poem-el]")?.classList.add("is-static");
    }
  }

  document.getElementById("playAll")?.addEventListener("click", playAll);

  // 进入视口自动播一次
  if ("IntersectionObserver" in window && !reduceMotion) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            playCardSafe(entry.target);
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.4 }
    );
    document.querySelectorAll(".lab-card").forEach((card) => io.observe(card));
  } else if (!reduceMotion) {
    playAll();
  } else {
    document.querySelectorAll("[data-poem-el]").forEach((p) => p.classList.add("is-static"));
  }

  /* ---------- 光标光场（--mx/--my） ---------- */
  const rootStyle = document.documentElement.style;
  let mx = window.innerWidth / 2;
  let my = window.innerHeight / 2;
  let lightRaf = 0;

  function paintLight() {
    lightRaf = 0;
    rootStyle.setProperty("--mx", `${mx}px`);
    rootStyle.setProperty("--my", `${my}px`);
  }

  window.addEventListener(
    "mousemove",
    (e) => {
      mx = e.clientX;
      my = e.clientY;
      if (!lightRaf) lightRaf = requestAnimationFrame(paintLight);
      // 档案光晕跟随
      document.querySelectorAll("[data-cursor-glow]").forEach((glow) => {
        const stage = glow.closest(".stage");
        if (!stage) return;
        const r = stage.getBoundingClientRect();
        glow.style.left = `${e.clientX - r.left}px`;
        glow.style.top = `${e.clientY - r.top}px`;
      });
    },
    { passive: true }
  );

  /* ---------- 自定义光标 ---------- */
  const cursor = document.getElementById("cursor");
  const cursorLabel = document.getElementById("cursorLabel");
  let cursorOn = true;
  let cx = mx;
  let cy = my;
  let cursorRaf = 0;

  function paintCursor() {
    cursorRaf = 0;
    // 轻微延迟跟随，更有「翎」感
    cx += (mx - cx) * 0.28;
    cy += (my - cy) * 0.28;
    if (cursor) cursor.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
    if (Math.abs(mx - cx) > 0.1 || Math.abs(my - cy) > 0.1) {
      cursorRaf = requestAnimationFrame(paintCursor);
    }
  }

  window.addEventListener(
    "mousemove",
    (e) => {
      if (!cursorOn || reduceMotion) return;
      cursor?.classList.add("is-on");
      if (!cursorRaf) cursorRaf = requestAnimationFrame(paintCursor);
    },
    { passive: true }
  );

  document.querySelectorAll("[data-replay], .poem, .topo .node, .btn").forEach((el) => {
    el.addEventListener("mouseenter", () => {
      if (!cursorOn) return;
      cursor?.classList.add("is-hover");
      if (cursorLabel) {
        cursorLabel.textContent =
          el.classList.contains("node") || el.closest(".topo")
            ? "NODE"
            : el.matches(".btn")
              ? "CLICK"
              : "REPLAY";
      }
    });
    el.addEventListener("mouseleave", () => {
      cursor?.classList.remove("is-hover");
      if (cursorLabel) cursorLabel.textContent = "";
    });
  });

  document.getElementById("toggleCursor")?.addEventListener("click", (e) => {
    cursorOn = !cursorOn;
    document.body.classList.toggle("cursor-custom", cursorOn && !reduceMotion);
    e.currentTarget.textContent = `自定义光标：${cursorOn ? "开" : "关"}`;
    if (!cursorOn) cursor?.classList.remove("is-on");
    else cursor?.classList.add("is-on");
  });

  // 默认开启（非 reduced-motion）
  if (!reduceMotion) {
    document.body.classList.add("cursor-custom");
    cursor?.classList.add("is-on");
  } else {
    const btn = document.getElementById("toggleCursor");
    if (btn) {
      btn.textContent = "自定义光标：关（reduced-motion）";
      btn.disabled = true;
    }
  }

  /* ---------- 物理开关 ---------- */
  let physicsOn = true;
  document.getElementById("togglePhysics")?.addEventListener("click", (e) => {
    physicsOn = !physicsOn;
    e.currentTarget.textContent = `弹簧物理：${physicsOn ? "开" : "关"}`;
    document.documentElement.dataset.physics = physicsOn ? "on" : "off";
  });
  document.documentElement.dataset.physics = "on";

  /* ---------- 滚动驱动：弦振幅度随速度 ---------- */
  const chronicleStage = document.getElementById("chronicleStage");
  let lastY = window.scrollY;
  let vel = 0;
  let scrollRaf = 0;

  function onScroll() {
    const y = window.scrollY;
    vel = vel * 0.82 + (y - lastY) * 0.18;
    lastY = y;
    const amp = Math.min(18, Math.abs(vel) * 0.55);
    rootStyle.setProperty("--string-amp", `${amp}px`);
    rootStyle.setProperty("--scroll-speed", String(Math.min(1, Math.abs(vel) / 28)));

    if (chronicleStage) {
      const str = chronicleStage.querySelector("[data-string]");
      if (str && !reduceMotion) {
        str.style.transform = `translateY(${Math.sin(y * 0.02) * amp * 0.25}px) scaleX(${1 + Math.abs(vel) * 0.002})`;
      }
    }
    if (!scrollRaf) {
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = 0;
        // 衰减
        vel *= 0.92;
        rootStyle.setProperty("--string-amp", `${Math.abs(vel) * 0.5}px`);
      });
    }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // 初始淡入字段
  paintLight();
})();
