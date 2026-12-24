
const defaultDishes = [
  {id:1,name:"Veg Burger",price:129,category:"Burgers",emoji:"🍔",image:"images/veg-burger.jpg",description:"Fresh vegetable burger"},
  {id:2,name:"Pizza",price:249,category:"Main Course",emoji:"🍕",image:"images/pizza.jpg",description:"Cheesy delicious pizza"},
  {id:3,name:"Paneer Tikka",price:189,category:"Starters",emoji:"🥘",image:"images/paneer-tikka.jpg",description:"Spicy grilled paneer"},
  {id:4,name:"Pasta",price:219,category:"Main Course",emoji:"🍝",image:"images/pasta.jpg",description:"Creamy Italian pasta"},
  {id:5,name:"Fresh Juice",price:69,category:"Drinks",emoji:"🥤",image:"images/fresh-juice.jpg",description:"Fresh fruit juice"},
  {id:6,name:"Chocolate Cake",price:99,category:"Desserts",emoji:"🍰",image:"images/chocolate-cake.jpg",description:"Sweet chocolate cake"},
  {id:7,name:"Hyderabadi Dum Biryani",price:249,category:"Biryanis",emoji:"🍛",image:"images/hyderabadi-dum-biryani.jpg",description:"Aromatic saffron basmati slow-cooked with rich dum spices"},
  {id:8,name:"Chicken Dum Biryani",price:279,category:"Biryanis",emoji:"🍗",image:"images/chicken-dum-biryani.jpg",description:"Juicy spiced chicken layered with fragrant basmati rice"},
  {id:9,name:"Mutton Biryani",price:349,category:"Biryanis",emoji:"🍲",image:"images/mutton-biryani.jpg",description:"Tender slow-cooked mutton in classic royal biryani masala"},
  {id:10,name:"Paneer Tikka Biryani",price:229,category:"Biryanis",emoji:"🥘",image:"images/paneer-tikka-biryani.jpg",description:"Smoky grilled paneer cubes layered with spiced rice"},
  {id:11,name:"Veg Biryani",price:179,category:"Biryanis",emoji:"🍚",image:"images/veg-biryani.jpg",description:"Garden fresh vegetables cooked with aromatic whole spices"},
  {id:12,name:"Egg Biryani",price:199,category:"Biryanis",emoji:"🥚",image:"images/egg-biryani.jpg",description:"Masala-roasted eggs layered in flavorful dum biryani rice"}
];

