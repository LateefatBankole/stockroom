# StockRoom — Phase 1 (Greenkettle Pharmacy Group)

Inventory Core for **Greenkettle Pharmacy Group, Nashik** (Satpur Warehouse + 6 retail pharmacies).

## Phase 1 Submission & Live Links

- **Live Web App (Staging):** https://stockroom-staging-web-429s.onrender.com
- **Live API Health:** https://stockroom-staging-api-3nex.onrender.com/api/v1/health
- **Demo Video:** https://drive.google.com/file/d/1zAsU11PDjwrLbmm8BGmNgVMZoluuWLP_/view?usp=drivesdk
- **Feedback Video:** https://drive.google.com/file/d/1AlqP5T13WHPTfWp-DKJCuefkrxwL4wdY/view?usp=drivesdk
- **Phase 1 Report:** [`docs/PHASE1_REPORT.md`](docs/PHASE1_REPORT.md)

## Modules Implemented in This Branch (`feat/organisation-item-master`)

- **Organisation Module (`Nikkita Anna George`)**
  - Multi-company tenant isolation (`Company`), returning `404 Not Found` on cross-company access (BRD R3, Annexure A.2, Acceptance #1).
  - Sites (`WAREHOUSE` / `STORE`, 24-hour night store flag, letterhead fields) and Racks/Bins (`Location`) per site.
  - Staff accounts with single role (`ADMINISTRATOR`, `WAREHOUSE_MANAGER`, `PHARMACIST`, `STORE_MANAGER`, `STORE_STAFF`, `VIEWER`), 1+ site assignments (`UserSite`), site-scoped write checks (BRD R2), and immediate same-day switch-off via `isActive` + `tokenVersion` revocation (BRD R4).
  - Soft-deactivation everywhere (`isActive`, never hard-delete — Business Rule 10).
- **Item Master Module (`Nikkita Anna George`)**
  - Items (`Product`) with generic name, manufacturer, form, strength, HSN code, item group, and smallest sold unit (`baseUnit` — Business Rule 1).
  - Pack variants (`ProductVariant`: `Strip of 10`, `Box of 100`, etc.) with `unitsPerPack` conversion, company-unique `sku`, and nullable company-unique `barcode` (BRD R6).
  - Instant search-as-you-type (`GET /api/v1/products?search=`) across item name, generic name, SKU, and barcode (BRD R7, Annexure A.3).
  - Pharmacist-only Schedule H classification (`PATCH /api/v1/products/:id/schedule`, BRD Section 6) and soft discontinuation (`isDiscontinued`, BRD R8).
- **Shared Core Endpoints (Annexure A.3)**
  - `GET /api/v1/health`
  - `POST /api/v1/auth/login`
  - `GET /api/v1/products?search=`

## Tech Stack

- **API (`api/`):** Node.js 22 + TypeScript + Express + Prisma + PostgreSQL + Socket.io
- **Web (`web/`):** React 18 + TypeScript + Vite
- **Infrastructure & CI:** Docker Compose (PostgreSQL 16 + Redis 7), GitHub Actions (`.github/workflows/ci.yml`)
- **Decision Log:** [`docs/DECISION_LOG.md`](docs/DECISION_LOG.md)

## Quick Start (Local)

1. Start PostgreSQL & Redis:
   ```bash
   docker compose up -d
   ```
2. Install dependencies & generate Prisma Client:
   ```bash
   npm install
   npm run db:generate
   ```
3. Configure `api/.env` (copy from `api/.env.example`), push schema & seed demo data:
   ```bash
   npm run db:push --workspace=api
   npm run db:seed
   ```
4. Run API and Web UI:
   ```bash
   npm run dev:api
   npm run dev:web
   ```
5. Run typecheck, tests & build:
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```

## Seeded Test Logins (Password: `StockRoom@2026`)

| Role | Email | Assigned Sites |
|---|---|---|
| Administrator | `admin@greenkettle.in` | All 7 Greenkettle sites |
| Warehouse Manager | `warehouse@greenkettle.in` | `WH-SATPUR` |
| Pharmacist | `pharmacist@greenkettle.in` | `WH-SATPUR`, `ST-COLLEGE` |
| Store Manager | `manager.college@greenkettle.in` | `ST-COLLEGE` |
| Store Staff | `staff.college@greenkettle.in` | `ST-COLLEGE` |
| Viewer (Accounts) | `accounts@greenkettle.in` | All 7 Greenkettle sites |
| Second Tenant Admin | `admin@medilife.in` | `ML-MAIN` (MediLife Chemists) |

## Database setup (required)

The ledger's append-only rule lives in api/prisma/sql/ledger-immutable.sql, which Prisma does not manage. After any fresh setup, run from the api folder:

    npm run db:setup

This pushes the schema and applies the rule. Without it, UPDATE and DELETE on StockMovement are allowed. To apply only the rule, run npm run db:ledger-rules. The SQL is safe to run repeatedly.

Render start command:

    npx prisma db push --skip-generate && npx prisma db execute --file prisma/sql/ledger-immutable.sql --schema prisma/schema.prisma && npm run start
