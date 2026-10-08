/* 诗行导语动效控制 */
(function () {
  function playCard(card) {
    const stage = card.querySelector(".stage");
    const poem = card.querySelector(".poem");
    if (!stage || !poem) return;
    [stage, poem].forEach((el) => {
      el.classList.remove("is-playing");
      void el.offsetWidth;
      el.classList.add("is-playing");
    });
  }

  function playAll() {
    document.querySelectorAll(".poem-card").forEach((card, i) => {
      setTimeout(() => playCard(card), i * 120);
    });
  }

  document.querySelectorAll(".poem-card").forEach((card) => {
    card.querySelector("[data-replay]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      playCard(card);
    });
    card.addEventListener("click", () => playCard(card));
  });

  document.getElementById("playAll")?.addEventListener("click", playAll);

  // 首次进入自动播主推套
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            playCard(entry.target);
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.45 }
    );
    document.querySelectorAll(".poem-card").forEach((card) => io.observe(card));
  } else {
    playAll();
  }
})();