function loadData(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

let dishes = loadData("bluebite_dishes", defaultDishes);
let orders = loadData("bluebite_orders", []);

if (!localStorage.getItem("bluebite_biryanis_added")) {
  const existingIds = new Set(dishes.map(d => d.id));
  const newBiryanis = defaultDishes.filter(
    d => d.category === "Biryanis" && !existingIds.has(d.id)
  );
  if (newBiryanis.length) {
    dishes = [...dishes, ...newBiryanis];
    localStorage.setItem("bluebite_dishes", JSON.stringify(dishes));
  }
  localStorage.setItem("bluebite_biryanis_added", "true");
}

// Attach real images to any existing saved default dishes
const defaultImageMap = Object.fromEntries(
  defaultDishes.map(d => [d.id, d.image])
);
let updatedImages = false;
dishes = dishes.map(d => {
  if (!d.image && defaultImageMap[d.id]) {
    updatedImages = true;
    return { ...d, image: defaultImageMap[d.id] };
  }
  return d;
});
if (updatedImages) {
  localStorage.setItem("bluebite_dishes", JSON.stringify(dishes));
}

const API_BASE =
  window.location.origin && window.location.origin.startsWith("http")
    ? window.location.origin
    : "http://localhost:3000";
window.FOODIE_API_BASE = API_BASE;

let backendOnline = false;
let adminToken = sessionStorage.getItem("foodie_admin_token") || "";

let cart = [];
let selectedCategory = "All";

function saveData() {
  localStorage.setItem("bluebite_dishes", JSON.stringify(dishes));
  localStorage.setItem("bluebite_orders", JSON.stringify(orders));
}

async function loadDishesFromBackend() {
  try {
    const res = await fetch(`${API_BASE}/api/dishes`, { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to fetch dishes");
    const remoteDishes = await res.json();
    if (Array.isArray(remoteDishes)) {
      backendOnline = true;
      dishes = remoteDishes.map(d => ({
        ...d,
        image: d.image || defaultImageMap[d.id] || ""
      }));
      localStorage.setItem("bluebite_dishes", JSON.stringify(dishes));
      renderMenu();
      renderAdmin();
    }
  } catch {
    backendOnline = false;
    // Keeps localStorage fallback silently
  }
}

window.upsertOrder = function upsertOrder(order) {
  if (!order || order.id == null) return;
  const idx = orders.findIndex(o => o.id === order.id);
  if (idx >= 0) {
    orders[idx] = order;
  } else {
    orders.unshift(order);
  }
  localStorage.setItem("bluebite_orders", JSON.stringify(orders));
};

const categoryEmojiMap = {
  "All": "✨",
  "Starters": "🥘",
  "Biryanis": "🍛",
  "Burgers": "🍔",
  "Main Course": "🍕",
  "Drinks": "🥤",
  "Desserts": "🍰"
};

function toggleSidebar() {
  document.getElementById("sidebar").classList.toggle("open");
  document.getElementById("sidebarOverlay").classList.toggle("open");
}

function closeSidebar() {
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebarOverlay").classList.remove("open");
}

function renderSidebarCategories(categories) {
  const container = document.getElementById("sidebarCategories");
  if (!container) return;

  container.innerHTML = categories.map(c => {
    const count = c === "All"
      ? dishes.length
      : dishes.filter(d => d.category === c).length;
    const icon = categoryEmojiMap[c] || "🍽️";
    const safeCat = c.replace(/'/g, "\\'");
    return `
      <button type="button"
        class="sidebar-cat-btn ${selectedCategory === c ? "active" : ""}"
        onclick="selectCategory('${safeCat}'); closeSidebar(); document.getElementById('menuList').scrollIntoView({behavior:'smooth'});">
        <span class="sidebar-icon">${icon}</span>
        <span>${c}</span>
        <span class="sidebar-cat-count">${count}</span>
      </button>
    `;
  }).join("");
}

function renderMenu() {
  const search = document.getElementById("searchInput").value.toLowerCase();

  const categories = ["All", ...new Set(dishes.map(d => d.category))];

  document.getElementById("categories").innerHTML =
    categories.map(c => `
      <button class="category-btn ${selectedCategory === c ? "active" : ""}"
      onclick="selectCategory('${c.replace(/'/g, "\\'")}')">
      ${c}</button>
    `).join("");

  renderSidebarCategories(categories);

  const filtered = dishes.filter(d =>
    (selectedCategory === "All" || d.category === selectedCategory) &&
    (d.name.toLowerCase().includes(search) ||
     d.description.toLowerCase().includes(search))
  );

  document.getElementById("menuList").innerHTML =
    filtered.map(d => {
      const catClass = d.category.toLowerCase().replace(/\s+/g, "-");
      const mediaHTML = d.image
        ? `<img class="food-photo" src="${d.image}" alt="${d.name}" loading="lazy">`
        : `<div class="food-image">${d.emoji}</div>`;
      return `
      <div class="food-card">
        <div class="food-card-banner cat-${catClass} ${d.image ? "has-photo" : ""}">
          <span class="food-cat-pill">${d.category}</span>
          ${mediaHTML}
        </div>
        <div class="food-card-body">
          <h3>${d.name}</h3>
          <p>${d.description}</p>
          <div class="food-card-footer">
            <span class="food-price">₹${d.price}</span>
            <button onclick="addToCart(${d.id})">+ Add to Cart</button>
          </div>
        </div>
      </div>
    `;
    }).join("") || "<p class='empty-menu'>No food items found.</p>";
}

function selectCategory(category) {
  selectedCategory = category;
  renderMenu();
}

function addToCart(id) {
  const dish = dishes.find(d => d.id === id);
  if (!dish) return;

  const item = cart.find(i => i.id === id);

  if (item) {
    item.quantity++;
  } else {
    cart.push({...dish, quantity:1});
  }

  renderCart();
  alert("Food added to cart!");
}

function renderCart() {
  const count = cart.reduce((s,i) => s+i.quantity, 0);
  const cartCountEl = document.getElementById("cartCount");
  if (cartCountEl) cartCountEl.textContent = count;
  const sidebarBadge = document.getElementById("sidebarCartCount");
  if (sidebarBadge) sidebarBadge.textContent = count;

  document.getElementById("cartItems").innerHTML =
    cart.map(item => `
      <div class="cart-item">
        <span>${item.name} × ${item.quantity}</span>
        <span>
          ₹${item.price * item.quantity}
          <button onclick="changeQuantity(${item.id},-1)">−</button>
          <button onclick="changeQuantity(${item.id},1)">+</button>
        </span>
      </div>
    `).join("") || "<p>Your cart is empty.</p>";

  const total = cart.reduce(
    (sum,item) => sum + item.price * item.quantity, 0
  );

  document.getElementById("total").textContent = total;
  if (typeof updatePaymentQR === "function") updatePaymentQR(total);
  if (typeof updateRazorpayBox === "function") updateRazorpayBox();
}

// Replace with your real PhonePe / GPay / Paytm UPI ID
const RESTAURANT_UPI_ID = "foodielovers@upi";
const RESTAURANT_UPI_NAME = "Foodie Lovers Restaurant";
let razorpayConfig = { razorpayEnabled: false, keyId: "" };

async function loadPaymentConfig() {
  try {
    const res = await fetch(`${API_BASE}/api/payments/config`, { cache: "no-store" });
    if (res.ok) {
      razorpayConfig = await res.json();
    }
  } catch {
    razorpayConfig = { razorpayEnabled: false, keyId: "" };
  }
  updateRazorpayBox();
}

function updateRazorpayBox() {
  const statusEl = document.getElementById("rzpStatusText");
  const amtEl = document.getElementById("rzpAmount");
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  if (amtEl) amtEl.textContent = total;
  if (!statusEl) return;
  if (razorpayConfig.razorpayEnabled) {
    statusEl.textContent = "● Razorpay Ready (Verified Server Checkout)";
    statusEl.className = "rzp-status is-ready";
  } else {
    statusEl.textContent = "Add RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET in backend/.env to activate live payments.";
    statusEl.className = "rzp-status is-pending";
  }
}

function getSelectedPaymentMethod() {
  const checked = document.querySelector('input[name="paymentMethod"]:checked');
  return checked ? checked.value : "Cash / Card";
}

function togglePaymentQR() {
  const rzpBox = document.getElementById("razorpayBox");
  const submitBtn = document.querySelector(".place-order-btn");
  const method = getSelectedPaymentMethod();
  const isRzp = method === "Razorpay";

  if (rzpBox) rzpBox.classList.toggle("hidden", !isRzp);
  if (submitBtn) {
    submitBtn.textContent = isRzp ? "Pay with Razorpay & Order" : "Place Order";
  }

  if (isRzp) updateRazorpayBox();
}

async function startRazorpayCheckout(name, table, formEl) {
  if (!razorpayConfig.razorpayEnabled) {
    alert("Razorpay keys are not set yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in backend/.env and restart the backend server.");
    return;
  }
  if (typeof window.Razorpay !== "function") {
    alert("Razorpay Checkout script failed to load. Check your internet connection.");
    return;
  }

  const items = cart.map(i => ({ id: i.id, quantity: i.quantity }));
  let rzpOrder;
  try {
    const res = await fetch(`${API_BASE}/api/payments/razorpay/create-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, table, items })
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || "Could not start Razorpay payment.");
      return;
    }
    rzpOrder = data;
  } catch {
    alert("Backend server is offline. Please start the backend to use Razorpay.");
    return;
  }

  const options = {
    key: rzpOrder.keyId,
    amount: rzpOrder.amount,
    currency: rzpOrder.currency,
    name: RESTAURANT_UPI_NAME,
    description: `Table ${table} Order`,
    order_id: rzpOrder.orderId,
    prefill: { name },
    theme: { color: "#0755a5" },
    handler: async function (response) {
      try {
        const vRes = await fetch(`${API_BASE}/api/payments/razorpay/verify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
            name,
            table,
            items
          })
        });
        const vData = await vRes.json();
        if (!vRes.ok) {
          alert(vData.error || "Payment verification failed.");
          return;
        }
        window.upsertOrder(vData);
        cart = [];
        renderCart();
        renderAdmin();
        if (typeof renderKitchen === "function") renderKitchen();
        formEl.reset();
        togglePaymentQR();
        closeCart();
        alert("Payment verified! Your order has been sent live to the kitchen.");
      } catch {
        alert("Could not verify payment with the server.");
      }
    }
  };

  const rzp = new window.Razorpay(options);
  rzp.on("payment.failed", function (resp) {
    alert("Payment failed: " + (resp?.error?.description || "Please try again."));
  });
  rzp.open();
}

