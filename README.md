# YatraBus India — Full-Stack Bus Reservation System

A modern, mobile-responsive full-stack Bus Reservation System built for India with live seat locking, Razorpay test-mode payments, HMAC-signed QR e-tickets, PDF downloads, email confirmations, and a role-protected Admin Console.

---

## Tech Stack

- **Frontend:** React 18 (Vite), TypeScript, Tailwind CSS v3, Framer Motion (with `prefers-reduced-motion` support), Socket.io Client, Recharts, `html5-qrcode`, `lucide-react`, `react-hot-toast`
- **Backend:** Node.js, Express, TypeScript, Prisma ORM, PostgreSQL 16, Socket.io, Zod, Helmet, `express-rate-limit`
- **Auth & Security:** `bcryptjs` (cost 12), JWT (`PASSENGER` / `ADMIN` RBAC), HMAC-SHA256 QR & payment signature verification (`crypto.timingSafeEqual`), raw-body idempotent Razorpay webhooks
- **Payments, Tickets & Email:** Razorpay (test mode + dev simulator fallback), `qrcode`, `pdfkit`, `nodemailer` (SMTP or Ethereal preview URL fallback)

---

## Demo Logins

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@yatrabus.in` | `Admin@1234` |
| **Passenger 1** | `aarav@example.in` | `Travel@1234` |
| **Passenger 2** | `priya@example.in` | `Travel@1234` |

*(One-click demo fill buttons are also built into the login card.)*

---

## Features

### Passenger
- Animated Login / Register page: shifting gradient sky, moving Indian highway bus with spinning wheels, floating card, smooth tab morphing, **shake effect on wrong password**, and full `prefers-reduced-motion` compliance.
- Edit Profile (`+91` phone validation, home city, gender).
- Search by source, destination, and IST date (`DD/MM/YYYY`) across **12 Indian cities** & **24 bidirectional routes** seeded for the **next 30 days**, with smart **"No buses found"** empty states (alternate dates & reverse-route suggestions).
- Filter by **AC / Non-AC**, **Sleeper / Seater / Semi-Sleeper**, **Max Fare (₹)**, **Departure Time (IST)**, and sort by earliest, cheapest, highest rated, or fastest.
- Interactive **Lower & Upper deck live seat map** powered by Socket.io, **5-minute seat hold**, **max 6 seats per user**, boarding & dropping points with landmarks & IST timings.
- **Razorpay Test Mode** checkout (UPI, Card, Net Banking) with server-side signature & webhook verification, failed payment retry, and automatic **100% refund** if a late payment arrives after hold expiry when seats were taken.
- **HMAC-signed QR e-ticket**, **PDF download** (with embedded QR & GST tax invoice), and **email confirmation** with PDF attachment.
- **My Bookings** (Upcoming / Completed / Cancelled), tiered **cancellation refund preview**, and **post-trip star ratings**.

### Admin Console (`/admin`, strictly `ADMIN` role)
- **Analytics Dashboard:** Gross revenue (₹), GST collected, occupancy rate, confirmed/cancelled/conflict counts, Recharts popular routes & daily revenue trend, recent bookings table.
- **Fleet, Routes & Fares:** Add buses (auto-generates Upper/Lower seat layouts), schedule departures (with multi-day repeat), and edit schedule fares.
- **Verify QR Tickets:** Live camera scanner (`html5-qrcode`) or manual PNR / signed JSON check with tamper detection & double check-in protection.
- **Settings:** Configure AC GST (**5%**), Non-AC GST (**0%**), seat hold duration (**5 min**), max seats per user (**6**), and cancellation refund rule tiers.

---

## Indian Localization & Seed Data

- **Cities (12):** Bengaluru, Mysuru, Mangaluru, Hubballi, Chennai, Hyderabad, Mumbai, Pune, Goa, Delhi, Jaipur, Agra.
- **Routes:** 24 bidirectional routes with realistic fares in `₹`, distances, durations, and boarding/dropping landmarks.
- **Schedules:** 2,160 seeded departures rolling across the next 30 days in **IST (`Asia/Kolkata`)**.
- **Formatting:** `en-IN` currency/number format, `DD/MM/YYYY` dates, `+91` 10-digit Indian mobile numbers.
- **GST:** Configurable on `/admin/settings` (default **5% AC**, **0% Non-AC**).

---

## Project Structure

```text
yatrabus-india/
├── .env.example
├── .gitignore
├── docker-compose.yml       # Optional PostgreSQL 16 container
├── package.json             # Convenience workspace scripts
├── server/
│   ├── .env.example         # Copy to server/.env
│   ├── prisma/
│   │   ├── schema.prisma    # Full schema with SeatAllocation uniqueness guard
│   │   ├── migrations/
│   │   └── seed.ts          # 12 cities, 24 routes, 12 buses, 2,160 schedules, 3 demo users
│   ├── scripts/
│   │   └── test-double-booking.ts  # Two-user race + max-6 + late-payment refund test
│   └── src/
│       ├── app.ts, index.ts
│       ├── config/          # env, db, razorpay, mailer
│       ├── middleware/      # auth (JWT+RBAC), validate (Zod), rateLimit, errorHandler
│       ├── socket/          # Socket.io room broadcasts per schedule/user
│       ├── jobs/            # 20s expired-hold sweeper
│       ├── services/        # booking.service (ACID TX), payment.service (Razorpay+webhook)
│       ├── controllers/     # auth, city, schedule, booking, payment, ticket, myBookings, admin
│       ├── routes/
│       └── utils/           # ist, pnr, fare, refund, seatLayouts, pdfTicket, emailTemplates
└── client/
    ├── .env.example         # Copy to client/.env
    ├── vite.config.ts       # API/WS proxy + manual chunk splitting
    └── src/
        ├── api/             # fetch wrapper + Socket.io singleton
        ├── context/         # AuthContext
        ├── components/      # layout, auth, search, booking, admin
        ├── pages/           # Auth, Home, SearchResults, SeatSelection, Checkout, Ticket, MyBookings, Profile
        └── pages/admin/     # Dashboard, Fleet, VerifyQr, Settings
