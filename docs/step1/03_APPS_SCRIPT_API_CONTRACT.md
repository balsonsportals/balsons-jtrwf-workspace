# 03. Apps Script Backend API Contract — BALSONS JTRWF (Reworked)

**Document:** Step 1 Deliverable 3 of 7  
**Runtime:** Google Apps Script V8 (`gas/*.gs`) + HTML Service (`doGet`)  
**Client Adapter:** `app/gas-api.js` -> `google.script.run.apiDispatch(action, payload)` (Prod/Test) or `mock/gas-mock.js` (Local Dev)  
**Status:** Design contract for review (No `Code.gs` or production code written yet)

---

## 1. Backend Module Architecture (`gas/`)

| File | Responsibility | Locking / Config Used |
|---|---|---|
| `appsscript.json` | V8 runtime, `Asia/Kolkata`, `USER_ACCESSING` / `USER_DEPLOYING` Web App config, Sheets & Drive scopes | Manifest |
| `SchemaSetup.gs` | Step 2 one-time initializer creating the 29 tabs with exact headers & initial `roles`, `permissions`, `system_settings`, `controlled_lists` | `PropertiesService` |
| `Code.gs` | `doGet(e)`, `include(name)`, central `apiDispatch(action, payload)` router with global try/catch + error sanitization | Entrypoint |
| `Auth.gs` | Resolves signed-in individual user (`Session.getActiveUser()` + `users` table), enforces `permissions`, strips sensitive HR/HSE fields for `GATE`, audits `MGMT` cross-portal reads | `PropertiesService` (`SESSION_TIMEOUT_MIN`) |
| `SheetRepo.gs` | Cached sheet lookup, header verification, server-side pagination (`page`, `pageSize <= 100`), date filtering, soft-archive updates | `SpreadsheetApp` |
| `IdGen.gs` | Monotonic ID generator (`EMP-JTRWF-0001`, etc.) with sequence floor safety | `LockService` + `PropertiesService` |
| `Audit.gs` | Append-only `audit_events` writer & filtered audit log reader | `SheetRepo.gs` |
| `Home.gs` | Role-scoped `Operations Home` KPIs, `My Workspace` queues, global search | `Auth.gs` |
| `HR.gs` | Portal 1: Employee master, deployments/shifts, roll call, Gate vs Roll Call reconciliation, HR reports | `LockService` + `IdGen.gs` |
| `Gate.gs` | Portal 2: Employee/visitor/vehicle entry & exit, non-blocking credential warnings, outward pass exit verification, offline reference cache | `LockService` + `IdGen.gs` |
| `Stores.gs` | Portal 3: Item master, Gate delivery receipts, atomic stock transactions, discrepancy tracking, outward pass creation | `LockService` + `IdGen.gs` |
| `Equipment.gs` | Portal 4: Unique Tool/Equipment masters, custody conflict checks, movements, returns, maintenance, overdue checks | `LockService` + `IdGen.gs` |
| `Approvals.gs` | L1 (`STORES_LEAD`/`STORES_BACKUP`) & L2 (`SITE_INCHARGE`) approval workflow | `LockService` |
| `HSE.gs` | Portal 5: Employee induction/training, asset inspections/certifications, client-issued permit reference CRUD (no issuance route) | `LockService` + `IdGen.gs` |
| `Admin.gs` | Portal 6: Users/roles/permissions, settings/sequences, controlled lists, sync conflict resolution, manual backup, restore test log, system health | `LockService` + `PropertiesService` |
| `DriveFiles.gs` | Restricted Drive folder upload (`<= 5 MB`), MIME validation, `attachments` metadata, authorized preview/download URL | `DriveApp` |
| `Sync.gs` | Idempotent offline Gate batch processor (`local_tx_id` check against `sync_queue`) | `LockService` |
| `Export.gs` | CSV/XLSX/PDF generator (capped at `<= 5000` rows) + mandatory `REGISTER_EXPORTED` audit log | `DriveApp` / `Utilities` |
| `Triggers.gs` | Daily time-driven jobs: expiry alerts, overdue returns, scheduled Drive backup | `LockService` |