function updatePaymentQR(total) {
  const amountEl = document.getElementById("upiAmount");
  const noteAmtEl = document.getElementById("upiAmountNote");
  if (amountEl) amountEl.textContent = total;
  if (noteAmtEl) noteAmtEl.textContent = total;
}

function copyUpiId() {
  const btn = document.getElementById("copyUpiBtn");
  const done = () => {
    if (!btn) return;
    btn.textContent = "Copied!";
    setTimeout(() => { btn.textContent = "Copy"; }, 1800);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(RESTAURANT_UPI_ID).then(done).catch(() => {
      window.prompt("Copy UPI ID:", RESTAURANT_UPI_ID);
    });
  } else {
    window.prompt("Copy UPI ID:", RESTAURANT_UPI_ID);
  }
}

function changeQuantity(id, change) {
  const item = cart.find(i => i.id === id);
  if (!item) return;

  item.quantity += change;

  if (item.quantity <= 0) {
    cart = cart.filter(i => i.id !== id);
  }

  renderCart();
}

function openCart() {
  renderCart();
  document.getElementById("cartModal").style.display = "flex";
}

function closeCart() {
  document.getElementById("cartModal").style.display = "none";
}

function openAdmin() {
  document.getElementById("adminModal").style.display = "flex";
}

function closeAdmin() {
  document.getElementById("adminModal").style.display = "none";
}