```

---

## Local Setup Steps

### Prerequisites
- **Node.js** v20+ (tested on v26.15.1)
- **PostgreSQL** 16 running on `localhost:5432` (local install or `docker compose up -d`)

### 1. Configure Environment Files
Copy `server/.env.example` → `server/.env` and `client/.env.example` → `client/.env`, then set strong secrets for `JWT_SECRET` and `QR_SECRET` and your PostgreSQL `DATABASE_URL`:

```env
DATABASE_URL=postgresql://yatrabus:yatrabus_dev_password@localhost:5432/yatrabus_india?schema=public
CORS_ORIGIN=http://localhost:5173,http://127.0.0.1:5173
```

> **Razorpay Test Mode (Optional):** Leave `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` blank to use the built-in **Test Mode Simulator** (still runs real HMAC signature checks, DB transactions, QR signing, PDFs & emails). To use Razorpay's official test popup, add your `rzp_test_...` keys and `RAZORPAY_WEBHOOK_SECRET` to `server/.env` and set `VITE_RAZORPAY_KEY_ID` in `client/.env`.
>
> **Email (Optional):** Leave `SMTP_*` blank to auto-use **Ethereal** test preview URLs (printed in server console and linked on the Ticket page).

### 2. Install Dependencies
```bash
npm run install:all
```

### 3. Migrate & Seed Database
```bash
cd server
npx prisma migrate dev --name init
npm run db:seed
```

### 4. Start Both Servers
In **Terminal 1** (Backend API on `http://localhost:5000`):
```bash
npm run dev:server
```
In **Terminal 2** (Frontend on `http://127.0.0.1:5173`):
```bash
npm run dev:client
```

Open **http://127.0.0.1:5173/** in your browser.

---

## Two-User Double-Booking & Reliability Test

With PostgreSQL and the backend server running, execute:

```bash
npm run test:concurrency
```

This automated script (`server/scripts/test-double-booking.ts`) verifies:
1. **Simultaneous Race:** Aarav & Priya request the exact same seat at the exact same instant → **exactly one `201 Created`**, **one `409 SEAT_CONFLICT`**, and **1 row** in `SeatAllocation`.
2. **Max Seat Limit:** Requesting 7 seats is rejected with `400 Bad Request`.
3. **Late Payment After Hold Expiry:** First user's hold expires → second user holds & pays (confirmed) → first user's late payment arrives → marked `LATE_PAYMENT_CONFLICT`, **auto-refunded 100%**, and the seat remains exclusively with the second user.
4. Automatically cleans up all test bookings created during the run.

---

## Razorpay Webhook Setup (Test Mode)

1. Expose your local backend with a tunnel tool (e.g., `ngrok http 5000`).
2. In the **Razorpay Test Dashboard → Webhooks**, add:
   - **URL:** `https://<your-tunnel>/api/payments/webhook`
   - **Secret:** same value as `RAZORPAY_WEBHOOK_SECRET` in `server/.env`
   - **Events:** `payment.captured`, `payment.failed`, `refund.processed`
3. Note: `/api/payments/webhook` is mounted with `express.raw({ type: 'application/json' })` **before** `express.json()` so HMAC-SHA256 verification always uses the exact raw body, and `PaymentWebhookLog.eventId` guarantees idempotency.

---

## Security Checklist

- Passwords hashed with `bcryptjs` (cost 12); never returned by any endpoint.
- Strict **Zod** validation on all inputs (including `+91[6-9]\d{9}` phone numbers and password rules).
- JWT auth + role guard (`requireRole('ADMIN')`) on all `/api/admin/*` endpoints.
- Ownership checks on `/ticket`, `/pdf`, `/refund-preview`, `/cancel`, `/review`, and `/hold`.
- `helmet` security headers, restricted `CORS_ORIGIN`, `express-rate-limit` (stricter limit on `/api/auth/*`).
- All amounts calculated server-side from PostgreSQL records; client totals never trusted.
- All secrets stored in `.env` files excluded by `.gitignore`.
