# StockRoom — Phase 1 Project Report

**Client:** Greenkettle Pharmacy Group, Nashik (Satpur Warehouse `WH-SATPUR` + 6 retail pharmacies)  
**Project:** StockRoom Phase 1 — Inventory Core  
**Reference:** LogicVeda BRD v1.0  

---

## 1. Team & Module Allocation

| Team Member | Owned Modules |
|---|---|
| **Nikkita Anna George** | Organisation, Item Master |
| **Lateefat** | Receiving, Transfers |
| **Saifali** | Ledger, Counts |
| **Veda Sai** | Data Loader, Live Updates |

---

## 2. System Architecture & Tech Stack

- **Monorepo (`package.json` workspaces):** `api/` and `web/`
- **Backend (`api/`):** Node.js 22, TypeScript, Express, Prisma ORM, PostgreSQL 16, Socket.io, `bcryptjs`, JWT (`jsonwebtoken`), `helmet`, `cors`, Vitest
- **Frontend (`web/`):** React 18, TypeScript, Vite
- **Infrastructure & CI:**
  - Local: `docker-compose.yml` (PostgreSQL 16 + Redis 7)
  - CI: `.github/workflows/ci.yml` (runs `npm ci`, `db:generate`, `typecheck`, `test`, `build` on PRs/pushes to `main` and `feat/**`)
  - Staging Deployment: `render.yaml` (`stockroom-staging-db`, `stockroom-staging-api`, `stockroom-staging-web`)
    - Web: `https://stockroom-staging-web-429s.onrender.com`
    - API: `https://stockroom-staging-api-3nex.onrender.com` (`GET /api/v1/health`)

---

## 3. Implemented Backend Modules & Endpoints (`api/src/app.ts`)

| Base Route | Module | Key Capabilities & BRD Rules Enforced |
|---|---|---|
| `/api/v1/health` | Health | Service health check for Render and monitoring (`healthCheckPath`) |
| `/api/v1/auth` | Auth | Login with `bcryptjs` (cost 10) + JWT carrying `userId`, `companyId`, `role`, `tokenVersion`; live `isActive` & `tokenVersion` check on every request for immediate revocation (R1, R4) |
| `/api/v1/organisation` | Organisation | Multi-tenant `Company` isolation (`404` on cross-tenant access, R3), `Site` (`WAREHOUSE`/`STORE`, 24-hr flag), `Location` (racks/bins), `User` & `UserSite` assignments, soft deactivation (`isActive`, Rule 10) |
| `/api/v1/products` | Item Master | `Product` (base smallest sold unit) + `ProductVariant` (`sku`, nullable `barcode`, `packLabel`, `unitsPerPack`), instant search (`?search=`, R7), pharmacist-only Schedule H (`PATCH /api/v1/products/:id/schedule`), soft discontinuation (`isDiscontinued`, R8) |
| `/api/v1/stock` | Ledger | Immutable append-only `StockMovement` ledger enforced at DB level via `api/prisma/sql/ledger-immutable.sql` |
| `/api/v1/suppliers`, `/api/v1/purchase-orders`, `/api/v1/receipts` | Receiving | Suppliers, POs (`OPEN` → `PARTIALLY_RECEIVED` → `RECEIVED`), advisory lock on POs, rejects over-receipt/expired batches/mismatches, normalizes month-only expiries, posts `RECEIPT` movements in base units (R14–R17, R29, Acceptance #5) |
| `/api/v1/transfers` | Transfers | `DISPATCHED` → `RECEIVED` workflow, FEFO batch selection (earliest expiry, then received first, Rule 3), skips expired/blocked batches, atomic conditional receive, shortfall reason & >2% manager note (Rule 5, Acceptance #6) |
| `/api/v1/counts` | Counts | Blind stock counts (counter does not see system qty, R24), approval variance thresholds (Store Manager ≤ max(1 unit, 0.5%), Warehouse Manager, Admin > 50 units or Rs 5,000, Rules 6–7), fixed reason codes (Rule 9), posts `ADJUSTMENT` movements |
| `/api/v1/recalls` | Recall | `ACTIVE`/`LIFTED` recalls across all variants of matching `batchNo`, sets/clears `blockedAt` & `blockReason`, head-office authority (`ADMINISTRATOR` or `PHARMACIST` at `WH-SATPUR`), pull list with in-transit van stock (R19, R37) |

---

## 4. Implemented Frontend Pages (`web/src/App.tsx`)

- `LoginPage.tsx` — Authenticated session entry
- `DashboardPage.tsx` — Overview & navigation
- `ItemMasterPage.tsx` — Products, pack variants, search, and Schedule H management
- `StockPage.tsx` — Live stock balances & immutable ledger view (with Socket.io real-time updates)
- `ReceivingPage.tsx` — Suppliers, purchase orders, and receipt posting
- `TransfersPage.tsx` — Inter-site FEFO dispatch & receiving workflow
- `CountsPage.tsx` — Blind stock counts & variance approval
- `RecallsPage.tsx` — Recall creation, lifting, and printable pull list
- `OrganisationPage.tsx` — Sites, locations, and staff management

---

## 5. Verification Status

- **Typecheck (`npm run typecheck`):** Passed for both `api` and `web`.
- **Build (`npm run build`):** Passed for both `api` (`tsc`) and `web` (`tsc -b && vite build`).
- **Automated Tests (`npm test`):** Passed — `api` (11 test files, 94 tests passed) and `web` (1 test file, 3 tests passed in `src/tests/App.test.tsx`).
- **Database Ledger Immutability:** Enforced via `api/prisma/sql/ledger-immutable.sql` (applied via `npm run db:setup` and in the Render `startCommand`).

---

## 6. Key Design Decisions

Full architectural and business-rule decisions (`D-01` through `D-09`, plus Transfers and Counts rules) are documented in `docs/DECISION_LOG.md`.