async function loginAdmin() {
  const password = document.getElementById("adminPassword").value;
  if (!password) {
    alert("Please enter the admin password.");
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/admin/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password })
    });
    if (res.ok) {
      const data = await res.json();
      adminToken = data.token || "";
      sessionStorage.setItem("foodie_admin_token", adminToken);
      backendOnline = true;
      document.getElementById("loginSection").classList.add("hidden");
      document.getElementById("dashboard").classList.remove("hidden");
      renderAdmin();
      return;
    }
    if (res.status === 401) {
      alert("Incorrect password!");
      return;
    }
  } catch {
    backendOnline = false;
  }

  // Offline fallback
  if (password === "admin123") {
    document.getElementById("loginSection").classList.add("hidden");
    document.getElementById("dashboard").classList.remove("hidden");
    renderAdmin();
  } else {
    alert("Incorrect password!");
  }
}

function logoutAdmin() {
  adminToken = "";
  sessionStorage.removeItem("foodie_admin_token");
  document.getElementById("dashboard").classList.add("hidden");
  document.getElementById("loginSection").classList.remove("hidden");
  document.getElementById("adminPassword").value = "";
}

document.getElementById("addDishForm").addEventListener("submit", async function(e) {
  e.preventDefault();

  const payload = {
    name: document.getElementById("dishName").value.trim(),
    price: Number(document.getElementById("dishPrice").value),
    category: document.getElementById("dishCategory").value,
    emoji: document.getElementById("dishEmoji").value || "🍽️",
    description: document.getElementById("dishDescription").value || "Fresh food"
  };

  if (!payload.name || payload.price <= 0) {
    alert("Enter a valid dish name and price.");
    return;
  }

  let savedDish = null;
  if (adminToken) {
    try {
      const res = await fetch(`${API_BASE}/api/dishes`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${adminToken}`
        },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        savedDish = await res.json();
        backendOnline = true;
      } else if (res.status === 401) {
        alert("Admin session expired. Please login again.");
        logoutAdmin();
        return;
      }
    } catch {
      backendOnline = false;
    }
  }

  const dish = savedDish || { id: Date.now(), ...payload };
  if (!dishes.some(d => d.id === dish.id)) {
    dishes.push(dish);
  }
  saveData();
  this.reset();
  document.getElementById("dishEmoji").value = "🍽️";
  renderMenu();
  renderAdmin();
  alert("Food item added!");
});

async function deleteDish(id) {
  if (adminToken) {
    try {
      const res = await fetch(`${API_BASE}/api/dishes/${id}`, {
        method: "DELETE",
        headers: { "Authorization": `Bearer ${adminToken}` }
      });
      if (res.status === 401) {
        alert("Admin session expired. Please login again.");
        logoutAdmin();
        return;
      }
      if (res.ok) backendOnline = true;
    } catch {
      backendOnline = false;
    }
  }

  dishes = dishes.filter(d => d.id !== id);
  saveData();
  renderMenu();
  renderAdmin();
}

function renderAdmin() {
  document.getElementById("dishCount").textContent = dishes.length;
  document.getElementById("orderCount").textContent = orders.length;

  document.getElementById("adminDishes").innerHTML =
    dishes.map(d => `
      <div class="admin-item">
        <span>${d.emoji} ${d.name} - ₹${d.price}</span>
        <button onclick="deleteDish(${d.id})">Delete</button>
      </div>
    `).join("");

  document.getElementById("adminOrders").innerHTML =
    orders.map(o => `
      <div class="admin-item">
        <span>
          ${o.name} | Table ${o.table} <strong>(${o.status || "Pending"})</strong><br>
          ${o.items.map(i => `${i.name} × ${i.quantity}`).join(", ")}
          <br>Total: ₹${o.total} · ${o.paymentMethod || "Cash / Card"}${o.paymentRef ? ` (Ref: ${o.paymentRef})` : ""}
        </span>
      </div>
    `).join("") || "<p>No orders yet.</p>";
}

document.getElementById("checkoutForm").addEventListener("submit", async function(e) {
  e.preventDefault();

  if (!cart.length) {
    alert("Your cart is empty!");
    return;
  }

  const paymentMethod = getSelectedPaymentMethod();
  const name = document.getElementById("customerName").value.trim();
  const table = document.getElementById("tableNumber").value.trim();

  if (paymentMethod === "Razorpay") {
    await startRazorpayCheckout(name, table, this);
    return;
  }

  const paymentRef = "";

  let createdOrder = null;
  try {
    const res = await fetch(`${API_BASE}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        table,
        items: cart.map(i => ({ id: i.id, quantity: i.quantity })),
        paymentMethod,
        paymentRef
      })
    });
    if (res.ok) {
      createdOrder = await res.json();
      backendOnline = true;
    } else {
      const err = await res.json().catch(() => ({}));
      if (res.status === 400 && err.error) {
        alert(err.error);
        return;
      }
    }
  } catch {
    backendOnline = false;
  }

  const order = createdOrder || {
    id: Date.now(),
    name,
    table,
    items: cart.map(i => ({...i})),
    total: cart.reduce((s,i) => s+i.price*i.quantity, 0),
    paymentMethod,
    paymentRef,
    status: "Pending",
    date: new Date().toLocaleString()
  };

  window.upsertOrder(order);

  cart = [];
  renderCart();
  renderAdmin();
  if (typeof renderKitchen === "function") renderKitchen();

  this.reset();
  togglePaymentQR();
  closeCart();
  alert(createdOrder
    ? "Order sent live to the kitchen!"
    : "Order saved offline (backend unreachable).");
});

