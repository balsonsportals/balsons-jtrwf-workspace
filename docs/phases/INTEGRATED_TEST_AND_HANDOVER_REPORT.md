# BALSONS JTRWF — Integrated Test, User/Admin Guide & Handover Evidence

**Date:** 2026-12-07  
**Project Code:** `JTRWF`  
**Stack:** Google Apps Script + HTML Service + Google Sheets (29 tabs) + Restricted Google Drive + Private Git (`balsonsportals/balsons-jtrwf-workspace`)

---

## 1. Automated Verification Results

Executed via `node .\tests\acceptance.test.js` and GAS syntax validator after final edits:

| Suite / Check | Result | Coverage |
|---|---|---|
| `.gs` V8 Syntax Validation (all 18 `.gs` files) | **PASS** | `Admin.gs`, `Approvals.gs`, `Audit.gs`, `Auth.gs`, `Code.gs`, `DriveFiles.gs`, `Equipment.gs`, `Export.gs`, `Gate.gs`, `Home.gs`, `HR.gs`, `HSE.gs`, `IdGen.gs`, `SchemaSetup.gs`, `SheetRepo.gs`, `Stores.gs`, `Sync.gs`, `Triggers.gs` |
| Schema Tab Count & Exact Headers (`SchemaSetup.gs`) | **PASS** | All 29 approved tabs verified |
| Individual Accounts, Generic Alias Block & RBAC | **PASS** | Generic `gate@` blocked; Gate blocked from HR writes & Stores approvals; Gate receives clearance-only HR fields |
| Workflow 1 (HR → Expired Induction → Gate Warning → Roll Call Reconciliation) | **PASS** | Warning shown without blocking Gate entry; discrepancy flagged & resolved with mandatory reason |
| Workflow 2 (Gate Delivery → Stores Partial Receipt & Discrepancy → Stock Controls) | **PASS** | Atomic `current_qty` update; discrepancy logged; over-issue blocked; controlled negative adjustment requires Stores Lead |
| Workflow 3 (Unique Equipment → Conflict Block → 1-Tier & 2-Tier Approvals → Exit → Return) | **PASS** | Duplicate serial & concurrent custody blocked; L1 (`STORES_LEAD`) and L2 (`SITE_INCHARGE`) enforced; unapproved exit blocked |
| Workflow 4 (Client-Issued Permit Reference + Attachment Upload) | **PASS** | Reference-only validity & PDF/photo attachment verified; zero BALSONS permit issuance workflow |
| Workflow 5 (Offline Gate Idempotent Sync, Conflict Resolution, Backup, Restore Guard, Export) | **PASS** | Replaying identical `local_tx_id` batch executes **once**; conflict resolved by Admin with reason; restore over Prod blocked; CSV export audited |

---

## 2. Consumer `@gmail.com` Authentication Gate (`Auth.gs`)

- Under `"executeAs": "USER_DEPLOYING"` (which keeps the Production Google Sheet and Drive folders private to `balsonsportals@gmail.com` only), consumer `@gmail.com` deployments return blank for `Session.getActiveUser().getEmail()` for external users.
- `Auth.gs` handles **both**:
  1. Native `Session.getActiveUser().getEmail()` (when non-empty and provisioned `ACTIVE` in `users`).
  2. Individual per-user salted SHA-256 passcode login (`signInWithPasscode_`) + HMAC-SHA256 signed session tokens (`SESSION_TIMEOUT_MIN = 30`) and optional Google Sign-In ID token (`signInWithGoogleToken_`) — with shared generic email aliases rejected server-side.
- **Remaining Live Google Action:** Open the TEST Apps Script Editor (`balsonsportals@gmail.com`), authorize OAuth scopes once, run `initializeTestDatabase()` + `setOwnerPasscodeFromEditor('<passcode>')`, and open the deployed TEST Web App URL to confirm live `probeSessionIdentity()` output and live Sheets/Drive execution.

---

## 2B. Live TEST Sign-Off & Production Deployment Steps

- **Live TEST Verification (`2026-12-07`):** Verified live TEST login (`@7`), `TEST` environment isolation, `BALSONS_JTRWF_TEST_DB` 29-tab Google Sheet creation, and Operations Home (`Active Manpower: 1`).
- **Separate Production Apps Script Project (`BALSONS JTRWF PROD`):**
  1. Open the Production Apps Script Editor (`balsonsportals@gmail.com`) and run **`initializeProdDatabase()`** (creates empty `BALSONS_JTRWF_PROD_DB` and restricted `BALSONS_JTRWF_INTERNAL_STORAGE` Drive folders, strictly separate from TEST).
  2. Run **`generateInitialOwnerPasscode()`** and check Execution Log for the one-time temporary passcode.
  3. Run **`installDailyTriggers()`** to enable the `01:00 IST` operational expiry/overdue sweep and `02:00 IST` automated daily backup.
  4. Sign in at the Production Web App URL and set your permanent personal passcode.
  5. Complete individual portal owner sign-offs (`07`–`12`) and final management authorization (`06_MASTER_FINAL_HANDOVER_CHECKLIST.md`).

---

## 3. Quick User & Administrator Guide

- **Portal Users (HR, Gate, Stores, Tools/Equipment, HSE):** Sign in with your individual provisioned email & personal passcode. All operational registers start empty. Use **Operations Home** to jump into open queues or **My Workspace** for assigned approvals and overdue returns.
- **Gate Offline Mode:** Keep the Gate page loaded while online so `ref_cache` syncs. During connectivity loss, the orange banner displays `OFFLINE MODE`, last sync time, and pending queue count. Records capture locally in IndexedDB with a UUID `local_tx_id` and sync automatically once connectivity returns (or via **Sync Now**).
- **Backup & Restore:** `Triggers.gs` runs daily at `02:00 IST` (`scheduledDailyBackup`), or click **Run Backup Now** in **Administration → Backups & Health**. To test restore, duplicate a dated backup Sheet from `99_AUTOMATED_BACKUPS/`, point your **TEST** Apps Script `PROD_SPREADSHEET_ID` property to that copy, verify row counts, and log the result in **Administration → Log Separate Test-Copy Restore Verification**.

---

## 4. Known Limitations

1. **Consumer `@gmail.com` quotas:** Subject to standard Google Drive (15 GB shared) and Apps Script daily runtime/trigger limits; client-side image compression (`<= 1 MB`) and 5,000-row export caps mitigate this.
2. **Browser offline storage:** Clearing browser site data or using Incognito mode removes unsynced IndexedDB Gate records; Gate operators should run **Sync Now** before shift handover.
3. **Production deployment:** Production Apps Script project and `BALSONS_JTRWF_PROD_DB` remain to be initialized and deployed after you complete the TEST Web App OAuth authorization and portal owner sign-offs (`07`–`12`).
