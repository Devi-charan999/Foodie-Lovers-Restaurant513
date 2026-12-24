(() => {
  const API_BASE =
    window.FOODIE_API_BASE ||
    (window.location.origin && window.location.origin.startsWith("http")
      ? window.location.origin
      : "http://localhost:3000");

  let kdsFilter = "All";
  let socket = null;

  async function loadOrdersFromBackend() {
    try {
      const res = await fetch(`${API_BASE}/api/orders`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load orders");
      const remoteOrders = await res.json();
      if (Array.isArray(remoteOrders) && typeof orders !== "undefined") {
        orders = remoteOrders;
        localStorage.setItem("bluebite_orders", JSON.stringify(orders));
        renderKitchen();
        if (typeof renderAdmin === "function") renderAdmin();
      }
    } catch {
      // Offline fallback: keeps localStorage orders
    }
  }

  function connectSocket() {
    if (socket || typeof window.io !== "function") return;
    try {
      socket = window.io(API_BASE, { transports: ["websocket", "polling"] });

      socket.on("order:created", (order) => {
        if (!order || typeof orders === "undefined") return;
        if (typeof window.upsertOrder === "function") {
          window.upsertOrder(order);
        } else if (!orders.some((o) => o.id === order.id)) {
          orders.unshift(order);
          localStorage.setItem("bluebite_orders", JSON.stringify(orders));
        }
        renderKitchen();
        if (typeof renderAdmin === "function") renderAdmin();
      });

      socket.on("order:updated", (order) => {
        if (!order || typeof orders === "undefined") return;
        if (typeof window.upsertOrder === "function") {
          window.upsertOrder(order);
        } else {
          const idx = orders.findIndex((o) => o.id === order.id);
          if (idx >= 0) orders[idx] = order;
          localStorage.setItem("bluebite_orders", JSON.stringify(orders));
        }
        renderKitchen();
        if (typeof renderAdmin === "function") renderAdmin();
      });

      socket.on("order:deleted", (id) => {
        if (typeof orders === "undefined") return;
        orders = orders.filter((o) => o.id !== Number(id));
        localStorage.setItem("bluebite_orders", JSON.stringify(orders));
        renderKitchen();
        if (typeof renderAdmin === "function") renderAdmin();
      });

      socket.on("dishes:updated", (updatedDishes) => {
        if (!Array.isArray(updatedDishes) || typeof dishes === "undefined") return;
        dishes = updatedDishes;
        localStorage.setItem("bluebite_dishes", JSON.stringify(dishes));
        if (typeof renderMenu === "function") renderMenu();
        if (typeof renderAdmin === "function") renderAdmin();
      });
    } catch {
      // Silently ignore if Socket.IO cannot connect
    }
  }

  function loadSocketScriptAndConnect() {
    if (typeof window.io === "function") {
      connectSocket();
      return;
    }
    const script = document.createElement("script");
    script.src = `${API_BASE}/socket.io/socket.io.js`;
    script.async = true;
    script.onload = connectSocket;
    script.onerror = () => {
      // Backend offline — localStorage fallback stays active
    };
    document.head.appendChild(script);
  }

  function getStatus(order) {
    return order.status || "Pending";
  }

  function orderRef(order) {
    const s = String(order.id || "0000");
    return "#" + s.slice(-4);
  }

  function escapeHtml(text) {
    return String(text ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function syncOrdersRef() {
    if (typeof orders === "undefined") return [];
    return orders;
  }

  window.openKitchen = function openKitchen() {
    const modal = document.getElementById("kitchenModal");
    if (!modal) return;
    modal.classList.add("open");
    document.body.style.overflow = "hidden";
    renderKitchen();
  };

  window.closeKitchen = function closeKitchen() {
    const modal = document.getElementById("kitchenModal");
    if (!modal) return;
    modal.classList.remove("open");
    document.body.style.overflow = "";
  };

  window.setKitchenFilter = function setKitchenFilter(status) {
    kdsFilter = status;
    renderKitchen();
  };

  window.updateOrderStatus = async function updateOrderStatus(id, nextStatus) {
    const list = syncOrdersRef();
    const order = list.find((o) => o.id === id);
    if (!order) return;
    order.status = nextStatus;
    if (typeof saveData === "function") saveData();
    if (typeof renderAdmin === "function") renderAdmin();
    renderKitchen();

    try {
      await fetch(`${API_BASE}/api/orders/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus })
      });
    } catch {
      // Kept locally in localStorage if backend is offline
    }
  };

  window.deleteKitchenOrder = async function deleteKitchenOrder(id) {
    if (typeof orders === "undefined") return;
    orders = orders.filter((o) => o.id !== id);
    if (typeof saveData === "function") saveData();
    if (typeof renderAdmin === "function") renderAdmin();
    renderKitchen();

    try {
      await fetch(`${API_BASE}/api/orders/${id}`, { method: "DELETE" });
    } catch {
      // Kept locally in localStorage if backend is offline
    }
  };

  window.clearCompletedOrders = async function clearCompletedOrders() {
    if (typeof orders === "undefined") return;
    const completedIds = orders.filter((o) => getStatus(o) === "Completed").map((o) => o.id);
    if (!completedIds.length) return;
    orders = orders.filter((o) => getStatus(o) !== "Completed");
    if (typeof saveData === "function") saveData();
    if (typeof renderAdmin === "function") renderAdmin();
    renderKitchen();

    await Promise.allSettled(
      completedIds.map((id) => fetch(`${API_BASE}/api/orders/${id}`, { method: "DELETE" }))
    );
  };

  window.addDemoKitchenOrder = async function addDemoKitchenOrder() {
    if (typeof orders === "undefined" || typeof dishes === "undefined" || !dishes.length) return;
    const names = ["Aarav", "Priya", "Rohan", "Meera", "Karthik", "Ananya"];
    const name = names[Math.floor(Math.random() * names.length)];
    const table = Math.floor(Math.random() * 14) + 1;
    const shuffled = [...dishes].sort(() => Math.random() - 0.5);
    const pickCount = Math.min(shuffled.length, Math.random() > 0.45 ? 3 : 2);
    const items = shuffled.slice(0, pickCount).map((d) => ({
      ...d,
      quantity: Math.random() > 0.65 ? 2 : 1
    }));

    let created = null;
    try {
      const res = await fetch(`${API_BASE}/api/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          table: String(table),
          items: items.map((i) => ({ id: i.id, quantity: i.quantity })),
          paymentMethod: Math.random() > 0.5 ? "UPI QR" : "Cash / Card",
          paymentRef: ""
        })
      });
      if (res.ok) created = await res.json();
    } catch {
      // Offline fallback below
    }

    const order = created || {
      id: Date.now(),
      name,
      table: String(table),
      items,
      total: items.reduce((sum, i) => sum + i.price * i.quantity, 0),
      paymentMethod: "Cash / Card",
      status: "Pending",
      date: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    };

    if (typeof window.upsertOrder === "function") {
      window.upsertOrder(order);
    } else if (!orders.some((o) => o.id === order.id)) {
      orders.unshift(order);
      if (typeof saveData === "function") saveData();
    }
    if (typeof renderAdmin === "function") renderAdmin();
    renderKitchen();
  };

  window.renderKitchen = function renderKitchen() {
    const list = syncOrdersRef();
    const counts = {
      All: list.length,
      Pending: 0,
      Preparing: 0,
      Ready: 0,
      Completed: 0
    };

    list.forEach((o) => {
      const st = getStatus(o);
      if (counts[st] !== undefined) counts[st]++;
    });

    const activeCount = counts.Pending + counts.Preparing;
    const badge = document.getElementById("sidebarKitchenCount");
    if (badge) {
      badge.textContent = activeCount;
      badge.classList.toggle("is-hot", activeCount > 0);
    }

    const statsEl = document.getElementById("kdsStats");
    if (statsEl) {
      statsEl.innerHTML = `
        <div class="kds-stat">
          <small>Active</small>
          <strong>${activeCount}</strong>
        </div>
        <div class="kds-stat is-pending">
          <small>Pending</small>
          <strong>${counts.Pending}</strong>
        </div>
        <div class="kds-stat is-preparing">
          <small>Preparing</small>
          <strong>${counts.Preparing}</strong>
        </div>
        <div class="kds-stat is-ready">
          <small>Ready</small>
          <strong>${counts.Ready}</strong>
        </div>
        <div class="kds-stat is-done">
          <small>Completed</small>
          <strong>${counts.Completed}</strong>
        </div>
      `;
    }

    const tabsEl = document.getElementById("kdsTabs");
    if (tabsEl) {
      tabsEl.innerHTML = ["All", "Pending", "Preparing", "Ready", "Completed"]
        .map((st) => `
          <button type="button"
            class="kds-tab ${kdsFilter === st ? "active" : ""}"
            onclick="setKitchenFilter('${st}')">
            ${st} <span>${counts[st]}</span>
          </button>
        `).join("");
    }

    const gridEl = document.getElementById("kdsGrid");
    if (!gridEl) return;

    const filtered = kdsFilter === "All"
      ? list
      : list.filter((o) => getStatus(o) === kdsFilter);

    if (!filtered.length) {
      gridEl.innerHTML = `
        <div class="kds-empty">
          <span aria-hidden="true">👨‍🍳</span>
          <h3>${kdsFilter === "All" ? "No kitchen orders yet" : `No ${kdsFilter.toLowerCase()} orders`}</h3>
          <p>Place an order from the menu or click <strong>+ Test Order</strong> to preview the live kitchen workflow.</p>
        </div>
      `;
      return;
    }

    gridEl.innerHTML = filtered.map((o) => {
      const st = getStatus(o);
      const stClass = st.toLowerCase();
      let actionHTML = "";
      if (st === "Pending") {
        actionHTML = `<button type="button" class="kds-btn kds-btn-cook" onclick="updateOrderStatus(${o.id}, 'Preparing')">🔥 Start Cooking</button>`;
      } else if (st === "Preparing") {
        actionHTML = `
          <button type="button" class="kds-btn kds-btn-back" onclick="updateOrderStatus(${o.id}, 'Pending')" title="Move back to Pending">↩</button>
          <button type="button" class="kds-btn kds-btn-ready" onclick="updateOrderStatus(${o.id}, 'Ready')">✓ Mark Ready</button>
        `;
      } else if (st === "Ready") {
        actionHTML = `
          <button type="button" class="kds-btn kds-btn-back" onclick="updateOrderStatus(${o.id}, 'Preparing')" title="Move back to Preparing">↩</button>
          <button type="button" class="kds-btn kds-btn-done" onclick="updateOrderStatus(${o.id}, 'Completed')">🍽️ Served</button>
        `;
      } else {
        actionHTML = `<button type="button" class="kds-btn kds-btn-del" onclick="deleteKitchenOrder(${o.id})">Remove</button>`;
      }

      const itemsHTML = (o.items || []).map((i) => `
        <li>
          <span class="kds-qty">${i.quantity}×</span>
          <span class="kds-item-name">${escapeHtml(i.emoji || "🍽️")} ${escapeHtml(i.name)}</span>
          <span class="kds-item-price">₹${i.price * i.quantity}</span>
        </li>
      `).join("");

      return `
        <article class="kds-ticket status-${stClass}">
          <div class="kds-ticket-head">
            <div>
              <span class="kds-table-badge">Table ${escapeHtml(o.table)}</span>
              <span class="kds-ref">${orderRef(o)}</span>
            </div>
            <span class="kds-status-pill pill-${stClass}">${st}</span>
          </div>

          <div class="kds-ticket-meta">
            <strong>${escapeHtml(o.name)}</strong>
            <small>${escapeHtml(o.date || "Just now")}</small>
          </div>

          <ul class="kds-items">${itemsHTML}</ul>

          <div class="kds-ticket-foot">
            <div>
              <span class="kds-total">Total: <b>₹${o.total}</b></span>
              <span class="kds-pay-tag ${o.paymentMethod === "UPI QR" ? "is-upi" : o.paymentMethod === "Razorpay" ? "is-rzp" : ""}">${escapeHtml(o.paymentMethod === "Razorpay" ? "Razorpay Paid" : (o.paymentMethod || "Cash / Card"))}</span>
            </div>
            <div class="kds-actions">${actionHTML}</div>
          </div>
        </article>
      `;
    }).join("");
  };

  // Live clock inside KDS header
  function updateClock() {
    const el = document.getElementById("kdsClock");
    if (!el) return;
    el.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }

  // Cross-tab live order sync
  window.addEventListener("storage", (e) => {
    if (e.key === "bluebite_orders") {
      try {
        const fresh = JSON.parse(e.newValue);
        if (Array.isArray(fresh) && typeof orders !== "undefined") {
          orders = fresh;
          renderKitchen();
          if (typeof renderAdmin === "function") renderAdmin();
        }
      } catch {}
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const modal = document.getElementById("kitchenModal");
      if (modal && modal.classList.contains("open")) closeKitchen();
    }
  });

  function init() {
    renderKitchen();
    updateClock();
    setInterval(updateClock, 1000);
    loadOrdersFromBackend();
    loadSocketScriptAndConnect();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