function getCleanMenuURL() {
  const { protocol, hostname, origin, pathname } = window.location;
  // Strip Netlify deploy-preview hash (e.g. 6b2d1e...--site.netlify.app -> site.netlify.app)
  // so the QR stays short, permanent, and easy to scan
  const cleanHost = hostname.replace(/^[a-f0-9]{16,}--([^.]+\.netlify\.app)$/i, "$1");
  const baseOrigin = cleanHost !== hostname ? `${protocol}//${cleanHost}` : origin;
  const cleanPath = pathname.replace(/index\.html$/i, "");
  return `${baseOrigin}${cleanPath}#menu`;
}

async function generateQR() {
  const qrEl = document.getElementById("qrcode");
  const urlDisplay = document.getElementById("qrUrlDisplay");
  if (!qrEl) return;

  let menuURL = getCleanMenuURL();
  const host = window.location.hostname;
  const isLocalHost =
    window.location.protocol === "file:" ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "";

  if (isLocalHost) {
    try {
      const res = await fetch(`${API_BASE}/api/network-info`, { cache: "no-store" });
      if (res.ok) {
        const info = await res.json();
        if (info.menuUrl) menuURL = info.menuUrl;
      }
    } catch {
      // Keep fallback URL if backend is offline
    }
  }

  if (urlDisplay) {
    urlDisplay.textContent = menuURL;
    urlDisplay.title = menuURL;
  }

  if (window.QRCode) {
    qrEl.innerHTML = "";
    new QRCode(qrEl, {
      text: menuURL,
      width: 200,
      height: 200,
      colorDark: "#000000",
      colorLight: "#ffffff",
      correctLevel: QRCode.CorrectLevel.M
    });
  } else {
    qrEl.textContent =
      "QR library failed to load. Check your internet connection.";
  }
}

