# 07. Free-Stack Risk, Quota, Backup, and Recovery Assessment — BALSONS JTRWF (Reworked)

**Document:** Step 1 Deliverable 7 of 7  
**Platform:** Google Apps Script + HTML Service + Google Sheets + Google Drive (`balsonsportals@gmail.com`)  
**Status:** Risk & Operations Assessment for Step 1 review

---

## 1. Free-Stack Quotas, Capacity Risks & Built-in Controls

| Risk Area | Platform Limit / Failure Mode | Impact on BALSONS JTRWF | Engineered Control |
|---|---|---|---|
| **Sheets Capacity & Execution Timeout** | Google Sheets limit (10M cells/workbook); GAS script runtime cap (`6 min/execution`); full-tab scans slow down as registers grow | Slow Operations Home, Gate search, or export timeouts | `SheetRepo.gs` enforces date-range filters & server pagination (`pageSize <= 100`), batch `getValues()`/`setValues()`, and yearly archive rollover for closed `ARCHIVED` records |
| **Concurrent Write Collisions** | Multiple Gate, Stores, or Equipment users saving simultaneously | Duplicate IDs or wrong stock/custody balances | `LockService.getScriptLock().waitLock(10000)` wraps **every** ID allocation (`IdGen.gs`), stock update (`Stores.gs`), custody mutation (`Equipment.gs`), approval (`Approvals.gs`), and offline sync (`Sync.gs`) |
| **Consumer `@gmail.com` Quotas** | `balsonsportals@gmail.com` uses standard free Google quotas (lower daily trigger runtime & Drive/URLFetch limits than Workspace Enterprise) | Scheduled triggers or large uploads throttled during peak days | Keep triggers minimal (1 daily expiry/overdue check + 1 daily backup), compress mobile photos client-side (`<= 1 MB`), cap exports at `5000` rows, and log quota exceptions to `system_health` |
| **Drive Storage Exhaustion (15 GB Free Tier)** | Shared 15 GB quota across Gmail + Drive; uncompressed smartphone photos consume space quickly | Upload failures & backup failures | Client canvas resize (`1280px` max, JPEG `0.75` quality, `<= 5 MB` hard cap), plus backup retention pruning (keep 30 daily + 12 monthly backups) & Drive usage check in Admin System Health |
| **Consumer `@gmail.com` Identity (`Session.getActiveUser()`)** | On consumer Gmail web app deployments, `Session.getActiveUser().getEmail()` may return blank if not configured with Google Workspace domain or verified Google Sign-In | Individual role enforcement fails if caller email is blank | **Mandatory Step 3 Test Gate:** Test `Execute as: User accessing the web app` vs verified Google Identity token sign-in in the TEST deployment before Step 4; `Auth.gs` hard-rejects blank emails (`403 ACCOUNT_NOT_PROVISIONED`) — never falls back to a generic account |
| **Offline Gate Device Eviction** | Clearing browser storage or using Incognito mode deletes IndexedDB | Unsynced offline Gate records lost | Call `navigator.storage.persist()`, warn if storage persistence denied, display pending queue count continuously, and require Gate shift-end sync |
| **Google Drive File Stream + `.git`** | Workspace `D:\BALSONS JUPITER PROJECT\FINAL PORTALS` sits in DriveFS, which creates hidden `desktop.ini` files inside folders | Minor `ignoring broken ref refs/heads/desktop.ini` warning in Git | `.gitignore` excludes `desktop.ini`; single-machine editing + `origin/main` remote on GitHub remains the authoritative code store |

---

## 2. Backup & Restore Verification Runbook

### 2.1 Automated Daily & On-Demand Backup (`Triggers.gs` / `Admin.gs: runBackup()`)
1. Runs daily at `02:00 IST` (via time-driven trigger) and on-demand from **Administration → Backups**.
2. Copies the live Production Google Sheet into `99_AUTOMATED_BACKUPS/` named `JTRWF_PROD_BACKUP_YYYY-MM-DD_HHmm`.
3. Writes a companion JSON manifest (`JTRWF_BACKUP_MANIFEST_YYYY-MM-DD_HHmm.json`) recording:
   - `backup_id`, `timestamp`, `source_spreadsheet_id`, `properties_sequences` (`SEQ_*`), and exact row counts for all 29 tabs.
