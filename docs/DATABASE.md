# JewelWish AI — Database Design & RLS Guide

Schema location: `database/prisma/schema.prisma`  
RLS policies: `database/sql/rls.sql`  
Seed script: `database/prisma/seed.ts`

## Tables (13 Relational Models)

| Table | Purpose |
|---|---|
| `tenants` | Jewellery store workspaces, branding, simulation flag, channel IDs |
| `users` | Staff accounts scoped to a tenant with RBAC roles (`OWNER`, `ADMIN`, `MANAGER`, `STAFF`) |
| `customers` | Patron directory, birthday/anniversary dates, language, consent flags |
| `consent_records` | Immutable audit trail of WhatsApp & Voice opt-in/opt-out actions |
| `store_rates` | Per-gram 24K/22K/18K gold & silver rates (`DECIMAL(12,2)`, `is_sample_rate`) |
| `offers` | Promotional & making charge discount offers with validity windows |
| `campaigns` | Birthday, anniversary, festival, and promotional campaign definitions |
| `campaign_recipients` | Join table tracking per-customer status, voice/WhatsApp outcomes, card asset |
| `calls` | Outbound Voice AI call records with JSON transcripts & simulation flag |
| `messages` | Outbound WhatsApp delivery logs linked to customers/campaigns/assets |
| `media_assets` | Generated PNG greeting card metadata & tenant-scoped file paths |
| `subscriptions` | SaaS plan & usage limit records per tenant |
| `audit_logs` | Security and operational event log per tenant |

## Key Design Decisions

- **UUID primary keys** (`@db.Uuid`) on every table.
- **`tenant_id`** foreign key with cascade delete on all 12 tenant-owned tables.
- **`DECIMAL(12,2)`** for all monetary prices and discount amounts (`DECIMAL(5,2)` for making charge %).
- **Year-end safe celebration queries**: upcoming 30-day birthday/anniversary checks compute the next occurrence modulo year rollover (so Dec 29 properly sees Jan 1–28 birthdays).
- **Row Level Security (`rls.sql`)**: Enables PostgreSQL RLS on all 13 tables keyed on `app.current_tenant_id`.

## Applying Migrations, RLS & Seed (Windows PowerShell)

Create the database with UTF-8 encoding (recommended on Windows so `₹` currency symbols and regional Indian languages store cleanly):

```sql
CREATE DATABASE jewelwish_ai
  WITH ENCODING 'UTF8'
  LC_COLLATE 'C'
  LC_CTYPE 'C'
  TEMPLATE template0;
```

```powershell
cd D:\JewelWish-AI\backend
npx prisma migrate dev --name init
npm run db:seed
```

To apply RLS policies using `psql`:

```powershell
psql "postgresql://postgres:postgres@localhost:5432/jewelwish_ai" -f D:\JewelWish-AI\database\sql\rls.sql
```

> **Note:** PostgreSQL superusers bypass RLS automatically. In production, create a dedicated non-superuser role (`jewelwish_app`) and update `DATABASE_URL` to use it. See comments inside `database/sql/rls.sql`.
