# StockRoom Phase 1 — Week 4 Submission & Walkthrough Checklist

**Sprint:** Week 4 (26 Dec – 5 Jan) — *Live Updates, Testing and Release*  
**Due:** Tue, 5 Jan  
**Repository:** `https://github.com/LateefatBankole/stockroom` (merged to `main` via PR #15, commit `c9aea22`)

---

## Part 1: Five Submission Items

| # | Submission Item | Ready? | Status / Notes | Owner |
|---|---|---|---|---|
| 1 | **Source code link** | [x] | Merged to `main` via PR #15 (`c9aea22`). Typecheck and build pass (`api` + `web`). | **Lateefat** (Repo/PRs) & **All** |
| 2 | **Live deployment link (Staging)** | [x] | Deployed and live on Render: Web (`https://stockroom-staging-web-429s.onrender.com`) and API (`https://stockroom-staging-api-3nex.onrender.com`). `CORS_ORIGIN`, `VITE_API_BASE`, and `ledger-immutable.sql` verified. | **Nikkita** / **Lateefat** |
| 3 | **Demo video** | [x] | End-to-end demo recorded: https://drive.google.com/file/d/1zAsU11PDjwrLbmm8BGmNgVMZoluuWLP_/view?usp=drivesdk | **Nikkita Anna George** / **Team** |
| 4 | **Feedback video** | [x] | Team/client feedback recorded: https://drive.google.com/file/d/1AlqP5T13WHPTfWp-DKJCuefkrxwL4wdY/view?usp=drivesdk | **Team** |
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