4. Appends a `backup_runs` row (`SUCCESS` or `FAILED`) + `audit_events` (`BACKUP_EXECUTED` / `BACKUP_FAILED`). If >24 hours elapse without a `SUCCESS` backup, Operations Home / Admin shows a visible alert.

### 2.2 Separate Test-Copy Restore Verification (`06-D`, `12-F`)
1. Select a backup Sheet ID from `backup_runs` / `99_AUTOMATED_BACKUPS/`.
2. Make a separate restore test copy (`JTRWF_RESTORE_TEST_YYYY-MM-DD`) and bind **only** the `ENV_MODE = TEST` script properties to that `test_restore_sheet_id` (enforced server guard: `test_restore_sheet_id !== PROD_SPREADSHEET_ID`).
3. Verify: (a) all 29 tab headers match `02_GOOGLE_SHEETS_SCHEMA.md`, (b) row counts match the JSON manifest, (c) `SEQ_* >= max ID`, and (d) Drive attachment links open cleanly.
4. Log result via `Admin.gs: recordRestoreTest()` -> updates `backup_runs` (`VERIFIED`) + `audit_events` (`RESTORE_TEST_LOGGED`).

---

## 3. Risk, Quota, Backup & Recovery Governance Matrix (9 Mandatory Fields)

| Control | Req Ref | Data Owner | User Role | Sheet / Backend Function | Validation Rule | Permission Rule | Error Behavior | Audit Event | Acceptance Test |
|---|---|---|---|---|---|---|---|---|---|
| **Paginated & Date-Filtered Reads** | `04-5`, `M-UI-01` | Administration | All active roles | `SheetRepo.gs: queryTab()` | `page >= 1`, `1 <= pageSize <= 100`, `fromDate <= toDate` | Caller must pass `Auth.gs` `READ` check on target tab | `400 INVALID_FILTER`; timeout logged to `system_health` | None on routine read | Query register with pagination & date filter without full-sheet dump (`04-5`) |
| **Photo Compression & Upload Limits** | `04-5`, `M-ATT-01` | Portal Owners | `HR`, `GATE`, `STORES`, `HSE` | `app/components.js` + `DriveFiles.gs: uploadAttachment()` | Allowed MIME `{image/jpeg, image/png, application/pdf}`; decoded size `<= 5 MB` | Portal write permission required | `400 FILE_TOO_LARGE` / `INVALID_FILE_TYPE`; form inputs preserved | `ATTACHMENT_UPLOADED` | Upload mobile photo -> compressed & stored in restricted Drive folder (`06-C`) |
| **Quota & Error Logging** | `04-5`, `12-F` | Administration | `ADMIN`, `MGMT` | `system_health` / `Admin.gs: getSystemHealth()`, `logHealthError()` | Required `severity`, `module`, `message` | Only `ADMIN` / `MGMT` view & acknowledge | User sees safe retry message without stack trace | `SYSTEM_HEALTH_ALERT`, `SYSTEM_HEALTH_ACK` | Trigger simulated Sheet/Drive error -> logged in `system_health` (`12-F`) |
| **Scheduled & Manual Backup** | `ADM-03`, `06-D` | Administration | `ADMIN`, `MGMT`, `Triggers.gs` | `backup_runs`, `99_AUTOMATED_BACKUPS/` / `Admin.gs: runBackup()` | Copies Prod Sheet + writes JSON manifest with 29-tab counts | Only `ADMIN`, `MGMT`, or trigger; Backup folder restricted | Drive/quota failure sets `FAILED` & raises `QUOTA` alert in `system_health` | `BACKUP_EXECUTED` / `BACKUP_FAILED` | Run manual backup -> verify copy & manifest in Drive (`06-D`, `12-F`) |
| **Test-Copy Restore Verification** | `ADM-03`, `06-D` | Administration | `ADMIN`, `MGMT` | `backup_runs` / `Admin.gs: recordRestoreTest()` | `test_restore_sheet_id !== PROD_SPREADSHEET_ID`; records verifier & status | Only `ADMIN` / `MGMT` | `400 CANNOT_RESTORE_OVER_PROD` if Prod ID passed | `RESTORE_TEST_LOGGED` | Restore backup into TEST copy, verify counts & smoke test (`06-D`, `12-F`) |