---

## 2. Standard Request/Response Envelope & Execution Pipeline

### 2.1 Client Call Signature
```javascript
google.script.run
  .withSuccessHandler(handleResponse)
  .withFailureHandler(handleTransportError)
  .apiDispatch(action, payload);
```

### 2.2 Standard Success & Error Payloads
```json
// Success
{
  "ok": true,
  "code": "OK",
  "message": "Record saved",
  "data": { ... },
  "meta": { "serverTime": "2026-12-07T11:25:00+05:30", "actor": "user@balsons.com", "role": "STORES" }
}

// Failure (safe user message; zero stack traces or internal IDs leaked)
{
  "ok": false,
  "code": "FORBIDDEN | VALIDATION_ERROR | DUPLICATE_CODE | CONFLICTING_CUSTODY | INSUFFICIENT_STOCK | PASS_NOT_APPROVED | NO_OPEN_MOVEMENT | REASON_REQUIRED | LOCK_TIMEOUT | QUOTA_ERROR | SESSION_EXPIRED",
  "message": "Insufficient stock for item STK-JTRWF-0001 (available: 4, requested: 10).",
  "fieldErrors": { "qty": "Exceeds available stock (4)" }
}
```

### 2.3 Server Pipeline inside `apiDispatch(action, payload)`
1. **Identify:** Resolve caller email via `Session.getActiveUser().getEmail()` -> look up `users` row -> reject if missing or `status !== 'ACTIVE'`.
2. **Authorize:** `Auth.assertAuthorized(user, resource, action)` against `permissions` tab (default-deny).
3. **Validate:** Type-check, trim strings, verify required fields, dates, numeric bounds, and FK existence.
4. **Lock (for mutations/IDs/stock/custody/sync):** `const lock = LockService.getScriptLock(); lock.waitLock(10000);`
5. **Persist + Audit:** Write target tab(s) + append `audit_events` row; release lock in `finally`.

---

## 3. Detailed Endpoint Contracts (Request, Response & 9 Mandatory Fields)

### 3.1 Session, Home, My Workspace & Exports

| Action | Request Payload | Response `data` | Req Ref | Data Owner | Allowed Roles | Sheet / Function | Validation & Permission | Error Behavior & Audit | Acceptance Test |
|---|---|---|---|---|---|---|---|---|---|
| `auth.getSessionContext` | `{}` | `{ user, permissions, settings, controlledLists }` | `M-SEC-01`, `06-B` | Admin | Provisioned `ACTIVE` users | `users`, `roles`, `permissions`, `system_settings` / `Auth.gs: getSessionContext()` | Caller email must exist & be `ACTIVE`; stamps `last_login_at` | `403 ACCOUNT_NOT_PROVISIONED` or `ACCOUNT_INACTIVE`; `USER_SESSION_OPENED` / `AUTH_DENIED` | Active user loads shell; deactivated user blocked (`06-B`) |
| `home.getOperationsHome` | `{ dateFrom?, dateTo? }` | `{ kpis: {...}, attentionQueue: [...] }` | `M-UI-01`, `00-5` | Portal Owners | All active roles | Summary readers / `Home.gs: getOperationsHome()` | Valid `dateFrom <= dateTo`; KPIs filtered to caller's permitted portals | Partial read logs `system_health` & returns retryable warning; `MGMT_CROSS_PORTAL_VIEW` | Clicking each KPI navigates to filtered register (`00-5`) |
| `home.getMyWorkspace` | `{ page, pageSize }` | `{ pendingApprovals, overdueItems, syncAlerts, savedFilters }` | `M-UI-01`, `00-5` | Portal Owners | All active roles | `approvals`, `custody_movements`, `sync_queue` / `Home.gs: getMyWorkspace()` | `pageSize <= 50`; scoped strictly to caller's role/approver flags | Empty arrays on empty registers; no audit on read | Stores Lead sees L1 queue; Site In-charge sees L2 (`00-5`) |
| `home.globalSearch` | `{ query }` | `{ results: [{ entityType, id, label, portal }] }` | `M-UI-01` | Portal Owners | All active roles | `Home.gs: globalSearch()` | `query.length >= 2`; results filtered by caller permissions & projection | `400 QUERY_TOO_SHORT`; no audit | Search `EMP-JTRWF-0001` or `PERMIT-JTRWF-0001` (`02-2`) |
| `export.generate` | `{ portal, register, filters, format }` | `{ fileName, mimeType, base64OrUrl, rowCount }` | `M-EXP-01`, `06-C` | Portal Owners | Roles with `EXPORT` | Target tab / `Export.gs: exportRegister()` | `format` in `{CSV, XLSX, PDF}`; max `5000` rows; requires `READ` + `EXPORT` | `403 FORBIDDEN` or `400 EXPORT_TOO_LARGE`; logs `REGISTER_EXPORTED` | Export register & verify `audit_events` row (`06-C`) |