function downloadQR() {
  const canvas = document.querySelector("#qrcode canvas");
  const image = document.querySelector("#qrcode img");

  if (!canvas && !image?.src) {
    alert("QR code is not ready.");
    return;
  }

  // Add a clean pure-white quiet zone so downloaded QR prints scan reliably
  const pad = 24;
  const size = 256;
  const out = document.createElement("canvas");
  out.width = size + pad * 2;
  out.height = size + pad * 2;
  const ctx = out.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.imageSmoothingEnabled = false;
  if (canvas) {
    ctx.drawImage(canvas, pad, pad, size, size);
  } else {
    ctx.drawImage(image, pad, pad, size, size);
  }

  const a = document.createElement("a");
  a.href = out.toDataURL("image/png");
  a.download = "Foodie-Lovers-Menu-QR.png";
  a.click();
}

function copyRestaurantAddress() {
  const addrEl = document.getElementById("restaurantAddress");
  const btn = document.getElementById("copyAddressBtn");
  if (!addrEl || !btn) return;
  const text = addrEl.textContent.trim();

  const showDone = () => {
    btn.textContent = "✓ Address Copied";
    btn.classList.add("is-copied");
    setTimeout(() => {
      btn.textContent = "Copy Address";
      btn.classList.remove("is-copied");
    }, 2000);
  };

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(showDone).catch(() => {
      window.prompt("Copy restaurant address:", text);
    });
  } else {
    window.prompt("Copy restaurant address:", text);
  }
}

renderMenu();
renderCart();
renderAdmin();
generateQR();
loadDishesFromBackend();
loadPaymentConfig();
