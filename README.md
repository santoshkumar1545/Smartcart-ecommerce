# SmartCart — Personalized Smart E-Commerce Platform

**Live Website:** [https://smartcart-web-1orx.onrender.com/](https://smartcart-web-1orx.onrender.com/)

SmartCart is a full-stack, personalized e-commerce platform built with **React (Vite + Tailwind CSS + Framer Motion)**, **FastAPI**, **SQLAlchemy 2.0 + Alembic**, **PostgreSQL**, **JWT + Google OAuth 2.0**, **Razorpay (Test Mode)**, **ReportLab PDF Invoices**, and **SMTP Transactional Emails**.

---

## Project Architecture & Folder Structure

```text
Smartcart-ai/
├── docker-compose.yml              # Local PostgreSQL 16 service
├── README.md                       # Setup, architecture, and run guide
├── backend/
│   ├── alembic.ini                 # Alembic migration configuration
│   ├── alembic/
│   │   ├── env.py                  # SQLAlchemy metadata binding for migrations
│   │   └── versions/
│   │       └── 0001_initial_schema.py  # Initial DDL for all 18 tables
│   ├── app/
│   │   ├── main.py                 # FastAPI entrypoint, CORS, /uploads static mount, lifespan seeding
│   │   ├── core/
│   │   │   ├── config.py           # Environment settings (Pydantic Settings)
│   │   │   ├── database.py         # SQLAlchemy engine & session dependency
│   │   │   ├── security.py         # Bcrypt password hashing, JWT creation/decode, reset tokens
│   │   │   └── dependencies.py     # Auth bearer dependencies & admin RBAC guard
│   │   ├── models/
│   │   │   ├── user.py             # User, UserProfile, Address, UserPreference, PasswordResetToken
│   │   │   ├── catalog.py          # Category, Product, ProductImage, Wishlist, Review, ProductView
│   │   │   └── commerce.py         # Coupon, Cart, CartItem, Order, OrderItem, Payment, Invoice
│   │   ├── schemas/                # Pydantic v2 request/response validation schemas
│   │   ├── services/
│   │   │   ├── auth_service.py     # Local auth, Google OAuth verification, time-limited resets
│   │   │   ├── recommendation_service.py  # Modular BaseRecommender + RuleBasedRecommender
│   │   │   ├── order_service.py    # Shared pricing/coupon engine, stock check, idempotent checkout
│   │   │   ├── payment_service.py  # Razorpay Test Mode order creation & HMAC signature verification
│   │   │   ├── invoice_service.py  # Branded ReportLab PDF GST invoice generator
│   │   │   ├── email_service.py    # SMTP transactional mailer with PDF attachments & dev fallback
│   │   │   └── seed_service.py     # Sample categories, 16 products, coupons, demo shopper & admin
│   │   └── routers/                # Modular REST API routers (/api/v1/*)
│   └── tests/
│       ├── conftest.py             # Isolated test client & DB fixtures
│       └── test_smartcart_api.py   # End-to-end integration test suite
└── frontend/
    ├── index.html                  # Google Identity Services & Razorpay Checkout scripts
    ├── package.json
    ├── tailwind.config.js
    ├── vite.config.js              # Dev server & /api proxy to FastAPI
    └── src/
        ├── api/client.js           # Axios instance with automatic JWT refresh
        ├── context/                # AuthContext & CartContext global state
        ├── components/             # Navbar (live suggestions), ProductCard, OrderTimeline, etc.
        └── pages/                  # Storefront, Auth, Profile Wizard, Checkout, Account, Admin Console
```

---

## Database Schema (18 Tables)

Implemented in `backend/app/models/` and `backend/alembic/versions/0001_initial_schema.py`:
1. `users`
2. `user_profiles`
3. `addresses`
4. `user_preferences`
5. `password_reset_tokens`
6. `categories`
7. `products`
8. `product_images`
9. `carts`
10. `cart_items`
11. `orders`
12. `order_items`
13. `payments`
14. `invoices`
15. `wishlists`
16. `reviews`
17. `coupons`
18. `product_views`

---

## Local Setup & Running Instructions

### 1. Start PostgreSQL
Using Docker:
```bash
docker compose up -d
```
Or point `DATABASE_URL` in `backend/.env` to your local PostgreSQL 16/18 instance (`createdb smartcart`).

### 2. Configure Backend
```bash
cd backend
cp .env.example .env
# Edit .env with your PostgreSQL credentials, SECRET_KEY, and optional Google/Razorpay/SMTP keys
```

Install dependencies & run Alembic migrations:
```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
```

Start the FastAPI backend:
```bash
uvicorn app.main:app --reload --port 8000
```
On startup, SmartCart seeds 6 categories, 16 sample products, 3 discount coupons (`SMART10`, `WELCOME250`, `PREMIUM15`), and demo accounts.

> **Note for Windows Smart App Control environments:** If your machine blocks unsigned native `.pyd` extensions inside `.venv` or `@rollup/rollup-win32-x64-msvc` in `node_modules`, `frontend/package.json` uses `@rollup/wasm-node` via `overrides` and backend pure-Python packages work alongside the trusted Python runtime.

### 3. Configure & Run Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

### 4. Run Backend Tests
```bash
pytest backend/tests -v
```

---

## Demo Accounts & Sample Coupons

- **Customer Demo:** `aria@smartcart.com` / `Shopper@1234`
- **Admin Console:** `admin@smartcart.com` / `Admin@1234` (at `/admin/login`)
- **Coupons:**
  - `SMART10` — 10% off orders above ₹1,500
  - `WELCOME250` — Flat ₹250 off orders above ₹1,200
  - `PREMIUM15` — 15% off orders above ₹5,000

---

## Integrations Notes

- **Google OAuth 2.0:** Set `GOOGLE_CLIENT_ID` in `backend/.env` and `VITE_GOOGLE_CLIENT_ID` in `frontend/.env`. Tokens are verified server-side via `google-auth`.
- **Razorpay Test Mode:** Set `RAZORPAY_KEY_ID` (`rzp_test_*`) and `RAZORPAY_KEY_SECRET` in `backend/.env`. All online payments undergo HMAC-SHA256 signature verification on the backend. When test keys are omitted, SmartCart runs a server-signed local Razorpay test-mode gateway simulator so you can verify the complete payment and invoice workflow end-to-end.
- **SMTP Email:** Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, and `SMTP_PASSWORD` in `backend/.env`. When left empty and `EMAIL_CONSOLE_FALLBACK=true`, transactional emails (welcome, password reset, order confirmation + PDF invoice attachment, shipment/delivery updates) are logged cleanly to the backend console.
