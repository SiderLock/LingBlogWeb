/* 弦迹 · 设计精进对照台 — 交互 */
(function () {
  const picks = () => [...document.querySelectorAll(".compare")];
  const countEl = document.getElementById("selectedCount");
  const summaryEl = document.getElementById("summaryText");
  const toast = document.getElementById("toast");

  const catalog = {
    "fix-timeline-icon": {
      title: "编年史被图标校验打空",
      priority: "P0",
      cat: "阻断修复",
      action: "补全 server/validation/timeline.ts 的 ICON_NAMES（含 music 等），或修正数据 icon，恢复编年史列表。",
    },
    "fix-friends-copy": {
      title: "友链文案自相矛盾",
      priority: "P0",
      cat: "阻断修复",
      action: "按 friends 数量切换 intro：0 条用空态句，≥1 条用「已连通 N 个节点」。",
    },
    "type-mid-scale": {
      title: "补一档「导语层」字阶",
      priority: "P1",
      cat: "字阶与空态",
      action: "在标题与 meta 之间增加 1.05–1.25rem 导语层；meta 不低于 0.82rem。",
    },
    "empty-living": {
      title: "空态：活的等待，不是死屏",
      priority: "P1",
      cat: "字阶与空态",
      action: "空态加弦振/呼吸光点；错误态与真空态文案分流。",
    },
    "topbar-geometry": {
      title: "顶栏几何壳统一",
      priority: "P1",
      cat: "壳与密度",
      action: "抽 --topbar-shell-* token，统一高度/圆角/锚点，色温仍按场景分歧。",
    },
    "track-breathing": {
      title: "轨道空带 → 留白构图",
      priority: "P2",
      cat: "壳与密度",
      action: "轨 2–5 中段加微弱刻度与轨序水印，把空带做成有意呼吸。",
    },
    "motion-pluck-motif": {
      title: "拨弦母题：统一 stagger 节奏",
      priority: "P1",
      cat: "动效升级",
      action: "全站入场统一 60–80ms 错峰 + --ease-spring，覆盖博客/编年史卡片。",
    },
    "motion-track-switch": {
      title: "切轨「过门」",
      priority: "P1",
      cat: "动效升级",
      action: "切轨弹入叠加约 280ms 色场擦除或弦线扫过。",
    },
    "motion-scroll-driven": {
      title: "Scroll-driven 动画",
      priority: "P2",
      cat: "动效升级",
      action: "在顶栏溶解/阅读进度/热力图点亮接入 CSS animation-timeline。",
    },
    "motion-blog-spatial": {
      title: "博客列表空间交错",
      priority: "P2",
      cat: "动效升级",
      action: "博客卡左右列反相 x 向交错 + 轻封面视差。",
    },
    "motion-chronicle-grow": {
      title: "编年史分支生长",
      priority: "P2",
      cat: "动效升级",
      action: "版本卡沿分支滑入、commits 逐行点亮（依赖 P0 数据修复）。",
    },
  };

  function selectedIds() {
    return picks()
      .filter((el) => el.querySelector("[data-pick]")?.checked)
      .map((el) => el.dataset.id);
  }

  function renderSummary() {
    const ids = selectedIds();
    countEl.textContent = String(ids.length);
    if (!ids.length) {
      summaryEl.textContent = "（尚未勾选）";
      return;
    }
    const lines = ["# 弦迹 · 设计精进采纳清单", ""];
    const byCat = {};
    ids.forEach((id) => {
      const item = catalog[id];
      if (!item) return;
      byCat[item.cat] = byCat[item.cat] || [];
      byCat[item.cat].push({ id, ...item });
    });
    Object.keys(byCat).forEach((cat) => {
      lines.push(`## ${cat}`);
      byCat[cat].forEach((item) => {
        lines.push(`- [${item.priority}] ${item.title}`);
        lines.push(`  - 动作：${item.action}`);
        lines.push(`  - id: ${item.id}`);
      });
      lines.push("");
    });
    summaryEl.textContent = lines.join("\n");
  }

  function syncCard(card) {
    const checked = card.querySelector("[data-pick]")?.checked;
    card.classList.toggle("is-picked", !!checked);
  }

  picks().forEach((card) => {
    const input = card.querySelector("[data-pick]");
    input?.addEventListener("change", () => {
      syncCard(card);
      renderSummary();
    });
    syncCard(card);
  });

  function setPicked(filterFn, on) {
    picks().forEach((card) => {
      const input = card.querySelector("[data-pick]");
      if (!input) return;
      const match = filterFn(card);
      if (match) input.checked = on;
      syncCard(card);
    });
    renderSummary();
  }

  document.getElementById("btnSelectP0")?.addEventListener("click", () => {
    setPicked((c) => c.dataset.priority === "P0", true);
  });
  document.getElementById("btnSelectMotion")?.addEventListener("click", () => {
    setPicked((c) => c.dataset.cat === "motion", true);
  });
  document.getElementById("btnClear")?.addEventListener("click", () => {
    setPicked(() => true, false);
  });

  async function copySummary() {
    const text = summaryEl.textContent || "";
    if (!text || text.startsWith("（尚未勾选）")) {
      showToast("先勾选要采纳的项");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast("已复制到剪贴板");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      showToast("已复制到剪贴板");
    }
  }

  document.getElementById("btnCopy")?.addEventListener("click", copySummary);
  document.getElementById("btnCopy2")?.addEventListener("click", copySummary);

  function showToast(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.hidden = false;
    requestAnimationFrame(() => toast.classList.add("is-on"));
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => {
      toast.classList.remove("is-on");
      setTimeout(() => {
        toast.hidden = true;
      }, 280);
    }, 1800);
  }

  // 播放动效
  document.querySelectorAll("[data-play]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-play");
      const stage = document.querySelector(`[data-demo="${key}"]`);
      if (!stage) return;
      stage.classList.remove("is-playing");
      // force reflow to restart animation
      void stage.offsetWidth;
      stage.classList.add("is-playing");
    });
  });

  renderSummary();
})();
