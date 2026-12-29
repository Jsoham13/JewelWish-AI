# JewelWish AI — Architecture Overview

JewelWish AI is designed as a **modular monolith** multi-tenant SaaS platform. This keeps local Windows development simple, avoids premature microservices complexity, and provides clean module boundaries ready for future horizontal scaling.

## Repository Structure

```
JewelWish-AI/
├── frontend/          # Next.js (App Router) + TypeScript + Tailwind + Recharts
├── backend/           # Express + TypeScript REST API + Prisma Client + adapters
├── database/
│   ├── prisma/        # schema.prisma, migrations/, seed.ts
│   └── sql/           # rls.sql (PostgreSQL Row Level Security policies)
├── workers/           # In-process scheduled jobs (BullMQ/Redis adapter ready)
├── shared/            # @jewelwish/shared types, enums, languages, templates
├── docs/              # Architecture, API, Database, AI Integration guides
├── .env.example       # Safe placeholder environment variables
├── .gitignore
└── README.md
```

## Multi-Tenant Isolation Model

1. **Tenant Ownership**: Every tenant-owned PostgreSQL table includes a non-null `tenant_id UUID` foreign key referencing `tenants(id)`.
2. **Application Layer**: Every authenticated request passes through `requireAuth`, which verifies the JWT and attaches `req.tenantId` from the database user record. All API queries filter explicitly by `tenantId`.
3. **Database Layer (Defense-in-Depth)**: `database/sql/rls.sql` enables PostgreSQL Row Level Security (RLS) policies scoped to `current_setting('app.current_tenant_id', true)`. The backend provides `withTenantContext(tenantId, fn)` in `backend/src/lib/prisma.ts`.
4. **Role-Based Access Control (RBAC)**: Sensitive operations (rate updates, offer CRUD, WhatsApp config, store profile edits) enforce `requireRole('OWNER', 'ADMIN', 'MANAGER')`.

## Request Flow

```
Next.js Frontend (localhost:3000)
        │  REST / JSON + Bearer JWT or HttpOnly Cookie
        ▼
Express Modular Monolith (localhost:4000)
   ├── Middleware: helmet, cors, rate-limit, auth, rbac, zod validate, audit
   ├── Modules: auth, tenant, customers, rates, offers, campaigns,
   │            greetings, voice, whatsapp, analytics
   ├── Integrations: Gemini, Exotel, STT/TTS, WhatsApp Cloud, Greeting Renderer
   └── Prisma ORM
        │
        ▼
PostgreSQL (jewelwish_ai)
```

## Safe Simulation Architecture

Stage 1 MVP never triggers paid external services or real phone/WhatsApp outreach:
- `ENABLE_LIVE_VOICE=false` → uses `MockExotelProvider`
- `ENABLE_LIVE_WHATSAPP=false` → uses `MockWhatsAppProvider`
- `ENABLE_LIVE_AI=false` → uses `MockGeminiProvider`
- Sample metal rates carry `is_sample_rate = true` and clear UI labels.
- Greeting cards are rendered locally and deterministically to 1080×1080 PNG via `@resvg/resvg-js`.