### 3.2 Portal 1 — HR & Manpower (`HR.gs`)

| Action | Request Payload | Response `data` | Req Ref | Data Owner | Allowed Roles | Sheet / Function | Validation & Permission | Error Behavior & Audit | Acceptance Test |
|---|---|---|---|---|---|---|---|---|---|
| `hr.listEmployees` | `{ search?, department?, status?, page, pageSize }` | `{ rows: [...], total }` | `HR-01`, `07-F` | HR | `HR`, `ADMIN`, `MGMT`, `HSE` (summary), `GATE` (clearance only) | `employees` / `HR.gs: listEmployees()` | `pageSize <= 100`; `GATE` receives clearance-only projection | `400 INVALID_PAGINATION`; none / `HR_SENSITIVE_VIEW` | Verify `GATE` omits `mobile` & `emergency_contact` (`07-A`) |
| `hr.saveEmployee` | `{ employee_id?, employee_code, full_name, mobile, department_code, designation, trade, supervisor_name?, deployment_area?, shift_id?, joining_date, emergency_contact?, photo_attachment_id? }` | `{ employee }` | `HR-01`, `07-F` | HR | `HR`, `ADMIN` | `employees`, `IdGen.gs` / `HR.gs: saveEmployee()` | `LockService`; unique `employee_code`; required fields non-empty; active check if `shift_id` set | `409 DUPLICATE_CODE`, `400 VALIDATION_ERROR`; `EMPLOYEE_CREATED`/`UPDATED` | Create employee -> `EMP-JTRWF-0001`; reject duplicate code (`07-F`) |
| `hr.setEmployeeStatus` | `{ employee_id, status, reason }` | `{ employee }` | `HR-01` | HR | `HR`, `ADMIN` | `employees` / `HR.gs: setEmployeeStatus()` | `status` in `{ACTIVE, INACTIVE, ARCHIVED}`; `reason` required for deactivation/archive | `400 REASON_REQUIRED`; `EMPLOYEE_STATUS_CHANGED` | Deactivate employee & block new shift assignment (`07-F`) |
| `hr.saveRollCall` | `{ work_date, shift_id, entries: [{ employee_id, deployment_area, roll_status, remarks? }] }` | `{ savedCount, skippedDuplicates }` | `HR-02` | HR | `HR`, `SUPERVISOR` | `roll_call_records`, `employees` / `HR.gs: saveRollCall()` | `LockService`; each employee must be `ACTIVE`; unique `(employee_id, work_date, shift_id)` | `400 EMPLOYEE_INACTIVE`, `409 DUPLICATE_ROLL_CALL`; `ROLL_CALL_RECORDED` | Submit roll call; reject inactive employee (`07-F`) |
| `hr.reconcileAttendance` | `{ work_date, shift_id? }` | `{ summary, rows: [...] }` | `HR-03`, `00-9` | HR | `HR`, `MGMT` (read) | `attendance_reconciliation`, `gate_movements`, `roll_call_records` / `HR.gs: reconcileAttendance()` | Valid `work_date`; compares Gate `IN`/`OUT` vs Roll Call; flags `DISCREPANCY` | `400 INVALID_DATE`; `ATTENDANCE_RECONCILED` | Detect Gate-only & RollCall-only mismatches (`07-F`) |
| `hr.resolveAttendanceException` | `{ recon_id, new_status, correction_reason }` | `{ record }` | `HR-03` | HR | `HR` | `attendance_reconciliation` / `HR.gs: resolveAttendanceException()` | Mandatory non-empty `correction_reason` | `400 REASON_REQUIRED`; `ATTENDANCE_CORRECTED` | Resolve exception with reason & verify audit (`07-F`) |

