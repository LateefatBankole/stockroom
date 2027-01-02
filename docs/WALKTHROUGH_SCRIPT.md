# StockRoom Phase 1 — Staging Walkthrough & Demo Script

Use this script for both recording the **Demo Video** and running the **Client Walkthrough** on the staging URL.

## Seeded Test Accounts (`README.md`)
**Password for all accounts:** `StockRoom@2026`

| Role | Email | Assigned Sites |
|---|---|---|
| Administrator | `admin@greenkettle.in` | All 7 Greenkettle sites |
| Warehouse Manager | `warehouse@greenkettle.in` | `WH-SATPUR` |
| Pharmacist | `pharmacist@greenkettle.in` | `WH-SATPUR`, `ST-COLLEGE` |
| Store Manager | `manager.college@greenkettle.in` | `ST-COLLEGE` |
| Store Staff | `staff.college@greenkettle.in` | `ST-COLLEGE` |
| Viewer (Accounts) | `accounts@greenkettle.in` | All 7 Greenkettle sites |
| Second Tenant Admin | `admin@medilife.in` | `ML-MAIN` (MediLife Chemists) |

---

## Walkthrough Flow

### 1. Health & Multi-Tenant Isolation
1. Verify staging API health: `GET /api/v1/health` returns `200 OK`.
2. Log in as `admin@greenkettle.in` on the staging Web UI.
3. Confirm Greenkettle sites (`WH-SATPUR` + 6 stores) and products are visible.
4. *(Tenant isolation check)* Log in as `admin@medilife.in` and confirm Greenkettle records are completely invisible (`404 Not Found` on any cross-company ID).

### 2. Organisation & Immediate Staff Revocation
1. As `admin@greenkettle.in`, open **Organisation**.
2. Show Sites (`WAREHOUSE` / `STORE`), Racks/Bins (`Location`), and Staff accounts with site assignments.
3. Deactivate a test staff account (`isActive = false`) and demonstrate immediate lockout (existing token is rejected on the next request).

### 3. Item Master, Pack Variants & Schedule H
1. Open **Item Master** and demonstrate instant search-as-you-type by item name, generic name, SKU, or barcode.
2. Show base unit (`Product.baseUnit`) vs. pack variants (`ProductVariant`: e.g., Strip of 10 vs. Box of 100).
3. Log in as `pharmacist@greenkettle.in` and update a product's Schedule H classification (demonstrate that non-pharmacist roles are rejected).

### 4. Receiving, Transfers & Stock Counts (API / Staging Verification)
1. **Receiving:** Create/receive against a Purchase Order at `WH-SATPUR` (demonstrate partial receipt, expired-batch rejection, and ledger `RECEIPT` entry in base units).
2. **Transfers:** Dispatch stock from `WH-SATPUR` to `ST-COLLEGE` (FEFO batch selection, stock moves to in-transit) and receive at `ST-COLLEGE` as `manager.college@greenkettle.in` (demonstrate shortfall reason / >2% manager note and rejection of duplicate receive).
3. **Counts:** Submit a blind count as `staff.college@greenkettle.in` (system quantity hidden), then approve as `manager.college@greenkettle.in` (or `admin@greenkettle.in` if above threshold) to post an `ADJUSTMENT` to the immutable ledger.

### 5. Recalls & Quarantine
> **Note (Staging):** Step 5 cannot be run on staging—Meera asked us not to run the recall script against staging, and the **Recalls** page has no entry form. Run Steps 1–4 on staging; reference steps below are for local/API verification only.

1. Log in as `pharmacist@greenkettle.in` (assigned to `WH-SATPUR`) and open **Recalls**.
2. Issue a recall for a batch number; confirm all pack variants of that batch are marked blocked (`blockedAt`) and appear on the printable Pull List (including any in-transit van stock).
3. Confirm blocked batches cannot be dispatched in a transfer.
4. Lift the recall with a reason and confirm the lift audit trail is preserved.
