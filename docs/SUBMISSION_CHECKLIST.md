# StockRoom Phase 1 — Week 4 Submission & Walkthrough Checklist

**Sprint:** Week 4 (26 Dec – 5 Jan) — *Live Updates, Testing and Release*  
**Due:** Tue, 5 Jan  
**Repository:** `https://github.com/LateefatBankole/stockroom` (current local branch: `task/tenant-test`)

---

## Part 1: Five Submission Items

| # | Submission Item | Ready? | Status / Notes | Owner |
|---|---|---|---|---|
| 1 | **Source code link** | [ ] | Repo is active at `LateefatBankole/stockroom`. Typecheck and build pass locally (`api` + `web`). Pending: merge `task/tenant-test` (and any open PRs) to `main` and confirm GitHub Actions CI passes. | **Lateefat** (Repo/PRs) & **All** |
| 2 | **Live deployment link (Staging)** | [ ] | `render.yaml` is configured for `stockroom-staging-db`, `stockroom-staging-api`, and `stockroom-staging-web`. Pending: deploy on Render, set `CORS_ORIGIN` and `VITE_API_BASE`, run `npm run db:setup` + `npm run db:seed`, and verify `/api/v1/health`. | **Veda Sai** / **Lateefat** |
| 3 | **Demo video** | [ ] | Pending: record end-to-end demo on the live staging site following `docs/WALKTHROUGH_SCRIPT.md`. | **Nikkita Anna George** / **Team** |
| 4 | **Feedback video** | [ ] | Pending: record team/client feedback video after walkthrough. | **Team** |
| 5 | **Report** | [x] | Drafted at `docs/PHASE1_REPORT.md`. Review and export/share link as needed for submission. | **Nikkita Anna George** |

---

## Part 2: Client Walkthrough Steps (BRD Alignment)

> Note: Cross-check step numbers against your copy of LogicVeda BRD v1.0. Items below reflect what is verified in the codebase vs. what still needs staging verification or UI wiring.

### Ready in Codebase (Verify on Staging)
- [x] **Step 1 — Authentication & Instant Revocation (BRD R1, R4, Section 10):** `POST /api/v1/auth/login` and `LoginPage.tsx` implemented; `isActive` and `tokenVersion` checked on every request. *(Owner: Nikkita Anna George)*
- [x] **Step 2 — Multi-Tenant Isolation (BRD R3, Annexure A.2, Acceptance #1):** Company-scoped queries across all modules; cross-company access returns `404 Not Found`; second tenant `admin@medilife.in` seeded. *(Owner: Nikkita Anna George / All)*
- [x] **Step 3 — Organisation: Sites, Locations & Staff Roles (BRD R2, Rule 10):** `api/src/modules/organisation` + `OrganisationPage.tsx` implemented with soft deactivation (`isActive`). *(Owner: Nikkita Anna George)*
- [x] **Step 4 — Item Master, Pack Variants, Search & Schedule H (BRD R5–R8, Rule 1, Section 6):** `api/src/modules/products` + `ItemMasterPage.tsx` implemented with `Product`/`ProductVariant`, barcode normalization, instant search, and pharmacist-only Schedule H updates. *(Owner: Nikkita Anna George)*
- [x] **Step 5 — Recall & Quarantine + Print Pull List (BRD R19, R37):** `api/src/modules/recall` + `RecallsPage.tsx` implemented with cross-variant batch blocking, lift audit trail, and van in-transit visibility. *(Owner: Team / Lateefat)*

### Missing / Needs Verification Before Client Walkthrough
- [x] **Step 6 — Receiving & Purchase Orders (BRD R14–R17, R29, Acceptance #5):** Backend `/api/v1/suppliers`, `/api/v1/purchase-orders`, `/api/v1/receipts` and `ReceivingPage.tsx` UI tab are implemented. Verify on staging. *(Owner: Lateefat)*
- [x] **Step 7 — Transfers Dispatch & Receive (BRD R19, R28–R29, Acceptance #6):** Backend `/api/v1/transfers` and `TransfersPage.tsx` UI tab are implemented. Verify on staging. *(Owner: Lateefat)*
- [x] **Step 8 — Stock Counts & Ledger (BRD R24, R26, Rules 6–9):** Backend `/api/v1/counts`, `/api/v1/stock`, `CountsPage.tsx`, and `StockPage.tsx` UI tabs are implemented. Verify on staging. *(Owner: Saifali)*
- [ ] **Step 9 — Data Loader & Live Updates (Socket.io):** Confirm initial data load / CSV import and real-time Socket.io updates work on the staging deployment. *(Owner: Veda Sai)*
- [ ] **Step 10 — Live Staging Walkthrough & Client Sign-Off:** Run full walkthrough start-to-finish on staging with zero blocked steps and obtain client contact confirmation. *(Owner: Whole Team)*

---

## Done When
- [ ] Source code link, live deployment link, demo video, feedback video, and report are all submitted on LogicVeda.
- [ ] Client walkthrough runs on staging from start to finish with no blocked steps.
- [ ] Client contact confirms the walkthrough passed.