### 3.3 Portal 2 — Gate Entry Register & Offline Sync (`Gate.gs`, `Sync.gs`)

| Action | Request Payload | Response `data` | Req Ref | Data Owner | Allowed Roles | Sheet / Function | Validation & Permission | Error Behavior & Audit | Acceptance Test |
|---|---|---|---|---|---|---|---|---|---|
| `gate.getOfflineRefSnapshot` | `{ device_id }` | `{ syncedAt, employees: [...], approvedPasses: [...], openMovements: [...] }` | `GATE-04`, `03-2` | Gate / HR / Stores | `GATE` | `employees`, `gate_passes`, `gate_movements` / `Gate.gs: getOfflineRefSnapshot()` | Returns clearance-only employees + `APPROVED` passes + `OPEN` movements | `403 FORBIDDEN`; none | Cache works offline & warns on expired induction (`08-F`) |
| `gate.recordEntry` | `{ movement_type, gate_location, employee_id?, person_name, company_or_dept?, vehicle_number?, driver_name?, purpose, delivery_ref?, entry_time, confirmDuplicate?, remarks? }` | `{ movement, warningShown }` | `GATE-01`, `GATE-02` | Gate | `GATE`, `ADMIN` | `gate_movements`, `vehicles` / `Gate.gs: recordEntry()` | `LockService`; checks open duplicate; sets `warning_flag` if expired induction/cert (**allows entry**); `GATE` only | `409 DUPLICATE_OPEN_WARNING`, `400 VALIDATION_ERROR`; `GATE_ENTRY_RECORDED` / `GATE_ENTRY_WITH_WARNING` | Expired induction warns & saves entry (`08-F`, `00-9`) |
| `gate.recordExit` | `{ gate_id, exit_time, remarks? }` | `{ movement }` | `GATE-01`, `GATE-02` | Gate | `GATE`, `ADMIN` | `gate_movements` / `Gate.gs: recordExit()` | `LockService`; `gate_id` must be `OPEN`; `exit_time >= entry_time`; never creates 2nd row | `404 NO_OPEN_MOVEMENT`, `409 ALREADY_CLOSED`; `GATE_EXIT_RECORDED` | Exit closes same `GATE-JTRWF-*` (`08-F`) |
| `gate.verifyAndExitOutwardPass` | `{ pass_id, gate_location, vehicle_number?, driver_name?, exit_time, remarks? }` | `{ pass, movement }` | `GATE-03` | Gate (exit) / Stores (pass) | `GATE` | `gate_passes`, `gate_movements`, `custody_movements` / `Gate.gs: verifyAndExitOutwardPass()` | `LockService`; `pass.status === 'APPROVED'` mandatory; transitions pass -> `EXITED`, custody -> `ISSUED_OUT` | `403 PASS_NOT_APPROVED`, `409 PASS_ALREADY_EXITED`; `OUTWARD_EXIT_RECORDED` / `BLOCKED` | Unapproved pass blocked; approved pass exits (`08-F`, `00-9`) |
| `sync.syncOfflineBatch` | `{ device_id, items: [{ local_tx_id, operation, target_gate_id?, pass_id?, original_event_time, payload }] }` | `{ results: [{ local_tx_id, status, server_gate_id?, conflict_reason? }] }` | `GATE-04`, `06-D` | Gate / Admin | `GATE` | `sync_queue`, `gate_movements` / `Sync.gs: syncOfflineBatch()` | `LockService`; UUID `local_tx_id` deduped against `sync_queue`; conflicts recorded in `sync_queue` | Duplicate -> `DUPLICATE_IGNORED`; conflict -> `CONFLICT`; `OFFLINE_SYNC_*` | Replay same batch twice -> synced once (`06-D`) |

