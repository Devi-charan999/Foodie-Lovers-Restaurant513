# Foodie Lovers Restaurant — Backend

A ready-to-run **Node.js + Express + Socket.IO** backend for your digital QR menu, Cart Checkout (Cash/Card & UPI QR), Kitchen Dashboard, and Admin Panel.

## Technologies Used
- **Runtime:** Node.js (v18+)
- **API Framework:** Express.js
- **Real-Time Live Orders:** Socket.IO (pushes new orders straight to the Kitchen Dashboard across phones/tablets)
- **Authentication:** JWT (`jsonwebtoken`) for Admin add/delete menu endpoints
- **Database (starter):** Local JSON file (`backend/data/db.json`, zero setup needed, pre-seeded with all 12 Foodie Lovers dishes)
- **Config:** `dotenv` (`.env` file for passwords/secrets)

## Quick Start
```bash
cd backend
cp .env.example .env
npm install
npm start
```
Then open **http://localhost:3000** — Express serves both your API (`/api/*`) and your existing website (`../index.html`).

## API Endpoints
| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server health check |
| `POST` | `/api/admin/login` | Public | Admin login → returns JWT token |
| `GET` | `/api/dishes` | Public | List dishes (`?category=`, `?search=`) |
| `POST` | `/api/dishes` | Admin JWT | Add new dish |
| `DELETE` | `/api/dishes/:id` | Admin JWT | Delete dish |
| `GET` | `/api/orders` | Kitchen/Admin | List all orders |
| `POST` | `/api/orders` | Public | Create order (server verifies dish prices!) |
| `PATCH` | `/api/orders/:id/status` | Kitchen/Admin | Update status (`Pending` → `Preparing` → `Ready` → `Completed`) |
| `DELETE` | `/api/orders/:id` | Kitchen/Admin | Delete order |

## Real-Time Socket.IO Events
- `order:created` — emitted when a customer places an order
- `order:updated` — emitted when the kitchen changes order status
- `order:deleted` — emitted when an order is removed
- `dishes:updated` — emitted when an admin adds or removes a dish

## Upgrading for Production
- **Database:** Replace `readDb()` / `writeDb()` in `server.js` with **MongoDB Atlas** (`mongoose`), **PostgreSQL** (`pg`/`prisma`), or **Supabase**.
- **Payments:** Add **Razorpay** or **PhonePe PG** webhooks to verify UPI payments automatically before marking an order `Paid`.
- **Auth:** Protect `/api/orders` (`GET`/`PATCH`/`DELETE`) with kitchen/admin authentication before deploying publicly.
- **Hosting:** Deploy on **Render**, **Railway**, **Fly.io**, or **VPS (PM2 + Nginx)**.
