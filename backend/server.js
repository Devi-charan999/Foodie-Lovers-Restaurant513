require("dotenv").config();
const path = require("path");
const fs = require("fs");
const http = require("http");
const os = require("os");
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const Razorpay = require("razorpay");
const { Server } = require("socket.io");

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";
const JWT_SECRET = process.env.JWT_SECRET || "dev_only_secret_change_in_env";
const RAZORPAY_KEY_ID = (process.env.RAZORPAY_KEY_ID || "").trim();
const RAZORPAY_KEY_SECRET = (process.env.RAZORPAY_KEY_SECRET || "").trim();
const razorpayEnabled = Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET);
const razorpay = razorpayEnabled
  ? new Razorpay({ key_id: RAZORPAY_KEY_ID, key_secret: RAZORPAY_KEY_SECRET })
  : null;
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");

const DEFAULT_DISHES = [
  { id: 1, name: "Veg Burger", price: 129, category: "Burgers", emoji: "🍔", image: "images/veg-burger.jpg", description: "Fresh vegetable burger" },
  { id: 2, name: "Pizza", price: 249, category: "Main Course", emoji: "🍕", image: "images/pizza.jpg", description: "Cheesy delicious pizza" },
  { id: 3, name: "Paneer Tikka", price: 189, category: "Starters", emoji: "🥘", image: "images/paneer-tikka.jpg", description: "Spicy grilled paneer" },
  { id: 4, name: "Pasta", price: 219, category: "Main Course", emoji: "🍝", image: "images/pasta.jpg", description: "Creamy Italian pasta" },
  { id: 5, name: "Fresh Juice", price: 69, category: "Drinks", emoji: "🥤", image: "images/fresh-juice.jpg", description: "Fresh fruit juice" },
  { id: 6, name: "Chocolate Cake", price: 99, category: "Desserts", emoji: "🍰", image: "images/chocolate-cake.jpg", description: "Sweet chocolate cake" },
  { id: 7, name: "Hyderabadi Dum Biryani", price: 249, category: "Biryanis", emoji: "🍛", image: "images/hyderabadi-dum-biryani.jpg", description: "Aromatic saffron basmati slow-cooked with rich dum spices" },
  { id: 8, name: "Chicken Dum Biryani", price: 279, category: "Biryanis", emoji: "🍗", image: "images/chicken-dum-biryani.jpg", description: "Juicy spiced chicken layered with fragrant basmati rice" },
  { id: 9, name: "Mutton Biryani", price: 349, category: "Biryanis", emoji: "🍲", image: "images/mutton-biryani.jpg", description: "Tender slow-cooked mutton in classic royal biryani masala" },
  { id: 10, name: "Paneer Tikka Biryani", price: 229, category: "Biryanis", emoji: "🥘", image: "images/paneer-tikka-biryani.jpg", description: "Smoky grilled paneer cubes layered with spiced rice" },
  { id: 11, name: "Veg Biryani", price: 179, category: "Biryanis", emoji: "🍚", image: "images/veg-biryani.jpg", description: "Garden fresh vegetables cooked with aromatic whole spices" },
  { id: 12, name: "Egg Biryani", price: 199, category: "Biryanis", emoji: "🥚", image: "images/egg-biryani.jpg", description: "Masala-roasted eggs layered in flavorful dum biryani rice" }
];

const VALID_STATUSES = new Set(["Pending", "Preparing", "Ready", "Completed"]);

// Local JSON database helper (swap with MongoDB/PostgreSQL/MySQL in production)
function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({ dishes: DEFAULT_DISHES, orders: [] }, null, 2));
  }
}

function readDb() {
  ensureDb();
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}

function writeDb(data) {
  ensureDb();
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// Express + Socket.IO setup
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(cors());
app.use(express.json());

// Auth middleware for admin-only endpoints
function requireAdmin(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Admin login required" });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload.role !== "admin") return res.status(403).json({ error: "Forbidden" });
    req.admin = payload;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

// Health check
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    restaurant: process.env.RESTAURANT_NAME || "Foodie Lovers Restaurant",
    timestamp: new Date().toISOString()
  });
});

// Admin login
app.post("/api/admin/login", (req, res) => {
  const { password } = req.body || {};
  if (!password || password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Incorrect password" });
  }
  const token = jwt.sign({ role: "admin" }, JWT_SECRET, { expiresIn: "12h" });
  res.json({ token });
});