### 3.4 Portal 3 — Stores (`Stores.gs`)

| Action | Request Payload | Response `data` | Req Ref | Data Owner | Allowed Roles | Sheet / Function | Validation & Permission | Error Behavior & Audit | Acceptance Test |
|---|---|---|---|---|---|---|---|---|---|
| `stores.saveItemMaster` | `{ item_id?, item_code, item_name, category, description?, unit, minimum_level, location }` | `{ item }` | `STR-01` | Stores | `STORES`, `STORES_LEAD`, `ADMIN` | `store_items` / `Stores.gs: saveItemMaster()` | `LockService`; unique `item_code`; `minimum_level >= 0` | `409 DUPLICATE_ITEM_CODE`; `STORE_ITEM_CREATED`/`UPDATED` | Create item; reject duplicate code (`09-F`) |
| `stores.postReceipt` | `{ gate_id, item_id, challan_qty, accepted_qty, rejected_qty, supplier, delivery_ref, discrepancy_type?, remarks? }` | `{ tx, item, discrepancy? }` | `STR-02` | Stores | `STORES`, `STORES_LEAD` | `stock_transactions`, `store_items`, `delivery_discrepancies` / `Stores.gs: postReceipt()` | `LockService`; valid `gate_id`; `accepted_qty >= 0`, `rejected_qty >= 0`, sum `> 0`; atomic `current_qty` update; auto-logs discrepancy | `404 GATE_REF_NOT_FOUND`, `400 INVALID_QTY`; `STOCK_RECEIPT_POSTED` + `DELIVERY_DISCREPANCY_LOGGED` | Gate arrival -> receipt -> balance & discrepancy update (`09-F`, `00-9`) |
| `stores.postStockTransaction` | `{ tx_type, item_id, qty, issued_to_employee_id?, reason_or_remarks }` | `{ tx, item }` | `STR-03` | Stores | `STORES` (issue/return), `STORES_LEAD`/`ADMIN` (adj) | `stock_transactions`, `store_items` / `Stores.gs: postStockTransaction()` | `LockService`; blocks negative stock on `ISSUE`; `ADJUSTMENT_*` requires `STORES_LEAD`/`ADMIN` + non-empty `reason` | `409 INSUFFICIENT_STOCK`, `403 FORBIDDEN`, `400 REASON_REQUIRED`; `STOCK_ISSUED`/`RETURNED`/`ADJUSTED` | Over-issue blocked; adjustment requires reason (`09-F`) |
| `stores.createOutwardPass` | `{ pass_category, item_summary, destination, carrier_or_custodian, vehicle_number?, source_ref_id, expected_return_date? }` | `{ pass, approvals }` | `STR-04` | Stores | `STORES`, `STORES_LEAD` | `gate_passes`, `approvals` / `Stores.gs: createOutwardPass()` | `LockService`; 1 approval for `ROUTINE_OUTWARD`, 2 for `PERMANENT_TRANSFER`/`DISPOSAL`/`SCRAP` | `400 VALIDATION_ERROR`; `OUTWARD_PASS_CREATED` | Verify 1-tier & 2-tier pass generation (`09-F`) |

### 3.5 Portal 4 — Tools, Equipment & Approvals (`Equipment.gs`, `Approvals.gs`)

