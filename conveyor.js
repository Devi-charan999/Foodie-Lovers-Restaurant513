(() => {
  const SPACING = 1.35;
  const CURVE = 0.95;
  const BAND = 1.22;
  const TILT = 0.8;
  const SLAT = 0.34;
  const LIFT_Y = -6;
  const LIFT_SCALE = 0.08;
  const BACK_SHADE = 0.18;
  const CHIP_ROOM = 38;
  const HOLD = 1600;
  const RUN = 0;
  const SEEK = 1;
  const DRAG = 2;

  const TIER_COLORS = {
    1: { ring: "#14b8a6", dot: "#14b8a6", label: "≤ ₹99" },
    2: { ring: "#3b82f6", dot: "#3b82f6", label: "₹129–₹189" },
    3: { ring: "#f59e0b", dot: "#f59e0b", label: "₹199–₹229" },
    4: { ring: "#f97316", dot: "#f97316", label: "₹249–₹279" },
    5: { ring: "#f43f5e", dot: "#f43f5e", label: "₹349+" }
  };

  function getTier(price) {
    if (price <= 99) return 1;
    if (price <= 189) return 2;
    if (price <= 229) return 3;
    if (price <= 279) return 4;
    return 5;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function pad(v) {
    return String(v).padStart(2, "0");
  }

  function getBeltItems() {
    const source = Array.isArray(window.dishes) ? window.dishes : (typeof dishes !== "undefined" ? dishes : []);
    // Pick up to 9 signature dishes with real photos spanning every category
    const withPhotos = source.filter(d => d.image);
    const list = withPhotos.length ? withPhotos : source;
    const preferredIds = [3, 7, 8, 9, 1, 2, 4, 5, 6];
    const picked = [];
    const seen = new Set();
    for (const id of preferredIds) {
      const found = list.find(d => d.id === id);
      if (found && !seen.has(found.id)) {
        picked.push(found);
        seen.add(found.id);
      }
    }
    if (picked.length < 6) {
      for (const d of list) {
        if (!seen.has(d.id)) {
          picked.push(d);
          seen.add(d.id);
        }
        if (picked.length >= 9) break;
      }
    }
    return picked.map(d => ({
      id: d.id,
      name: d.name,
      priceNum: d.price,
      price: `₹${d.price}`,
      category: d.category,
      emoji: d.emoji || "🍽️",
      image: d.image || "",
      description: d.description || "Freshly prepared to order.",
      tier: getTier(d.price),
      details: [d.category, "Freshly Made", "Table Service"]
    }));
  }

  function along(g, u) {
    const { s, r } = g;
    let t = ((u % g.l) + g.l) % g.l;
    if (t < s) return { x: s / 2 - t, z: r, nx: 0, nz: 1, tx: -1, tz: 0 };
    t -= s;
    const arc = Math.PI * r;
    if (t < arc) {
      const f = t / r;
      const sin = Math.sin(f);
      const cos = Math.cos(f);
      return { x: -s / 2 - r * sin, z: r * cos, nx: -sin, nz: cos, tx: -cos, tz: -sin };
    }
    t -= arc;
    if (t < s) return { x: -s / 2 + t, z: -r, nx: 0, nz: -1, tx: 1, tz: 0 };
    t -= s;
    const f = Math.min(Math.PI, t / r);
    const sin = Math.sin(f);
    const cos = Math.cos(f);
    return { x: s / 2 + r * sin, z: -r * cos, nx: sin, nz: -cos, tx: cos, tz: sin };
  }

  function project(g, x, z) {
    const k = g.a + g.b * z;
    return { x: g.cx + x * k, y: g.ym + TILT * (g.a * z + (g.b * z * z) / 2), k };
  }

  function makeGeo(width, n, d, kb) {
    const count = Math.max(1, n);
    const l = count * SPACING * d;
    const r = Math.min(CURVE * d, l / (2 * Math.PI));
    const s = Math.max(0, (l - 2 * Math.PI * r) / 2);
    const g = {
      width, height: 0, d, r, s, l,
      pitch: l / count, n: count, kb, cx: width / 2, ym: 0,
      a: (1 + kb) / 2, b: (1 - kb) / (2 * r),
      band: BAND * d, slats: Math.max(10, Math.round(l / (SLAT * d))),
      side: Math.max(4, d * 0.08), edgeTop: 0
    };
    let top = Infinity;
    let bottom = -Infinity;
    let edge = Infinity;
    for (let j = 0; j < 120; j++) {
      const p = along(g, (j / 120) * l);
      const rim = project(g, p.x + (p.nx * g.band) / 2, p.z + (p.nz * g.band) / 2);
      const plate = project(g, p.x, p.z);
      const half = (plate.k * d * TILT) / 2;
      edge = Math.min(edge, rim.y);
      top = Math.min(top, rim.y, plate.y + (LIFT_Y / 100) * half * 2 - half * (1 + LIFT_SCALE) - CHIP_ROOM);
      bottom = Math.max(bottom, rim.y + g.side + d * 0.08, plate.y + half + d * 0.1);
    }
    g.ym = Math.ceil(-top) + 4;
    g.height = Math.ceil(bottom - top) + 8;
    g.edgeTop = edge + g.ym;
    return g;
  }

  function halfSpan(g) {
    let span = 0;
    for (let j = 0; j < 120; j++) {
      const p = along(g, (j / 120) * g.l);
      const rim = project(g, p.x + (p.nx * g.band) / 2, p.z + (p.nz * g.band) / 2);
      const plate = project(g, p.x, p.z);
      span = Math.max(span, Math.abs(rim.x - g.cx) + 4, Math.abs(plate.x - g.cx) + (plate.k * g.d * (1 + LIFT_SCALE)) / 2);
    }
    return span;
  }

  function edgePath(g, offset) {
    let d = "";
    const steps = 168;
    for (let j = 0; j < steps; j++) {
      const p = along(g, (j / steps) * g.l);
      const q = project(g, p.x + p.nx * offset, p.z + p.nz * offset);
      d += `${j ? "L" : "M"}${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
    }
    return `${d}Z`;
  }

  function slatPath(g, offset, shift) {
    const half = g.band * 0.46;
    const pitch = g.l / g.slats;
    const bulge = pitch * 0.2;
    let d = "";
    for (let j = 0; j < g.slats; j++) {
      const p = along(g, offset + shift + j * pitch);
      const inner = project(g, p.x - p.nx * half, p.z - p.nz * half);
      const outer = project(g, p.x + p.nx * half, p.z + p.nz * half);
      const mid = project(g, p.x + p.tx * bulge, p.z + p.tz * bulge);
      d += `M${inner.x.toFixed(1)} ${inner.y.toFixed(1)}Q${(2 * mid.x - (inner.x + outer.x) / 2).toFixed(1)} ${(2 * mid.y - (inner.y + outer.y) / 2).toFixed(1)} ${outer.x.toFixed(1)} ${outer.y.toFixed(1)}`;
    }
    return d;
  }

  function pose(g, offset, i) {
    const p = along(g, offset - i * g.pitch);
    const q = project(g, p.x, p.z);
    return { x: q.x, y: q.y, k: q.k, depth: (p.z + g.r) / (2 * g.r) };
  }

  function centerOf(g, offset) {
    return ((Math.round((offset - g.s / 2) / g.pitch) % g.n) + g.n) % g.n;
  }

  function initConveyor() {
    const section = document.getElementById("conveyor");
    const stage = document.getElementById("convStage");
    const beltWrap = document.getElementById("convBelt");
    const captionEl = document.getElementById("convCaption");
    const legendEl = document.getElementById("convLegend");
    const prevBtn = document.getElementById("convPrev");
    const pauseBtn = document.getElementById("convPause");
    const nextBtn = document.getElementById("convNext");
    const dialog = document.getElementById("convDialog");
    if (!section || !stage || !beltWrap) return;

    const items = getBeltItems();
    if (!items.length) return;

    // Render price-tier legend
    if (legendEl) {
      const tiers = [...new Set(items.map(i => i.tier))].sort((a, b) => a - b);
      legendEl.innerHTML = tiers.map(t => `
        <li>
          <span class="conv-legend-ring" style="border-color:${TIER_COLORS[t].ring}"></span>
          ${TIER_COLORS[t].label}
        </li>
      `).join("");
    }

    const sim = {
      offset: 0, v: 0, mode: RUN, target: 0,
      lift: items.map(() => 0), vlift: items.map(() => 0),
      z: [], lane: [], raf: 0, last: 0,
      visible: true, init: false, touched: false, l: 0,
      px: 0, py: 0, inside: false, lock: false, lockX: 0, lockY: 0,
      center: 0
    };

    const pointer = { id: -1, index: -1, x: 0, y: 0, moved: false, start: 0, lane: 1, lastX: 0, lastT: 0, v: 0 };
    const defaultCaption = "Hover to pause & lift, drag or flick to spin, click any plate to order.";
    let geo = null;
    let active = null;
    let paused = false;
    let openIndex = null;
    let playing = true;
    let autoActive = null;
    let autoLast = null;
    let autoTimer = 0;
    let pendingOpen = -1;
    let seamEl = null;
    let glintEl = null;
    const plateEls = [];
    const liftEls = [];
    const shadeEls = [];
    const shadowEls = [];
    const anchorEls = [];
    const chipEls = [];
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const SPEED = 28;

    function updateCaption() {
      if (!captionEl) return;
      const item = active !== null ? items[active] : null;
      if (item) {
        captionEl.innerHTML = `
          <p class="conv-cap-title">${item.name} <span>· ${item.price}</span></p>
          <p class="conv-cap-desc">${item.description}</p>
        `;
      } else {
        captionEl.innerHTML = `<p class="conv-cap-idle">${defaultCaption}</p>`;
      }
      chipEls.forEach((chip, i) => {
        if (!chip) return;
        const show = i === active && openIndex !== i;
        chip.classList.toggle("visible", show);
      });
    }

    function updatePauseBtn() {
      if (!pauseBtn) return;
      pauseBtn.setAttribute("aria-pressed", String(paused));
      pauseBtn.setAttribute("aria-label", paused ? "Resume belt" : "Pause belt");
      pauseBtn.innerHTML = paused
        ? '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor"><path d="M5 3.4v9.2a.6.6 0 0 0 .9.5l7.4-4.6a.6.6 0 0 0 0-1L5.9 2.9a.6.6 0 0 0-.9.5Z"/></svg>'
        : '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor"><rect x="4" y="3" width="2.6" height="10" rx="0.8"/><rect x="9.4" y="3" width="2.6" height="10" rx="0.8"/></svg>';
    }

    function paintPlate(i) {
      const btn = plateEls[i];
      if (!geo || !btn) return;
      const q = pose(geo, sim.offset, i);
      const e = sim.lift[i] || 0;
      btn.style.transform = `translate3d(${(q.x - geo.d / 2).toFixed(2)}px,${(q.y - (geo.d * TILT) / 2).toFixed(2)}px,0) scale(${q.k.toFixed(4)})`;
      const z = i === active ? 2000 : 100 + Math.round(q.y);
      if (sim.z[i] !== z) {
        sim.z[i] = z;
        btn.style.zIndex = String(z);
      }
      const lane = q.depth >= 0.5 ? "front" : "back";
      if (sim.lane[i] !== lane) {
        sim.lane[i] = lane;
        btn.dataset.lane = lane;
      }
      if (liftEls[i]) {
        liftEls[i].style.transform = `translateY(${(LIFT_Y * e).toFixed(3)}%) scale(${(1 + LIFT_SCALE * e).toFixed(4)})`;
      }
      if (shadeEls[i]) {
        shadeEls[i].style.opacity = (BACK_SHADE * clamp(1 - q.depth, 0, 1) * (1 - 0.7 * clamp(e, 0, 1))).toFixed(3);
      }
      if (shadowEls[i]) {
        shadowEls[i].style.transform = `translate3d(0,${(geo.d * TILT * 0.05 * e).toFixed(2)}px,0) scale(${(1 + 0.14 * e).toFixed(3)})`;
        shadowEls[i].style.opacity = (1 - 0.5 * clamp(e, 0, 1)).toFixed(3);
      }
      if (anchorEls[i]) {
        anchorEls[i].style.transform = `scale(${(1 / (q.k * (1 + LIFT_SCALE * e))).toFixed(4)})`;
      }
    }

    function paintBelt() {
      if (!geo) return;
      if (seamEl) seamEl.setAttribute("d", slatPath(geo, sim.offset, 0));
      if (glintEl) glintEl.setAttribute("d", slatPath(geo, sim.offset, -Math.max(1.4, geo.d * 0.024)));
      sim.center = centerOf(geo, sim.offset);
    }

    function paintAll() {
      for (let i = 0; i < items.length; i++) paintPlate(i);
      paintBelt();
    }

    function hitTest(px, py) {
      if (!geo) return null;
      let best = null;
      let bestY = -Infinity;
      for (let i = 0; i < items.length; i++) {
        const q = pose(geo, sim.offset, i);
        const e = clamp(sim.lift[i] || 0, 0, 1.2);
        const grow = (1 + LIFT_SCALE * e) * (i === active ? 1.1 : 1);
        const rx = (geo.d * q.k * grow) / 2;
        const ry = (geo.d * TILT * q.k * grow) / 2;
        const dx = (px - q.x) / rx;
        const dy = (py - (q.y + (LIFT_Y / 100) * geo.d * TILT * q.k * e)) / ry;
        if (dx * dx + dy * dy > 1) continue;
        if (i === active) return i;
        if (q.y > bestY) {
          best = i;
          bestY = q.y;
        }
      }
      return best;
    }

    function setActive(next) {
      if (active === next) return;
      active = next;
      updateCaption();
      kick();
    }

    function stopAuto() {
      playing = false;
      clearTimeout(autoTimer);
      sim.touched = true;
      if (sim.mode === SEEK) sim.mode = RUN;
      if (autoActive !== null) {
        const old = autoActive;
        autoActive = null;
        if (active === old) setActive(null);
      }
    }

    function seekTo(index) {
      if (!geo) return;
      const base = geo.s / 2 + index * geo.pitch;
      sim.target = base + Math.round((sim.offset - base) / geo.l) * geo.l;
      if (reduced) {
        sim.offset = sim.target;
        sim.v = 0;
        sim.mode = RUN;
        paintAll();
        return;
      }
      sim.mode = SEEK;
      kick();
    }

    function onHover(hit) {
      if (hit === active) {
        if (hit !== null && autoActive === hit) {
          autoActive = null;
          playing = false;
          clearTimeout(autoTimer);
        }
        return;
      }
      if (hit !== null) {
        stopAuto();
        setActive(hit);
        return;
      }
      if (active !== null && active !== autoActive) setActive(null);
    }

    function tick(now) {
      sim.raf = 0;
      if (!geo || !sim.visible) {
        sim.last = 0;
        return;
      }
      const dt = sim.last ? clamp((now - sim.last) / 1000, 0, 0.25) : 1 / 60;
      sim.last = now;
      const steps = Math.max(1, Math.ceil(dt / 0.017));
      const h = dt / steps;
      const stopped = paused || active !== null || openIndex !== null;
      const cruise = reduced ? 0 : SPEED;

      for (let step = 0; step < steps; step++) {
        if (sim.mode === SEEK) {
          const w = 5.6;
          sim.v += (w * w * (sim.target - sim.offset) - 2 * w * sim.v) * h;
          sim.offset += sim.v * h;
          if (Math.abs(sim.target - sim.offset) < 0.3 && Math.abs(sim.v) < 4) {
            sim.offset = sim.target;
            sim.v = 0;
            sim.mode = RUN;
          }
        } else if (sim.mode === RUN) {
          if (stopped) {
            sim.v *= Math.exp(-7.2 * h);
            if (Math.abs(sim.v) < 0.02) sim.v = 0;
          } else {
            let e = sim.v - cruise;
            if (Math.abs(e) > Math.max(6, cruise * 0.5)) {
              e = Math.sign(e) * Math.max(0, Math.abs(e) * Math.exp(-2.4 * h) - 90 * h);
            } else {
              e *= Math.exp(-3.4 * h);
            }
            sim.v = cruise + (Math.abs(e) < 0.01 ? 0 : e);
          }
          sim.offset += sim.v * h;
        }
        for (let i = 0; i < items.length; i++) {
          const goal = i === active ? 1 : 0;
          if (reduced) {
            sim.lift[i] = goal;
            sim.vlift[i] = 0;
            continue;
          }
          const x = sim.lift[i] || 0;
          const v = (sim.vlift[i] || 0) + (330 * (goal - x) - 23 * (sim.vlift[i] || 0)) * h;
          sim.lift[i] = x + v * h;
          sim.vlift[i] = v;
        }
      }

      let busy = sim.mode !== RUN || sim.v !== 0 || (!stopped && cruise > 0);
      for (let i = 0; i < items.length; i++) {
        const goal = i === active ? 1 : 0;
        if (Math.abs(goal - (sim.lift[i] || 0)) < 0.002 && Math.abs(sim.vlift[i] || 0) < 0.02) {
          sim.lift[i] = goal;
          sim.vlift[i] = 0;
        } else {
          busy = true;
        }
      }

      if (sim.inside && !sim.lock && sim.mode === RUN && openIndex === null && pointer.id < 0 && Math.abs(sim.v) > 0.3) {
        const hit = hitTest(sim.px, sim.py);
        if (hit !== null && hit !== active) onHover(hit);
      }

      paintAll();
      if (busy) sim.raf = requestAnimationFrame(tick);
      else sim.last = 0;
    }

    function kick() {
      if (sim.raf || !sim.visible) return;
      sim.last = 0;
      sim.raf = requestAnimationFrame(tick);
    }

    function scheduleAuto() {
      clearTimeout(autoTimer);
      if (!playing || reduced || paused || openIndex !== null || !geo) return;
      const delay = autoLast === null ? 1600 : 1800;
      autoTimer = setTimeout(() => {
        if (!playing || paused || openIndex !== null || !geo) return;
        const idx = autoLast === null
          ? centerOf(geo, sim.offset + SPEED * 0.25)
          : (autoLast + 1) % items.length;
        autoLast = idx;
        autoActive = idx;
        setActive(idx);
        seekTo(idx);
        autoTimer = setTimeout(() => {
          if (autoActive === idx) {
            autoActive = null;
            if (active === idx) setActive(null);
          }
          scheduleAuto();
        }, HOLD);
      }, delay);
    }

    function go(index) {
      const next = ((index % items.length) + items.length) % items.length;
      stopAuto();
      setActive(next);
      seekTo(next);
    }

    function togglePause() {
      stopAuto();
      paused = !paused;
      updatePauseBtn();
      if (!paused && active !== null && !sim.inside) setActive(null);
      kick();
    }

    function openDialog(index) {
      const item = items[index];
      if (!item || !dialog) return;
      stopAuto();
      setActive(index);
      sim.v = 0;
      sim.mode = RUN;
      openIndex = index;
      updateCaption();
      const tier = TIER_COLORS[item.tier];

      document.getElementById("convDialogImg").src = item.image;
      document.getElementById("convDialogImg").alt = item.name;
      document.getElementById("convDialogRing").style.borderColor = tier.ring;
      document.getElementById("convDialogDot").style.background = tier.dot;
      document.getElementById("convDialogCount").textContent = `${pad(index + 1)} / ${pad(items.length)}`;
      document.getElementById("convDialogTitle").textContent = item.name;
      document.getElementById("convDialogDesc").textContent = item.description;
      document.getElementById("convDialogPrice").textContent = item.price;
      document.getElementById("convDialogDetails").innerHTML = item.details
        .map(d => `<li>${d}</li>`).join("");

      const addBtn = document.getElementById("convDialogAdd");
      addBtn.disabled = false;
      addBtn.classList.remove("added");
      addBtn.innerHTML = "+ Add to Order";
      addBtn.onclick = () => {
        if (addBtn.disabled) return;
        addBtn.disabled = true;
        if (typeof cart !== "undefined" && typeof renderCart === "function") {
          const existing = cart.find(c => c.id === item.id);
          if (existing) existing.quantity++;
          else {
            const orig = (typeof dishes !== "undefined" && dishes.find(d => d.id === item.id)) || {
              id: item.id, name: item.name, price: item.priceNum, category: item.category,
              emoji: item.emoji, image: item.image, description: item.description
            };
            cart.push({ ...orig, quantity: 1 });
          }
          renderCart();
        }
        addBtn.classList.add("added");
        addBtn.innerHTML = "✓ Added to Cart";
        setTimeout(() => closeDialog(), 520);
      };

      dialog.classList.add("open");
      document.body.style.overflow = "hidden";
      document.getElementById("convDialogClose").focus();
    }

    function closeDialog() {
      if (!dialog) return;
      dialog.classList.remove("open");
      document.body.style.overflow = "";
      openIndex = null;
      updateCaption();
      kick();
    }

    function buildStage() {
      const stageW = Math.round(stage.clientWidth);
      const sectionW = Math.round(section.clientWidth);
      if (!stageW) return;
      const narrow = sectionW > 0 && sectionW < 480;
      const kb = narrow ? 0.6 : 0.68;
      const span = halfSpan(makeGeo(1000, items.length, 100, kb)) / 100;
      const cap = sectionW >= 1024 ? 142 : clamp(sectionW * 0.145, 92, 136);
      const fit = (stageW - 10) / (2 * span);
      geo = makeGeo(stageW, items.length, Math.round(clamp(fit, Math.min(86, cap), cap)), kb);

      stage.style.height = `${geo.height}px`;
      const outer = edgePath(geo, geo.band / 2);
      const inner = edgePath(geo, -geo.band / 2);
      const island = edgePath(geo, -geo.band / 2 - geo.d * 0.035);

      beltWrap.innerHTML = `
        <svg class="conv-svg" width="${geo.width}" height="${geo.height}" viewBox="0 0 ${geo.width} ${geo.height}" aria-hidden="true">
          <defs>
            <filter id="conv-soft" x="-10%" y="-30%" width="120%" height="160%">
              <feGaussianBlur stdDeviation="${(geo.d * 0.06).toFixed(1)}" />
            </filter>
            <linearGradient id="conv-island" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stop-color="#1e293b" />
              <stop offset="1" stop-color="#0f172a" />
            </linearGradient>
          </defs>
          <path d="${outer}" transform="translate(0 ${(geo.side + geo.d * 0.08).toFixed(1)})" fill="#000" opacity="0.48" filter="url(#conv-soft)" />
          <path d="${outer}${inner}" fill-rule="evenodd" transform="translate(0 ${geo.side.toFixed(1)})" fill="#09111d" />
          <path d="${outer}${inner}" fill-rule="evenodd" fill="#1e293b" />
          <path id="convSeam" fill="none" stroke="#000" stroke-opacity="0.48" stroke-width="${Math.max(1, geo.d * 0.014)}" stroke-linecap="round" />
          <path id="convGlint" fill="none" stroke="#fff" stroke-opacity="0.16" stroke-width="${Math.max(0.8, geo.d * 0.009)}" stroke-linecap="round" />
          <path d="${outer}" fill="none" stroke="#94a3b8" stroke-width="${Math.max(2, geo.d * 0.026)}" />
          <path d="${outer}" fill="none" stroke="#fff" stroke-opacity="0.45" stroke-width="${Math.max(0.8, geo.d * 0.008)}" transform="translate(0 -0.8)" />
          <path d="${inner}" fill="none" stroke="#64748b" stroke-width="${Math.max(1.6, geo.d * 0.02)}" />
          <path d="${island}" fill="#0a1220" />
          <path d="${island}" transform="translate(0 ${(-geo.side * 0.6).toFixed(1)})" fill="url(#conv-island)" />
          <path d="${island}" transform="translate(0 ${(-geo.side * 0.6 - 0.6).toFixed(1)})" fill="none" stroke="#f59e0b" stroke-opacity="0.35" stroke-width="1" />
        </svg>
      `;

      seamEl = document.getElementById("convSeam");
      glintEl = document.getElementById("convGlint");

      // Create plate buttons once
      if (!plateEls.length) {
        items.forEach((item, i) => {
          const tier = TIER_COLORS[item.tier];
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "conv-plate";
          btn.setAttribute("aria-label", `${item.name}, ${item.price}`);
          btn.innerHTML = `
            <span class="conv-plate-shadow" aria-hidden="true"><span></span></span>
            <span class="conv-plate-lift">
              <img class="conv-plate-img" src="${item.image}" alt="" draggable="false">
              <span class="conv-plate-shade" aria-hidden="true"></span>
              <span class="conv-plate-ring" style="border-color:${tier.ring}" aria-hidden="true"></span>
              <span class="conv-chip-anchor" aria-hidden="true">
                <span class="conv-chip">
                  <span class="conv-chip-dot" style="background:${tier.dot}"></span>
                  ${item.name}
                  <span class="conv-chip-price">${item.price}</span>
                </span>
              </span>
            </span>
          `;
          btn.addEventListener("focus", () => {
            if (pointer.id < 0) {
              stopAuto();
              setActive(i);
            }
          });
          btn.addEventListener("click", (e) => {
            const pending = pendingOpen;
            pendingOpen = -1;
            if (e.detail === 0 || pending === i) openDialog(i);
          });
          stage.appendChild(btn);
          plateEls.push(btn);
          liftEls.push(btn.querySelector(".conv-plate-lift"));
          shadeEls.push(btn.querySelector(".conv-plate-shade"));
          shadowEls.push(btn.querySelector(".conv-plate-shadow span"));
          anchorEls.push(btn.querySelector(".conv-chip-anchor"));
          chipEls.push(btn.querySelector(".conv-chip"));
        });
      }

      plateEls.forEach(btn => {
        btn.style.width = `${geo.d}px`;
        btn.style.height = `${geo.d * TILT}px`;
      });

      if (!sim.init) {
        sim.init = true;
        sim.offset = geo.s / 2 - Math.min(SPEED * 1.4, geo.pitch * 0.4);
        sim.v = reduced ? 0 : SPEED;
      } else if (sim.l > 0 && sim.l !== geo.l) {
        const f = geo.l / sim.l;
        sim.offset *= f;
        sim.target *= f;
      }
      sim.l = geo.l;
      sim.z = [];
      sim.lane = [];
      paintAll();
      updateCaption();
      kick();
      scheduleAuto();
    }

    function localPos(e) {
      const box = stage.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    }

    stage.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || !geo) return;
      const at = localPos(e);
      const hit = hitTest(at.x, at.y);
      pendingOpen = -1;
      pointer.id = e.pointerId;
      pointer.index = hit === null ? -1 : hit;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.moved = false;
      pointer.start = sim.offset;
      pointer.lane = at.y >= geo.ym ? 1 : -1;
      pointer.lastX = e.clientX;
      pointer.lastT = e.timeStamp;
      pointer.v = 0;
    });

    stage.addEventListener("pointermove", (e) => {
      if (!geo) return;
      const at = localPos(e);
      if (e.pointerType === "mouse") {
        sim.px = at.x;
        sim.py = at.y;
        sim.inside = true;
      }
      if (pointer.id === e.pointerId) {
        const dx = e.clientX - pointer.x;
        const now = e.timeStamp;
        if (!pointer.moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(e.clientY - pointer.y)) {
          pointer.moved = true;
          stopAuto();
          setActive(null);
          sim.mode = DRAG;
          try { stage.setPointerCapture(e.pointerId); } catch {}
        }
        if (pointer.moved) {
          const v = (e.clientX - pointer.lastX) / Math.max(1, now - pointer.lastT);
          pointer.v = pointer.v * 0.6 + v * 0.4;
          pointer.lastX = e.clientX;
          pointer.lastT = now;
          const scale = pointer.lane > 0 ? 1 : 1 / geo.kb;
          sim.offset = pointer.start - pointer.lane * dx * scale;
          sim.v = reduced ? 0 : -pointer.lane * pointer.v * 1000 * scale;
          kick();
        }
        return;
      }
      if (e.pointerType !== "mouse" || openIndex !== null) return;
      if (sim.lock) {
        if (Math.hypot(at.x - sim.lockX, at.y - sim.lockY) < 4) return;
        sim.lock = false;
      }
      onHover(hitTest(at.x, at.y));
    });

    function finishPointer(e, cancelled) {
      if (pointer.id !== e.pointerId) return;
      try { if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId); } catch {}
      const moved = pointer.moved;
      const hitIdx = pointer.index;
      const lastT = pointer.lastT;
      pointer.id = -1;
      if (sim.mode === DRAG) {
        sim.mode = RUN;
        const carry = Math.exp(-Math.max(0, e.timeStamp - lastT) / 70);
        sim.v = reduced ? 0 : clamp(sim.v * carry, -1400, 1400);
        if (e.pointerType === "mouse") {
          const at = localPos(e);
          sim.lock = true;
          sim.lockX = at.x;
          sim.lockY = at.y;
        }
        kick();
        return;
      }
      if (cancelled || moved) return;
      const touch = e.pointerType !== "mouse";
      if (hitIdx < 0) {
        if (touch && active !== null) {
          stopAuto();
          setActive(null);
        }
        return;
      }
      stopAuto();
      if (touch && active !== hitIdx) setActive(hitIdx);
      else pendingOpen = hitIdx;
    }

    stage.addEventListener("pointerup", (e) => finishPointer(e, false));
    stage.addEventListener("pointercancel", (e) => finishPointer(e, true));
    stage.addEventListener("pointerleave", (e) => {
      if (e.pointerType !== "mouse") return;
      sim.inside = false;
      sim.lock = false;
      if (pointer.id < 0 && openIndex === null && active !== null && active !== autoActive) {
        setActive(null);
      }
    });

    stage.addEventListener("keydown", (e) => {
      if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      const from = active !== null ? active : sim.center;
      const target = e.key === "Home" ? 0
        : e.key === "End" ? items.length - 1
        : from + (e.key === "ArrowRight" ? 1 : -1);
      go(target);
      plateEls[((target % items.length) + items.length) % items.length]?.focus({ preventScroll: true });
    });

    if (prevBtn) prevBtn.addEventListener("click", () => go((active !== null ? active : sim.center) - 1));
    if (pauseBtn) pauseBtn.addEventListener("click", togglePause);
    if (nextBtn) nextBtn.addEventListener("click", () => go((active !== null ? active : sim.center) + 1));

    if (dialog) {
      document.getElementById("convDialogClose").addEventListener("click", closeDialog);
      dialog.querySelector(".conv-dialog-backdrop").addEventListener("click", closeDialog);
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && openIndex !== null) closeDialog();
      });
    }

    updatePauseBtn();
    buildStage();

    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(() => buildStage());
      ro.observe(stage);
    } else {
      window.addEventListener("resize", buildStage);
    }

    if (typeof IntersectionObserver === "function") {
      let inView = true;
      const updateVis = () => {
        const vis = inView && !document.hidden;
        if (vis === sim.visible) return;
        sim.visible = vis;
        if (vis) kick();
        else if (sim.raf) {
          cancelAnimationFrame(sim.raf);
          sim.raf = 0;
          sim.last = 0;
        }
      };
      const io = new IntersectionObserver((entries) => {
        inView = entries.some(en => en.isIntersecting);
        updateVis();
      });
      io.observe(section);
      document.addEventListener("visibilitychange", updateVis);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initConveyor);
  } else {
    initConveyor();
  }
})();
