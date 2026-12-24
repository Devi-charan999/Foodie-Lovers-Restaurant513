(() => {
  const SCENES = [
    { id: 0, label: "Cover Palette Swap", duration: 2900 },
    { id: 1, label: "Menu Collection Fan", duration: 3600 },
    { id: 2, label: "Featured Gallery Row", duration: 1000 },
    { id: 3, label: "Nested Menu Scroll", duration: 4900 },
    { id: 4, label: "Spotlight Layouts", duration: 5200 },
    { id: 5, label: "Fold Back to Cover", duration: 1400 }
  ];

  const COVER_SWAPS = [
    { bg: "linear-gradient(145deg, #1d4ed8, #0f172a)", accent: "#60a5fa", word: "FOODIE", sub: "Signature Menu" },
    { bg: "linear-gradient(145deg, #b91c1c, #450a0a)", accent: "#fca5a5", word: "SPICY", sub: "Biryanis & Grill" },
    { bg: "linear-gradient(145deg, #d97706, #451a03)", accent: "#fde68a", word: "ROYAL", sub: "Dum Handi Feast" },
    { bg: "linear-gradient(145deg, #047857, #022c22)", accent: "#6ee7b7", word: "FRESH", sub: "Daily Crafted" },
    { bg: "linear-gradient(145deg, #6d28d9, #1e1b4b)", accent: "#c4b5fd", word: "LOVERS", sub: "Foodie Collection" }
  ];

  const SPOTLIGHTS = [
    {
      badge: "Biryani House",
      title: "Royal Dum Biryanis",
      caption: "6 aromatic varieties cooked slow with saffron basmati & raita.",
      img: "images/hyderabadi-dum-biryani.jpg",
      price: "From ₹179"
    },
    {
      badge: "Fresh Grill",
      title: "Burgers & Starters",
      caption: "Crispy loaded burgers and smoky grilled paneer tikka served hot.",
      img: "images/veg-burger.jpg",
      price: "From ₹129"
    },
    {
      badge: "Oven Baked",
      title: "Wood-Fired Mains",
      caption: "Cheesy hand-tossed pizzas and creamy basil Italian pasta.",
      img: "images/pizza.jpg",
      price: "From ₹219"
    },
    {
      badge: "Digital Dine-In",
      title: "Scan • Browse • Order",
      caption: "Instant table QR menu with live cart and zero app download.",
      img: "hero-banner.jpg",
      price: "Table Service"
    }
  ];

  function initBoltBanner() {
    const root = document.getElementById("launchBanner");
    if (!root) return;

    const sceneEls = [...root.querySelectorAll("[data-lb-scene]")];
    const segFills = [...root.querySelectorAll("[data-lb-fill]")];
    const segBtns = [...root.querySelectorAll("[data-lb-jump]")];
    const labelEl = document.getElementById("lbSceneLabel");
    const pauseBtn = document.getElementById("lbPauseBtn");
    const replayBtn = document.getElementById("lbReplayBtn");

    const coverCard = document.getElementById("btCoverCard");
    const coverWord = document.getElementById("btCoverWord");
    const coverSub = document.getElementById("btCoverSub");
    const scrollTrack = document.getElementById("btCarouselTrack");
    const scrollSlides = [...root.querySelectorAll("[data-bt-slide]")];

    const spotBadge = document.getElementById("btSpotBadge");
    const spotTitle = document.getElementById("btSpotTitle");
    const spotCaption = document.getElementById("btSpotCaption");
    const spotImg = document.getElementById("btSpotImg");
    const spotPrice = document.getElementById("btSpotPrice");
    const spotCount = document.getElementById("btSpotCount");
    const spotCard = document.getElementById("btSpotCard");

    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let currentIndex = 0;
    let elapsed = 0;
    let paused = false;
    let lastTs = 0;
    let raf = 0;
    let visible = true;
    let lastSwap = -1;
    let lastSlide = -1;
    let lastSpot = -1;

    function updatePauseUI() {
      if (!pauseBtn) return;
      pauseBtn.setAttribute("aria-pressed", String(paused));
      pauseBtn.setAttribute("aria-label", paused ? "Play template reel" : "Pause template reel");
      pauseBtn.innerHTML = paused
        ? '<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor"><path d="M5 3.4v9.2a.6.6 0 0 0 .9.5l7.4-4.6a.6.6 0 0 0 0-1L5.9 2.9a.6.6 0 0 0-.9.5Z"/></svg>'
        : '<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor"><rect x="4" y="3" width="2.6" height="10" rx="0.8"/><rect x="9.4" y="3" width="2.6" height="10" rx="0.8"/></svg>';
    }

    function applyCover(swapIdx) {
      if (!coverCard || swapIdx === lastSwap) return;
      lastSwap = swapIdx;
      const s = COVER_SWAPS[swapIdx % COVER_SWAPS.length];
      coverCard.style.background = s.bg;
      coverCard.style.boxShadow = `0 28px 70px ${s.accent}44, inset 0 1px 0 rgba(255,255,255,0.28)`;
      if (coverWord) {
        coverWord.textContent = s.word;
        coverWord.style.color = s.accent;
      }
      if (coverSub) coverSub.textContent = s.sub;
    }

    function applySpotlight(spotIdx) {
      if (!spotCard || spotIdx === lastSpot) return;
      lastSpot = spotIdx;
      const d = SPOTLIGHTS[spotIdx % SPOTLIGHTS.length];
      spotCard.classList.remove("is-swapping");
      void spotCard.offsetWidth;
      spotCard.classList.add("is-swapping");
      if (spotBadge) spotBadge.textContent = d.badge;
      if (spotTitle) spotTitle.textContent = d.title;
      if (spotCaption) spotCaption.textContent = d.caption;
      if (spotImg) {
        spotImg.src = d.img;
        spotImg.alt = d.title;
      }
      if (spotPrice) spotPrice.textContent = d.price;
      if (spotCount) spotCount.textContent = `0${spotIdx + 1} / 0${SPOTLIGHTS.length}`;
    }

    function applySlide(slideIdx) {
      if (!scrollTrack || slideIdx === lastSlide) return;
      lastSlide = slideIdx;
      scrollSlides.forEach((el, i) => el.classList.toggle("is-focus", i === slideIdx));
      // 250px card + 20px gap = 270px exact center step
      scrollTrack.style.transform = `translateX(${(1 - slideIdx) * 270}px)`;
    }

    function applyScene(idx) {
      sceneEls.forEach((el, i) => {
        const isActive = i === idx;
        if (isActive && !el.classList.contains("is-active")) {
          el.classList.remove("is-active");
          void el.offsetWidth;
          el.classList.add("is-active");
        } else if (!isActive) {
          el.classList.remove("is-active");
        }
      });

      root.dataset.scene = String(idx);

      segBtns.forEach((btn, i) => {
        btn.classList.toggle("is-current", i === idx);
        btn.setAttribute("aria-current", i === idx ? "true" : "false");
      });

      if (labelEl) {
        const num = String(idx + 1).padStart(2, "0");
        const tot = String(SCENES.length).padStart(2, "0");
        labelEl.textContent = `${num} / ${tot} · ${SCENES[idx].label}`;
      }

      if (idx === 0) { lastSwap = -1; applyCover(0); }
      if (idx === 3) { lastSlide = -1; applySlide(0); }
      if (idx === 4) { lastSpot = -1; applySpotlight(0); }
    }

    function updateSubBeats(idx, progress) {
      if (idx === 0) {
        applyCover(Math.min(COVER_SWAPS.length - 1, Math.floor(progress * COVER_SWAPS.length)));
      } else if (idx === 3) {
        applySlide(Math.min(scrollSlides.length - 1, Math.floor(progress * scrollSlides.length)));
      } else if (idx === 4) {
        applySpotlight(Math.min(SPOTLIGHTS.length - 1, Math.floor(progress * SPOTLIGHTS.length)));
      }
    }

    function updateProgress(idx, progress) {
      segFills.forEach((fill, i) => {
        const pct = i < idx ? 100 : i === idx ? Math.round(progress * 1000) / 10 : 0;
        fill.style.width = `${pct}%`;
      });
    }

    function jumpTo(idx) {
      currentIndex = ((idx % SCENES.length) + SCENES.length) % SCENES.length;
      elapsed = 0;
      applyScene(currentIndex);
      updateSubBeats(currentIndex, 0);
      updateProgress(currentIndex, 0);
      lastTs = 0;
      if (!paused && visible && !reduced && !raf) {
        raf = requestAnimationFrame(tick);
      }
    }

    function tick(ts) {
      raf = 0;
      if (paused || !visible || reduced) {
        lastTs = 0;
        return;
      }
      const dt = lastTs ? Math.min(100, ts - lastTs) : 16;
      lastTs = ts;
      elapsed += dt;

      const dur = SCENES[currentIndex].duration;
      if (elapsed >= dur) {
        currentIndex = (currentIndex + 1) % SCENES.length;
        elapsed = 0;
        applyScene(currentIndex);
      }

      const progress = Math.min(1, elapsed / SCENES[currentIndex].duration);
      updateSubBeats(currentIndex, progress);
      updateProgress(currentIndex, progress);
      raf = requestAnimationFrame(tick);
    }

    segBtns.forEach((btn, i) => btn.addEventListener("click", () => jumpTo(i)));

    if (pauseBtn) {
      pauseBtn.addEventListener("click", () => {
        paused = !paused;
        updatePauseUI();
        root.classList.toggle("is-paused", paused);
        if (!paused && visible && !reduced) {
          lastTs = 0;
          raf = requestAnimationFrame(tick);
        }
      });
    }

    if (replayBtn) {
      replayBtn.addEventListener("click", () => {
        paused = false;
        root.classList.remove("is-paused");
        updatePauseUI();
        jumpTo(0);
      });
    }

    if (typeof IntersectionObserver === "function") {
      let inView = true;
      const syncVis = () => {
        const next = inView && !document.hidden;
        if (next === visible) return;
        visible = next;
        if (visible && !paused && !reduced) {
          lastTs = 0;
          raf = requestAnimationFrame(tick);
        } else if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      };
      const io = new IntersectionObserver((entries) => {
        inView = entries.some((e) => e.isIntersecting);
        syncVis();
      }, { threshold: 0.15 });
      io.observe(root);
      document.addEventListener("visibilitychange", syncVis);
    }

    updatePauseUI();

    if (reduced) {
      applyScene(4);
      updateProgress(4, 1);
      root.classList.add("is-reduced");
      return;
    }

    applyScene(0);
    updateSubBeats(0, 0);
    updateProgress(0, 0);
    raf = requestAnimationFrame(tick);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initBoltBanner);
  } else {
    initBoltBanner();
  }
})();