| Action | Request Payload | Response `data` | Req Ref | Data Owner | Allowed Roles | Sheet / Function | Validation & Permission | Error Behavior & Audit | Acceptance Test |
|---|---|---|---|---|---|---|---|---|---|
| `equipment.saveAsset` | `{ asset_class, asset_id?, category, description, manufacturer?, model?, serial_number?, capacity?, location, condition, maintenance_due_date? }` | `{ asset }` | `EQP-01` | Stores / Admin | `STORES`, `ADMIN` | `tools`, `equipment` / `Equipment.gs: saveAsset()` | `LockService`; immutable `TOOL-JTRWF-*`/`EQP-JTRWF-*`; unique `serial_number`; retired immutable | `409 DUPLICATE_SERIAL`, `409 ASSET_RETIRED`; `TOOL_CREATED`/`EQUIPMENT_CREATED`/`ASSET_UPDATED` | Unique ID enforced; duplicate serial blocked (`10-F`) |
| `equipment.createMovement` | `{ asset_class, asset_id, movement_type, to_location, custodian_emp_id?, custodian_name, expected_return_date?, warning_acknowledged, remarks? }` | `{ custody, pass?, approvals }` | `EQP-02` | Stores | `STORES`, `STORES_LEAD` | `custody_movements`, `gate_passes`, `approvals` / `Equipment.gs: createMovement()` | `LockService`; rejects if asset has active custody; temporary outward requires `expected_return_date`; creates pass & L1/L2 approvals | `409 CONFLICTING_CUSTODY`, `400 VALIDATION_ERROR`; `CUSTODY_MOVEMENT_CREATED` | Block 2nd concurrent custody (`10-F`) |
| `equipment.returnAsset` | `{ custody_id, return_condition, actual_return_date, remarks? }` | `{ custody, asset }` | `EQP-02` | Stores | `STORES`, `STORES_LEAD` | `custody_movements`, `tools`/`equipment`, `gate_passes` / `Equipment.gs: returnAsset()` | `LockService`; custody must be `ISSUED_OUT`/`OVERDUE`; updates asset `status` | `409 NOT_ISSUED`; `CUSTODY_RETURNED` | Close return & preserve full history (`10-F`) |
| `approvals.decide` | `{ approval_id, decision, comments? }` | `{ approval, targetStatus }` | `STR-04`, `EQP-02` | Stores / Site In-charge | `STORES_LEAD`, `STORES_BACKUP`, `SITE_INCHARGE`, `MGMT` | `approvals`, `gate_passes`, `custody_movements` / `Approvals.gs: decideApproval()` | `LockService`; L1 requires `is_stores_lead\|\|is_stores_backup`; L2 requires `is_site_incharge` after L1 `APPROVED`; `REJECTED` requires `comments` | `403 UNAUTHORIZED_APPROVER`, `400 REASON_REQUIRED`; `APPROVAL_GRANTED`/`REJECTED` | L1 approves routine; L1+L2 required for disposal/scrap (`09-F`, `10-F`) |

### 3.6 Portal 5 — HSE (`HSE.gs`)

| Action | Request Payload | Response `data` | Req Ref | Data Owner | Allowed Roles | Sheet / Function | Validation & Permission | Error Behavior & Audit | Acceptance Test |
|---|---|---|---|---|---|---|---|---|---|
| `hse.saveEmployeeRecord` | `{ record_type, employee_id, record_date, valid_until?, cert_name?, is_sensitive, observations? }` | `{ hseRecord, cert? }` | `HSE-01` | HSE | `HSE` | `hse_records`, `certifications`, `employees` / `HSE.gs: saveEmployeeHseRecord()` | `LockService`; valid `EMP-JTRWF-*`; `valid_until >= record_date`; syncs `induction_status` on `employees` | `404 EMPLOYEE_NOT_FOUND`, `400 INVALID_DATE_RANGE`; `HSE_EMPLOYEE_RECORD_SAVED` | Induction updates employee warning flag (`11-F`) |
| `hse.saveAssetInspection` | `{ asset_class, asset_id, inspection_type, inspection_date, next_due_date, result, cert_expiry?, observations? }` | `{ inspection, asset }` | `HSE-02` | HSE | `HSE` | `inspections`, `certifications`, `tools`/`equipment` / `HSE.gs: saveAssetInspection()` | `LockService`; valid `TOOL-JTRWF-*`/`EQP-JTRWF-*`; `next_due_date >= inspection_date` | `404 ASSET_NOT_FOUND`; `ASSET_INSPECTION_RECORDED` | Link inspection + photo to asset (`11-F`) |
| `hse.saveClientPermit` | `{ permit_id?, client_permit_no, issuing_client_name, permit_type, work_location, description?, valid_from, valid_to, validity_status?, remarks? }` | `{ permit }` | `HSE-03` | HSE | `HSE`, `ADMIN` (fix) | `client_permits` / `HSE.gs: saveClientPermit()` | `LockService`; `valid_to >= valid_from`; reference-only (no BALSONS issuance state) | `400 INVALID_DATE_RANGE`; `CLIENT_PERMIT_REF_CREATED`/`UPDATED` | Record client permit + photo + PDF; no issuance route (`11-F`) |

