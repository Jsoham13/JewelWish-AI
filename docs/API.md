# JewelWish AI — REST API Reference

Base URL: `http://localhost:4000/api/v1`

Authentication: Pass `Authorization: Bearer <jwt>` or the `jewelwish_token` HttpOnly cookie.

Response envelope:
- Success: `{ "success": true, "data": ..., "meta": { ... } }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "details": ... } }`

## Health & Discovery
- `GET /api/health` — Service health and live/simulation feature flags
- `GET /api/v1/docs` — Endpoint catalog JSON

## Authentication
- `POST /api/v1/auth/login` — Email/password login; returns JWT token, user, tenant
- `POST /api/v1/auth/register` — Creates isolated tenant + owner user + trial subscription
- `GET /api/v1/auth/me` — Current session profile (authenticated)
- `POST /api/v1/auth/logout` — Clears auth cookie

## Tenant & Settings
- `GET /api/v1/tenant` — Store profile, subscription, and integration adapter statuses
- `PATCH /api/v1/tenant` — Update store branding/details (`OWNER`/`ADMIN`)
- `GET /api/v1/tenant/users` — List team members in current tenant
- `GET /api/v1/tenant/audit-logs?limit=30` — Recent tenant audit log entries

## Customers
- `GET /api/v1/customers?search=&status=&language=&occasion=&days=30&page=1&limit=20`
  - `occasion` supports `upcoming_birthday`, `upcoming_anniversary`, `has_anniversary` (handles Dec→Jan wrap-around)
- `POST /api/v1/customers` — Create customer + initial consent records
- `GET /api/v1/customers/:id` — Detailed profile with consent trail, calls, messages, greeting cards
- `PATCH /api/v1/customers/:id` — Update customer & log consent changes
- `DELETE /api/v1/customers/:id` — Permanently delete customer
- `POST /api/v1/customers/:id/opt-out` — Opt in/out for `WHATSAPP`, `VOICE`, or `ALL`
- `POST /api/v1/customers/import-csv` — Bulk upsert customers via CSV text

## Gold & Silver Rates
- `GET /api/v1/rates?limit=30` — Returns `{ latest, history }`
- `POST /api/v1/rates` — Record updated 24K/22K/18K gold & silver per-gram rates (`OWNER`/`ADMIN`/`MANAGER`)

## Offers
- `GET /api/v1/offers?status=&search=`
- `POST /api/v1/offers` — Create offer (`OWNER`/`ADMIN`/`MANAGER`)
- `PATCH /api/v1/offers/:id` — Update offer
- `DELETE /api/v1/offers/:id` — Delete offer

## Campaigns (Safe Simulation Mode)
- `GET /api/v1/campaigns` — List campaigns with recipient/call/message counts
- `GET /api/v1/campaigns/eligible-customers?type=BIRTHDAY&days=30`
- `POST /api/v1/campaigns` — Create campaign with selected recipient IDs
- `GET /api/v1/campaigns/:id` — Campaign detail with recipients, calls, messages
- `POST /api/v1/campaigns/:id/preview` — Generate sample personalized messages & voice scripts
- `POST /api/v1/campaigns/:id/execute` — Run safe simulation (respects consent; generates PNG cards, simulated calls & mock WhatsApp logs)
- `DELETE /api/v1/campaigns/:id` — Delete campaign

## Greeting Studio
- `GET /api/v1/greetings/templates` — Templates, languages, renderer metadata
- `GET /api/v1/greetings` — Saved greeting card records
- `POST /api/v1/greetings/generate` — Deterministically render and save 1080×1080 PNG
- `GET /api/v1/greetings/:id/download` — Download PNG file (tenant-scoped)
- `DELETE /api/v1/greetings/:id` — Delete record and local file

## Voice AI (Simulated)
- `GET /api/v1/voice/config` — Voice pipeline adapter readiness
- `GET /api/v1/voice/calls?search=&status=&language=` — Simulated call history
- `POST /api/v1/voice/simulate-call` — Place simulated outbound AI call (requires voice consent)

## WhatsApp (Live Meta Cloud API + Mock Provider)
- `GET /api/v1/whatsapp/status` — Per-tenant live/simulation status, masked token hint, webhook URL, verify token, quota usage
- `PATCH /api/v1/whatsapp/config` — Save WABA ID, Phone Number ID, encrypted Access Token, App Secret, Live Mode toggle, auto daily birthday settings (`OWNER`/`ADMIN`/`MANAGER`)
- `POST /api/v1/whatsapp/verify-connection` — Test saved credentials against Meta Graph API
- `GET /api/v1/whatsapp/templates` — Template catalog
- `GET /api/v1/whatsapp/messages?search=&status=` — Outbound & inbound delivery history
- `POST /api/v1/whatsapp/send` (alias: `/simulate-send`) — Send via live Meta Cloud API when enabled or safe Mock provider; enforces monthly quota & consent
- `POST /api/v1/whatsapp/test-webhook` — Local helper to test `DELIVERY_READ` receipt & inbound `STOP` opt-out

## Public Meta WhatsApp Webhook
- `GET /api/v1/webhooks/whatsapp` — Meta verification handshake (`hub.mode`, `hub.verify_token`, `hub.challenge`)
- `POST /api/v1/webhooks/whatsapp` — HMAC-verified delivery receipts + automatic `STOP` / `START` consent handling

## Commercial SaaS Billing & Plans
- `GET /api/v1/billing/plans` — Returns `STARTER`, `GROWTH`, `ROYAL_ENTERPRISE` plans, current usage, and Razorpay adapter status
- `POST /api/v1/billing/change-plan` — Switch subscription tier & update WhatsApp quota (`OWNER`/`ADMIN`)

## Tenant Logo & Staff Management (under `/api/v1/tenant`)
- `POST /api/v1/tenant/logo` / `GET /api/v1/tenant/logo` — Upload/retrieve store logo (auto-embedded in Greeting Studio PNGs)
- `POST /api/v1/tenant/users` / `PATCH /api/v1/tenant/users/:id` — Create staff accounts & toggle active status (`OWNER`/`ADMIN`)

## Analytics
- `GET /api/v1/analytics/overview` — 7 KPI cards, upcoming celebrations, trends, latest sample rate
- `GET /api/v1/analytics/detailed` — Language distribution, consent rates, channel comparison, call outcomes