// Public: get all dishes (supports ?category=Biryanis&search=dum)
app.get("/api/dishes", (req, res) => {
  const db = readDb();
  let list = db.dishes;
  const { category, search } = req.query;
  if (category && category !== "All") {
    list = list.filter((d) => d.category.toLowerCase() === String(category).toLowerCase());
  }
  if (search) {
    const q = String(search).toLowerCase();
    list = list.filter(
      (d) => d.name.toLowerCase().includes(q) || (d.description || "").toLowerCase().includes(q)
    );
  }
  res.json(list);
});

// Admin: add a dish
app.post("/api/dishes", requireAdmin, (req, res) => {
  const { name, price, category, emoji, image, description } = req.body || {};
  const numericPrice = Number(price);
  if (!name || !String(name).trim() || !Number.isFinite(numericPrice) || numericPrice <= 0) {
    return res.status(400).json({ error: "Valid dish name and price are required" });
  }
  const db = readDb();
  const dish = {
    id: Date.now(),
    name: String(name).trim(),
    price: numericPrice,
    category: String(category || "Main Course").trim(),
    emoji: String(emoji || "🍽️").trim(),
    image: image ? String(image).trim() : "",
    description: String(description || "Freshly prepared dish").trim()
  };
  db.dishes.push(dish);
  writeDb(db);
  io.emit("dishes:updated", db.dishes);
  res.status(201).json(dish);
});

// Admin: delete a dish
app.delete("/api/dishes/:id", requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const db = readDb();
  const before = db.dishes.length;
  db.dishes = db.dishes.filter((d) => d.id !== id);
  if (db.dishes.length === before) return res.status(404).json({ error: "Dish not found" });
  writeDb(db);
  io.emit("dishes:updated", db.dishes);
  res.json({ deleted: id });
});

// Helper: verify cart items & compute authoritative total from server DB
function verifyCartItems(db, items) {
  if (!Array.isArray(items) || !items.length) {
    return { error: "Order must include at least one item" };
  }
  const verifiedItems = [];
  for (const item of items) {
    const qty = Number(item.quantity);
    const dish = db.dishes.find((d) => d.id === Number(item.id));
    if (!dish || !Number.isInteger(qty) || qty <= 0) {
      return { error: "Invalid dish or quantity in order" };
    }
    verifiedItems.push({
      id: dish.id,
      name: dish.name,
      price: dish.price,
      emoji: dish.emoji,
      quantity: qty
    });
  }
  const total = verifiedItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
  return { verifiedItems, total };
}

// Public: payment config (never exposes secret key!)
app.get("/api/payments/config", (_req, res) => {
  res.json({
    razorpayEnabled,
    keyId: razorpayEnabled ? RAZORPAY_KEY_ID : ""
  });
});

// Razorpay Step 1: Create server-verified order in paise
app.post("/api/payments/razorpay/create-order", async (req, res) => {
  if (!razorpay) {
    return res.status(503).json({
      error: "Razorpay is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in backend/.env and restart the server."
    });
  }
  const { name, table, items } = req.body || {};
  if (!name || !String(name).trim() || !table || !String(table).trim()) {
    return res.status(400).json({ error: "Customer name and table number are required" });
  }
  const db = readDb();
  const checked = verifyCartItems(db, items);
  if (checked.error) return res.status(400).json({ error: checked.error });

  try {
    const amountPaise = Math.round(checked.total * 100);
    const rzpOrder = await razorpay.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: `fl_${Date.now()}`,
      notes: {
        customerName: String(name).trim(),
        table: String(table).trim()
      }
    });
    res.json({
      orderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      keyId: RAZORPAY_KEY_ID,
      total: checked.total
    });
  } catch (err) {
    console.error("Razorpay order creation failed:", err?.message || err);
    res.status(500).json({ error: "Failed to create Razorpay order" });
  }
});

// Razorpay Step 2: Cryptographically verify payment signature, then save order
app.post("/api/payments/razorpay/verify", (req, res) => {
  if (!razorpayEnabled) {
    return res.status(503).json({ error: "Razorpay is not configured" });
  }
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    name,
    table,
    items
  } = req.body || {};

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: "Missing Razorpay payment fields" });
  }

  const expected = crypto
    .createHmac("sha256", RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(String(razorpay_signature), "utf8");
  const isValid =
    expectedBuf.length === receivedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, receivedBuf);

  if (!isValid) {
    return res.status(400).json({ error: "Payment verification failed (invalid signature)" });
  }

  const db = readDb();
  const checked = verifyCartItems(db, items);
  if (checked.error) return res.status(400).json({ error: checked.error });

  const order = {
    id: Date.now(),
    name: String(name || "Guest").trim(),
    table: String(table || "-").trim(),
    items: checked.verifiedItems,
    total: checked.total,
    paymentMethod: "Razorpay",
    paymentStatus: "Paid",
    paymentRef: String(razorpay_payment_id),
    razorpayOrderId: String(razorpay_order_id),
    status: "Pending",
    date: new Date().toLocaleString()
  };

  db.orders.unshift(order);
  writeDb(db);
  io.emit("order:created", order);
  res.status(201).json(order);
});

