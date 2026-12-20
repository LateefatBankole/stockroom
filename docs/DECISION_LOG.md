# StockRoom Phase 1 — Decision Log

Required by LogicVeda BRD v1.0 (Annexure A.4).

| ID | Date | Module | Decision | Rationale | BRD Ref |
|---|---|---|---|---|---|
| D-01 | 2026-12-11 | Architecture | Use Node.js 22 + Express + TypeScript (`api/`) and React 18 + Vite + TypeScript (`web/`) in an npm workspace monorepo. | Aligns with Annexure A.1 technology stack while keeping a clean modular boundary for all Phase 1 teams. | Annexure A.1 |
| D-02 | 2026-12-11 | Multi-Tenancy | Every domain table (`Site`, `Location`, `User`, `UserSite`, `Product`, `ProductVariant`) carries `companyId`. All queries filter by `req.user.companyId`, and cross-company resource access returns HTTP `404 Not Found`. | Enforces strict tenant isolation without leaking existence of another company's records. | R3, Annexure A.2, Acceptance #1 |
| D-03 | 2026-12-11 | Auth & Access | Passwords hashed with `bcryptjs` (cost 10). JWT carries `userId`, `companyId`, `role`, and `tokenVersion`. Auth middleware verifies live `isActive` and `tokenVersion` against the database on every request. | Ensures ex-staff switched off by an Administrator are locked out immediately (same-day / instant revocation), not just at next login. | R1, R4, Section 10 |
| D-04 | 2026-12-11 | Site Scope | Users can read stock/master data across all sites in their company, while operational actions at a site verify site membership (`UserSite`) unless the user is `ADMINISTRATOR`. | Supports store managers checking stock across all 7 Greenkettle sites without phone calls while restricting actions to assigned sites. | R2 |
| D-05 | 2026-12-11 | Soft Deactivation | No `DELETE` statements on business entities. Sites, Locations, Users, Products, and Pack Variants use `isActive` (plus `isDiscontinued` on Products). | Preserves full historical audit trail and prevents orphaned ledger/document references. | R8, Rule 10 |
| D-06 | 2026-12-11 | Item Master & Packs | Model `Product` (base smallest sold unit, e.g. `tablet`, `bottle`, `sachet`) separately from `ProductVariant` (`sku`, nullable `barcode`, `packLabel`, `unitsPerPack`). Empty barcodes normalize to `NULL` so PostgreSQL unique `(companyId, barcode)` allows multiple unbarcoded items while preventing duplicate non-empty barcodes. | Solves duplicate/inconsistent pack items (e.g. strip of 10 vs box of 100) and dirty legacy exports where ~600 items have blank barcodes. | R5, R6, Rule 1, Section 8 |
| D-07 | 2026-12-11 | Schedule H Governance | Support `ScheduleType` (`NONE`, `SCHEDULE_H`, `SCHEDULE_H1`) on `Product`. Dedicated `PATCH /api/v1/products/:id/schedule` endpoint enforces `PHARMACIST` role on the server (with `ADMINISTRATOR` permitted during initial product creation). | Enforces Chief Pharmacist control over Schedule H classification while keeping schema ready for Schedule H1 open point. | Section 6, R31, R34, Open Point 1 |

## Transfers (Lateefat)
- POST /api/v1/transfers creates the transfer already DISPATCHED, because Annexure A.3 defines that address as "Dispatch". DRAFT stays in the status list for later but is not used yet.
- Dispatch takes batches earliest-expiry first (ties: received first, BRD rule 3), skips expired and blocked batches, and writes one TRANSFER_OUT per batch inside one transaction.
- Receive claims the transfer with a conditional update (DISPATCHED to RECEIVED), so a second or parallel receive is refused.
- A shortfall needs a reason on the line. More than 2% of the quantity sent also needs a manager's note (BRD rule 5).
- Batch gets blockedAt and blockReason. A blocked batch cannot be issued or sent. Receiving, returning and adjusting still work (recall request, Meera's answer 3).
