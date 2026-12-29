# JewelWish AI — Multi-Tenant AI SaaS Platform

**JewelWish AI** is a production-minded customer engagement and marketing automation platform built specifically for jewellery retailers. It enables stores to track upcoming birthdays and anniversaries, generate personalized luxury greeting cards, share verified daily gold and silver rates, manage promotional offers, and coordinate consent-first Voice AI & WhatsApp campaigns across isolated tenant workspaces.

> **Safe Demo Notice:** Stage 1 ships in **safe simulation mode**. External phone calls (Exotel), WhatsApp deliveries (Meta Cloud API), and AI scripts use modular mock adapters. Gold & silver rates in the demo store are clearly labelled **sample rates** — never fabricated live market prices.

---

## Architecture

Modular monolith repository layout:

```
JewelWish-AI/
├── frontend/          # Next.js (App Router) + TypeScript + Tailwind CSS + Recharts
├── backend/           # Express.js + TypeScript + Zod + Prisma ORM REST API
├── database/          # PostgreSQL Prisma schema, migrations, RLS SQL & seed script
├── workers/           # Background jobs (in-process default; BullMQ/Redis stub ready)
├── shared/            # @jewelwish/shared types, enums, 7 languages, 5 templates
├── docs/              # Architecture, API, Database & AI Integration docs
├── .env.example       # Complete environment variable template
└── README.md
```

---

## Demo Login Credentials (Fictional Store)

- **Store Name:** Royal Heritage Jewellers (Mumbai — Fictional)
- **Email:** `admin@royalheritage.demo`
- **Password:** `JewelWish@2026`
- **Role:** `OWNER`

---

## Prerequisites (Windows — No Docker Required)

1. **Node.js 24** (and npm)
2. **PostgreSQL 15/16/17** installed locally on Windows (default port `5432`)
   - During setup, create a UTF-8 database named `jewelwish_ai` (via pgAdmin or `psql`):
     ```sql
     CREATE DATABASE jewelwish_ai
       WITH ENCODING 'UTF8'
       LC_COLLATE 'C'
       LC_CTYPE 'C'
       TEMPLATE template0;
     ```
     *(Using `UTF8` is important on Windows so `₹` currency symbols and regional Indian languages store cleanly.)*
3. **Git** (optional for version control)

---

## Exact Windows Setup Instructions (PowerShell)

### 1. Build the shared package
```powershell
cd D:\JewelWish-AI\shared
npm install
npm run build
```

### 2. Configure environment variables
Copy `.env.example` to `backend\.env` and `frontend\.env.local`:

```powershell
cd D:\JewelWish-AI
Copy-Item .env.example backend\.env
```

Update `DATABASE_URL` in `backend\.env` if your local PostgreSQL username/password differs from `postgres:postgres`:
```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/jewelwish_ai?schema=public"
```

Create `frontend\.env.local`:
```powershell
@"
NEXT_PUBLIC_API_URL="http://localhost:4000/api/v1"
NEXT_PUBLIC_APP_NAME="JewelWish AI"
"@ | Set-Content D:\JewelWish-AI\frontend\.env.local
```

### 3. Install backend deps, migrate database & seed demo store
```powershell
cd D:\JewelWish-AI\backend
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run db:seed
```

*(Optional defense-in-depth)* Apply PostgreSQL Row Level Security policies:
```powershell
psql "postgresql://postgres:postgres@localhost:5432/jewelwish_ai" -f D:\JewelWish-AI\database\sql\rls.sql
```

### 4. Install frontend & workers dependencies
```powershell
cd D:\JewelWish-AI\frontend
npm install

cd D:\JewelWish-AI\workers
npm install
```

---

## Running the Application (Separate PowerShell Terminals)

### Terminal 1 — Backend API (`http://localhost:4000`)
```powershell
cd D:\JewelWish-AI\backend
npm run dev
```

### Terminal 2 — Frontend Dashboard (`http://localhost:3000`)
```powershell
cd D:\JewelWish-AI\frontend
npm run dev
```

### Terminal 3 (Optional) — Background Worker Sweep
```powershell
cd D:\JewelWish-AI\workers
npm run worker:once
```

Open **http://localhost:3000** in your browser and sign in with the demo credentials above (or click **Use Demo** on the login page).

---

## Key Features Implemented

- **Authentication & Multi-Tenancy**: JWT + HttpOnly cookie auth, bcryptjs password hashing, RBAC middleware, store registration, PostgreSQL tenant isolation + RLS SQL, audit logging.
- **Executive Overview**: 7 live KPI cards, Recharts engagement trend & campaign performance charts, sample gold/silver rate card, upcoming birthdays & anniversaries feed.
- **Customers**: Full CRUD, search, status/language/birthday/anniversary filters (year-end wrap-around safe), CSV import with sample template, delete confirmation, customer profile view, WhatsApp/Voice consent & opt-out controls.
- **Gold & Silver Rates**: Manual entry for 24K/22K/18K gold and silver per gram, clearly marked sample rate badges, history table, Recharts trend line.
- **Offers**: Full CRUD with `ACTIVE` / `SCHEDULED` / `EXPIRED` / `PAUSED` tabs, making charge discounts, promo codes.
- **Greeting Studio**: 5 luxury templates, 7 languages (`en`, `hi`, `mr`, `gu`, `ta`, `te`, `kn`), store monogram branding, optional offer & sample rate strip, live preview, deterministic 1080×1080 PNG generation & download via `@resvg/resvg-js`.
- **Campaigns**: Create Birthday/Anniversary/Festival/Promotional campaigns, eligible customer loader, personalized preview, safe simulation execution that enforces consent (`SKIPPED_NO_CONSENT`), results modal with PNG downloads.
- **Voice AI (Simulated)**: Call history table, transcript viewer, direct simulated call trigger, Exotel/STT/TTS adapter readiness panel.
- **WhatsApp (Mock Provider)**: Business account config placeholders, template catalog, simulated delivery log, direct mock send modal with optional greeting card attachment.
- **Analytics**: Consent opt-in rates, channel comparison, preferred language donut chart, call outcomes, customer status breakdown.
- **Settings**: Store branding form, team members list, subscription card, AI integration registry, audit logs.

---

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/API.md](docs/API.md)
- [docs/DATABASE.md](docs/DATABASE.md)
- [docs/AI_INTEGRATIONS.md](docs/AI_INTEGRATIONS.md)
- [docs/WHATSAPP_COMMERCIAL_SETUP.md](docs/WHATSAPP_COMMERCIAL_SETUP.md)