### 3.7 Portal 6 — Drive Attachments & Administration (`DriveFiles.gs`, `Admin.gs`)

| Action | Request Payload | Response `data` | Req Ref | Data Owner | Allowed Roles | Sheet / Function | Validation & Permission | Error Behavior & Audit | Acceptance Test |
|---|---|---|---|---|---|---|---|---|---|
| `files.uploadAttachment` | `{ linked_type, linked_id, file_name, mime_type, base64Data, visibility }` | `{ attachment }` | `M-ATT-01` | Portal Owners | Role with write on parent portal | `attachments`, Drive folder / `DriveFiles.gs: uploadAttachment()` | MIME in `{image/jpeg, image/png, application/pdf}`; size `<= 5 MB` | `400 INVALID_FILE_TYPE`, `FILE_TOO_LARGE`; `ATTACHMENT_UPLOADED` | Upload & preview photo/PDF (`06-C`) |
| `admin.saveUser` | `{ user_id?, email, full_name, role_code, department_code, is_stores_lead, is_stores_backup, is_site_incharge, status }` | `{ user }` | `ADM-01` | Admin | `ADMIN`, `MGMT` | `users` / `Admin.gs: saveUser()` | Unique email; no shared generic names; `ADMIN`/`MGMT` only | `409 DUPLICATE_USER`, `403 FORBIDDEN`; `USER_CREATED`/`UPDATED` | Provision individual role accounts (`12-F`) |
| `admin.saveSettings` / `admin.saveControlledList` | `{ setting_key, setting_value } \| { list_type, item_code, item_label, sort_order, is_active }` | `{ saved }` | `ADM-01` | Admin | `ADMIN`, `MGMT` | `system_settings`, `controlled_lists`, `PropertiesService` / `Admin.gs` | Sequence floor guard prevents lowering below max ID | `409 SEQUENCE_CONFLICT`; `SETTINGS_UPDATED`, `CONTROLLED_LIST_UPDATED` | Edit settings & lists cleanly (`12-F`) |
| `admin.resolveSyncConflict` | `{ sync_id, resolution_action, resolution_notes }` | `{ syncRecord, gateMovement? }` | `ADM-02` | Admin | `ADMIN`, `MGMT` | `sync_queue`, `gate_movements` / `Admin.gs: resolveSyncConflict()` | `LockService`; mandatory `resolution_notes`; `ADMIN`/`MGMT` only | `400 REASON_REQUIRED`, `409 ALREADY_RESOLVED`; `SYNC_CONFLICT_RESOLVED` | Resolve offline conflict with audit (`12-F`) |
| `admin.runBackup` / `admin.recordRestoreTest` | `{ notes? } \| { backup_id, test_restore_sheet_id, status, notes }` | `{ backupRun }` | `ADM-03` | Admin | `ADMIN`, `MGMT` | `backup_runs`, Drive `99_AUTOMATED_BACKUPS/` / `Admin.gs` | Copies Prod Sheet + manifest; restore test requires `test_restore_sheet_id !== PROD_SPREADSHEET_ID` | `400 CANNOT_RESTORE_OVER_PROD`; `BACKUP_EXECUTED`, `RESTORE_TEST_LOGGED` | Run backup & test-copy restore verification (`12-F`, `06-D`) |