// Public/Customer: place a new order (Cash / Card or manual UPI QR)
app.post("/api/orders", (req, res) => {
  const { name, table, items, paymentMethod, paymentRef } = req.body || {};
  if (!name || !String(name).trim() || !table || !String(table).trim()) {
    return res.status(400).json({ error: "Customer name and table number are required" });
  }
  const db = readDb();
  const checked = verifyCartItems(db, items);
  if (checked.error) return res.status(400).json({ error: checked.error });

  const order = {
    id: Date.now(),
    name: String(name).trim(),
    table: String(table).trim(),
    items: checked.verifiedItems,
    total: checked.total,
    paymentMethod: paymentMethod === "UPI QR" ? "UPI QR" : "Cash / Card",
    paymentStatus: paymentMethod === "UPI QR" ? "Pending Verification" : "Pay at Table",
    paymentRef: paymentRef ? String(paymentRef).trim() : "",
    status: "Pending",
    date: new Date().toLocaleString()
  };

  db.orders.unshift(order);
  writeDb(db);
  io.emit("order:created", order); // Pushes live to Kitchen Dashboard!
  res.status(201).json(order);
});

// Kitchen/Admin: list orders
app.get("/api/orders", (_req, res) => {
  const db = readDb();
  res.json(db.orders);
});

// Kitchen/Admin: update order status (Pending -> Preparing -> Ready -> Completed)
app.patch("/api/orders/:id/status", (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body || {};
  if (!VALID_STATUSES.has(status)) {
    return res.status(400).json({ error: "Invalid status value" });
  }
  const db = readDb();
  const order = db.orders.find((o) => o.id === id);
  if (!order) return res.status(404).json({ error: "Order not found" });
  order.status = status;
  writeDb(db);
  io.emit("order:updated", order);
  res.json(order);
});

// Kitchen/Admin: remove an order
app.delete("/api/orders/:id", (req, res) => {
  const id = Number(req.params.id);
  const db = readDb();
  const before = db.orders.length;
  db.orders = db.orders.filter((o) => o.id !== id);
  if (db.orders.length === before) return res.status(404).json({ error: "Order not found" });
  writeDb(db);
  io.emit("order:deleted", id);
  res.json({ deleted: id });
});

function getLocalIPv4() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const [name, addrs] of Object.entries(nets)) {
    for (const net of addrs || []) {
      const isV4 = net.family === "IPv4" || net.family === 4;
      if (!isV4 || net.internal) continue;
      if (net.address.startsWith("169.254.")) continue;
      candidates.push({ name, address: net.address });
    }
  }
  const preferred =
    candidates.find((c) => /wi-?fi|wlan|wireless/i.test(c.name) && /^192\.168\./.test(c.address)) ||
    candidates.find((c) => /^192\.168\./.test(c.address)) ||
    candidates.find((c) => /^10\./.test(c.address)) ||
    candidates[0];
  return preferred ? preferred.address : "localhost";
}

// Public: network URL for scannable phone QR codes
app.get("/api/network-info", (_req, res) => {
  const publicUrl = (process.env.PUBLIC_URL || "").trim().replace(/\/+$/, "");
  const localIp = getLocalIPv4();
  const baseUrl = publicUrl || `http://${localIp}:${PORT}`;
  res.json({
    localIp,
    port: PORT,
    baseUrl,
    menuUrl: `${baseUrl}/#menu`
  });
});

// Serve the existing frontend directly from parent folder
app.use(express.static(path.join(__dirname, "..")));

io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);
  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  ensureDb();
  const localIp = getLocalIPv4();
  console.log(`Foodie Lovers server running at:`);
  console.log(`  Local:   http://localhost:${PORT}`);
  console.log(`  Network: http://${localIp}:${PORT}  (scan QR from phone on same Wi-Fi)`);
});
