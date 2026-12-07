# 02. Exact Google Sheets Tab & Header Schema — BALSONS JTRWF (Reworked)

**Document:** Step 1 Deliverable 2 of 7  
**Database Engine:** Google Sheets (29 tabs; all operational registers start with **0 data rows**)  
**Configuration Store:** `PropertiesService.getScriptProperties()`  
**Document Store:** Restricted Google Drive folder tree  
**Mandatory Gate:** This schema must be reviewed and approved before creating `SchemaSetup.gs` or `Code.gs`.

---

## 1. `PropertiesService` Configuration Keys & Drive Folder Tree

### 1.1 `PropertiesService.getScriptProperties()`
| Key | Initial / Example Value | Data Owner | Editable By | Purpose |
|---|---|---|---|---|
| `ENV_MODE` | `PROD` / `TEST` / `DEV` | Administration | Admin (deployment) | Isolates environments (`06-A`) |
| `PROJECT_CODE` | `JTRWF` | Administration | Admin | Fixed project code on all records |
| `PROD_SPREADSHEET_ID` | `<Google Sheet ID>` | Administration | Admin | Bound Google Sheet ID |
| `DRIVE_ROOT_FOLDER_ID` | `<Drive Folder ID>` | Administration | Admin | Restricted BALSONS JTRWF root folder |
| `DRIVE_BACKUP_FOLDER_ID` | `<Backup Folder ID>` | Administration | Admin | Restricted `99_AUTOMATED_BACKUPS` folder |
| `TIMEZONE` | `Asia/Kolkata` | Administration | Admin | Standard operational timezone |
| `DATE_FORMAT` | `dd-MMM-yyyy HH:mm` | Administration | Admin | Standard operational display format |
| `SESSION_TIMEOUT_MIN` | `30` | Administration | Admin | Session inactivity timeout |
| `SEQ_USR`, `SEQ_EMP`, `SEQ_RC`, `SEQ_ATT`, `SEQ_GATE`, `SEQ_VEH`, `SEQ_PASS`, `SEQ_STK`, `SEQ_TX`, `SEQ_DISC`, `SEQ_TOOL`, `SEQ_EQP`, `SEQ_MOV`, `SEQ_INSP`, `SEQ_CERT`, `SEQ_HSE`, `SEQ_PERMIT`, `SEQ_APR`, `SEQ_ATTCH`, `SEQ_AUD`, `SEQ_SYNC`, `SEQ_BKP`, `SEQ_HLTH` | `0` | Administration | System (`LockService`) / Admin | Atomic monotonic sequence counters |

### 1.2 Restricted Google Drive Folders
```text
BALSONS_JTRWF_INTERNAL_STORAGE/           (Restricted: balsonsportals@gmail.com + Admin only)
  01_HR_EMPLOYEE_DOCS/                    (Employee photos, qualifications, HR attachments)
  02_GATE_MOVEMENT_PHOTOS/                (Vehicle, material, visitor captures)
  03_STORES_DELIVERY_DOCS/                (Delivery notes, discrepancy photos)
  04_EQUIPMENT_AND_TOOLS/                 (Asset photos, manuals, maintenance docs)
  05_HSE_EVIDENCE_AND_PERMITS/            (Induction certs, inspection photos, client permit PDFs/photos)
  99_AUTOMATED_BACKUPS/                   (Dated Google Sheet backup copies + JSON manifests)
```

---

## 2. Exact 29-Tab Google Sheets Schema (Every Column Explicit)

> **Rule:** Row `1` contains exact snake_case headers in exact column order `A, B, C...`. Operational tabs (`8`–`29`, plus `6`–`7` once configured) start **empty**. Only `roles`, `permissions`, `system_settings`, and `controlled_lists` receive approved configuration seed rows during Step 2 setup.

### Tab 1: `users` (Starts empty except initial Admin provision)
- **Req Ref:** `M-SEC-01`, `ADM-01`, `06-B` | **Data Owner:** Administration | **Roles:** `ADMIN`, `MGMT` (CRUD); All (self-read)
- **Backend:** `Auth.gs: getSessionContext()`, `Admin.gs: saveUser()`, `setUserStatus()`
- **Validation:** Unique lowercase email; valid `role_code` & `department_code`; `status` in `{ACTIVE, SUSPENDED, DEACTIVATED}`; no generic shared accounts.
- **Permission:** Only `ADMIN`/`MGMT` read full table or mutate. | **Error:** `409 DUPLICATE_USER`, `403 ACCOUNT_NOT_PROVISIONED`.
- **Audit:** `USER_CREATED`, `USER_UPDATED`, `USER_STATUS_CHANGED`. | **Acceptance Test:** Create individual users; deactivated user rejected immediately (`06-B`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `user_id` | String | Yes | `USR-JTRWF-0001` (`LockService`) |
| B | `email` | String | Yes | Unique individual Google email (lowercase) |
| C | `full_name` | String | Yes | Individual full name |
| D | `role_code` | String | Yes | FK -> `roles.role_code` |
| E | `department_code` | String | Yes | `ADMIN`, `MGMT`, `HR`, `GATE`, `STORES`, `HSE` |
| F | `designation` | String | No | Job title |
| G | `is_stores_lead` | Boolean | Yes | `TRUE`/`FALSE` (L1 outward approver) |
| H | `is_stores_backup` | Boolean | Yes | `TRUE`/`FALSE` (L1 backup approver) |
| I | `is_site_incharge` | Boolean | Yes | `TRUE`/`FALSE` (L2 permanent/disposal/scrap approver) |
| J | `status` | Enum | Yes | `ACTIVE`, `SUSPENDED`, `DEACTIVATED` |
| K | `last_login_at` | ISO Datetime | No | Updated on verified session open |
| L | `created_by` | String | Yes | Actor email |
| M | `created_at` | ISO Datetime | Yes | Server timestamp |
| N | `updated_by` | String | Yes | Actor email |
| O | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 2: `roles` (Seeded config)
- **Req Ref:** `M-SEC-02`, `ADM-01` | **Data Owner:** Administration | **Roles:** `ADMIN`, `MGMT`
- **Backend:** `Auth.gs: getRoleMatrix()`, `Admin.gs: saveRole()`
- **Validation:** `role_code` unique in `{ADMIN, MGMT, HR, SUPERVISOR, GATE, STORES, STORES_LEAD, SITE_INCHARGE, HSE}`.
- **Permission:** Read by `Auth.gs`; write by `ADMIN`/`MGMT`. | **Error:** `400 INVALID_ROLE`.
- **Audit:** `ROLE_UPDATED`. | **Acceptance Test:** All 6 portals + Management + Approver roles resolve cleanly (`06-B`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `role_code` | String | Yes | Unique role key |
| B | `role_name` | String | Yes | Human-readable label |
| C | `portal_scope` | String | Yes | Comma-separated portal keys |
| D | `description` | String | No | Role scope description |
| E | `is_active` | Boolean | Yes | `TRUE`/`FALSE` |

### Tab 3: `permissions` (Seeded config)
- **Req Ref:** `M-SEC-02`, `03-1` | **Data Owner:** Administration | **Roles:** `ADMIN`, `MGMT`
- **Backend:** `Auth.gs: assertAuthorized()`, `Admin.gs: savePermission()`
- **Validation:** Unique `(role_code, resource, action)`; `action` in `{READ, CREATE, UPDATE, APPROVE_L1, APPROVE_L2, ARCHIVE, EXPORT}`.
- **Permission:** Default-deny if missing or `FALSE`; edited only by `ADMIN`/`MGMT`. | **Error:** `403 FORBIDDEN`.
- **Audit:** `PERMISSION_UPDATED`. | **Acceptance Test:** Missing/false row blocks server endpoint (`06-E`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `permission_id` | String | Yes | `PERM-0001` |
| B | `role_code` | String | Yes | FK -> `roles.role_code` |
| C | `resource` | String | Yes | Tab/domain resource name |
| D | `action` | Enum | Yes | `READ`, `CREATE`, `UPDATE`, `APPROVE_L1`, `APPROVE_L2`, `ARCHIVE`, `EXPORT` |
| E | `allowed` | Boolean | Yes | `TRUE`/`FALSE` |
| F | `updated_by` | String | Yes | Actor email |
| G | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 4: `system_settings` (Seeded config)
- **Req Ref:** `ADM-01`, `06-A` | **Data Owner:** Administration | **Roles:** `ADMIN`, `MGMT` (write); All (non-secret read)
- **Backend:** `Admin.gs: getSettings()`, `saveSettings()`
- **Validation:** Unique `setting_key`; `PROJECT_CODE = JTRWF`; sequence counters cannot drop below max existing ID.
- **Permission:** Write only `ADMIN`/`MGMT`. | **Error:** `409 SEQUENCE_CONFLICT`, `403 FORBIDDEN`.
- **Audit:** `SETTINGS_UPDATED`. | **Acceptance Test:** Verify `JTRWF`, timezone, and sequence floor check (`06-A`, `12-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `setting_key` | String | Yes | Unique key |
| B | `setting_value` | String | Yes | Setting value |
| C | `category` | Enum | Yes | `GENERAL`, `NUMBERING`, `OFFLINE`, `ATTACHMENT`, `BACKUP` |
| D | `description` | String | No | Admin guidance |
| E | `updated_by` | String | Yes | Actor email |
| F | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 5: `controlled_lists` (Seeded config)
- **Req Ref:** `ADM-01`, `07-C`, `09-C`, `10-C`, `11-C` | **Data Owner:** Administration | **Roles:** `ADMIN`, `MGMT` (write); All (read)
- **Backend:** `Admin.gs: getControlledLists()`, `saveControlledListItem()`
- **Validation:** Unique `(list_type, item_code)`.
- **Permission:** Write only `ADMIN`/`MGMT`. | **Error:** `409 DUPLICATE_LIST_ITEM`.
- **Audit:** `CONTROLLED_LIST_UPDATED`. | **Acceptance Test:** Add dropdown value and verify immediate availability in portal form (`12-C`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `list_id` | String | Yes | `LST-0001` |
| B | `list_type` | Enum | Yes | `DESIGNATION`, `TRADE`, `STORE_CATEGORY`, `UNIT`, `STORE_LOCATION`, `ASSET_CATEGORY`, `GATE_LOCATION`, `PERMIT_TYPE`, `INDUCTION_TYPE`, `INSPECTION_TYPE` |
| C | `item_code` | String | Yes | Unique within `list_type` |
| D | `item_label` | String | Yes | Display label |
| E | `sort_order` | Integer | Yes | Display sort order |
| F | `is_active` | Boolean | Yes | `TRUE`/`FALSE` |
| G | `updated_by` | String | Yes | Actor email |
| H | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 6: `departments`
- **Req Ref:** `HR-01`, `ADM-01` | **Data Owner:** Administration | **Roles:** `ADMIN`, `MGMT` (write); All (read)
- **Backend:** `HR.gs: listDepartments()`, `Admin.gs: saveDepartment()`
- **Validation:** Unique `department_code`. | **Permission:** Only `ADMIN`/`MGMT` write. | **Error:** `409 DUPLICATE_CODE`.
- **Audit:** `DEPARTMENT_SAVED`. | **Acceptance Test:** Configure departments and link to users/employees (`07-C`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `department_id` | String | Yes | `DEPT-0001` |
| B | `department_code` | String | Yes | Unique uppercase code |
| C | `department_name` | String | Yes | Display name |
| D | `owner_email` | String | No | Portal/department owner |
| E | `is_active` | Boolean | Yes | `TRUE`/`FALSE` |
| F | `created_by` | String | Yes | Actor email |
| G | `created_at` | ISO Datetime | Yes | Server timestamp |
| H | `updated_by` | String | Yes | Actor email |
| I | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 7: `shifts`
- **Req Ref:** `HR-02`, `07-C` | **Data Owner:** HR | **Roles:** `HR`, `ADMIN`, `MGMT` (write); `SUPERVISOR` (read)
- **Backend:** `HR.gs: listShifts()`, `saveShift()`
- **Validation:** Unique `shift_code`; valid `HH:mm` start/end times. | **Permission:** Only `HR`/`ADMIN` write. | **Error:** `409 DUPLICATE_CODE`.
- **Audit:** `SHIFT_SAVED`. | **Acceptance Test:** Create shift and assign active employee (`07-C`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `shift_id` | String | Yes | `SHF-0001` |
| B | `shift_code` | String | Yes | Unique shift code |
| C | `shift_name` | String | Yes | e.g. `Day Shift` |
| D | `start_time` | String | Yes | `HH:mm` |
| E | `end_time` | String | Yes | `HH:mm` |
| F | `is_active` | Boolean | Yes | `TRUE`/`FALSE` |
| G | `created_by` | String | Yes | Actor email |
| H | `created_at` | ISO Datetime | Yes | Server timestamp |
| I | `updated_by` | String | Yes | Actor email |
| J | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 8: `employees` (Starts empty)
- **Req Ref:** `HR-01`, `07-F` | **Data Owner:** HR | **Roles:** `HR` (CRUD), `ADMIN` (fix), `MGMT` (read), `HSE` (summary sync), `GATE` (clearance fields only)
- **Backend:** `HR.gs: saveEmployee()`, `setEmployeeStatus()`, `listEmployees()`, `Gate.gs: getOfflineRefSnapshot()`
- **Validation:** Immutable `EMP-JTRWF-0001`; unique `employee_code`; `mobile` 10–15 digits; inactive employee cannot get new shift.
- **Permission:** `mobile` & `emergency_contact` never returned to `GATE`. | **Error:** `409 DUPLICATE_CODE`, `400 EMPLOYEE_INACTIVE`.
- **Audit:** `EMPLOYEE_CREATED`, `EMPLOYEE_UPDATED`, `EMPLOYEE_STATUS_CHANGED`. | **Acceptance Test:** Full employee onboarding, deactivation, and Gate clearance projection (`07-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `employee_id` | String | Yes | `EMP-JTRWF-0001` (`LockService`) |
| B | `project_code` | String | Yes | `JTRWF` |
| C | `employee_code` | String | Yes | Unique badge/HR code |
| D | `full_name` | String | Yes | Employee full name |
| E | `mobile` | String | Yes | 10–15 digits (restricted from Gate) |
| F | `department_code` | String | Yes | FK -> `departments.department_code` |
| G | `designation` | String | Yes | From `controlled_lists` |
| H | `trade` | String | Yes | From `controlled_lists` |
| I | `supervisor_name` | String | No | Assigned supervisor |
| J | `deployment_area` | String | No | Assigned site area |
| K | `shift_id` | String | No | FK -> `shifts.shift_id` |
| L | `joining_date` | ISO Date | Yes | `YYYY-MM-DD` |
| M | `status` | Enum | Yes | `ACTIVE`, `INACTIVE`, `ARCHIVED` |
| N | `induction_status` | Enum | Yes | `PENDING`, `VALID`, `EXPIRING_SOON`, `EXPIRED` |
| O | `induction_expiry` | ISO Date | No | Synced from HSE |
| P | `qualification_status` | Enum | Yes | `NONE`, `VALID`, `EXPIRING_SOON`, `EXPIRED` |
| Q | `qualification_expiry` | ISO Date | No | Earliest qualification expiry |
| R | `emergency_contact` | String | No | Restricted from Gate |
| S | `photo_attachment_id` | String | No | FK -> `attachments.attachment_id` |
| T | `next_action` | String | No | Workflow next step |
| U | `next_action_due` | ISO Date | No | Due date |
| V | `created_by` | String | Yes | Actor email |
| W | `created_at` | ISO Datetime | Yes | Server timestamp |
| X | `updated_by` | String | Yes | Actor email |
| Y | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 9: `roll_call_records` (Starts empty)
- **Req Ref:** `HR-02`, `HR-03` | **Data Owner:** HR | **Roles:** `HR`, `SUPERVISOR` (write), `MGMT` (read)
- **Backend:** `HR.gs: saveRollCall()`, `listRollCalls()`
- **Validation:** `employee_id` must be `ACTIVE`; unique `(employee_id, work_date, shift_id)` under `LockService`.
- **Permission:** Only `HR`/`SUPERVISOR` write. | **Error:** `400 EMPLOYEE_INACTIVE`, `409 DUPLICATE_ROLL_CALL`.
- **Audit:** `ROLL_CALL_RECORDED`. | **Acceptance Test:** Submit roll call for active employee; reject inactive employee (`07-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `roll_call_id` | String | Yes | `RC-JTRWF-0001` (`LockService`) |
| B | `work_date` | ISO Date | Yes | `YYYY-MM-DD` |
| C | `shift_id` | String | Yes | FK -> `shifts.shift_id` |
| D | `employee_id` | String | Yes | FK -> `employees.employee_id` |
| E | `deployment_area` | String | Yes | Work location |
| F | `supervisor_email` | String | Yes | Recording user |
| G | `roll_status` | Enum | Yes | `PRESENT`, `ABSENT`, `LEAVE`, `HALF_DAY` |
| H | `remarks` | String | No | Notes |
| I | `created_by` | String | Yes | Actor email |
| J | `created_at` | ISO Datetime | Yes | Server timestamp |
| K | `updated_by` | String | Yes | Actor email |
| L | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 10: `attendance_reconciliation` (Starts empty)
- **Req Ref:** `HR-03`, `00-9` | **Data Owner:** HR | **Roles:** `HR` (write/verify), `MGMT` (read)
- **Backend:** `HR.gs: reconcileAttendance()`, `resolveAttendanceException()`
- **Validation:** Correction requires non-empty `correction_reason`.
- **Permission:** Only `HR` verifies/corrects; `GATE` denied. | **Error:** `400 REASON_REQUIRED`.
- **Audit:** `ATTENDANCE_RECONCILED`, `ATTENDANCE_CORRECTED`. | **Acceptance Test:** Mismatch between Gate & roll call flags `DISCREPANCY`; resolution requires reason (`07-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `recon_id` | String | Yes | `ATT-JTRWF-0001` (`LockService`) |
| B | `work_date` | ISO Date | Yes | `YYYY-MM-DD` |
| C | `employee_id` | String | Yes | FK -> `employees.employee_id` |
| D | `shift_id` | String | No | FK -> `shifts.shift_id` |
| E | `gate_first_in` | ISO Datetime | No | Earliest Gate `IN` |
| F | `gate_last_out` | ISO Datetime | No | Latest Gate `OUT` |
| G | `gate_status` | Enum | Yes | `IN_OUT_COMPLETE`, `OPEN_ENTRY`, `NO_GATE_RECORD` |
| H | `roll_call_status` | Enum | Yes | `PRESENT`, `ABSENT`, `LEAVE`, `HALF_DAY`, `MISSING` |
| I | `reconciliation_status` | Enum | Yes | `MATCHED`, `DISCREPANCY`, `VERIFIED_CORRECTED` |
| J | `discrepancy_type` | String | No | `GATE_ONLY`, `ROLLCALL_ONLY`, `OPEN_GATE`, `CONFLICT` |
| K | `correction_reason` | String | No | Mandatory on override |
| L | `verified_by` | String | No | HR email |
| M | `verified_at` | ISO Datetime | No | Server timestamp |
| N | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 11: `gate_movements` (Starts empty)
- **Req Ref:** `GATE-01`–`GATE-04`, `08-F` | **Data Owner:** Gate | **Roles:** `GATE` (create/close), `HR` (read emp), `STORES` (read material), `ADMIN`/`MGMT` (read)
- **Backend:** `Gate.gs: recordEntry()`, `recordExit()`, `verifyAndExitOutwardPass()`, `Sync.gs: syncOfflineBatch()`
- **Validation:** Outward movements require `APPROVED` `pass_id`; exit closes existing `OPEN` movement; `warning_flag` warns without blocking; `local_tx_id` unique when offline.
- **Permission:** Only `GATE` creates/closes; `STORES` cannot edit Gate rows. | **Error:** `403 PASS_NOT_APPROVED`, `404 NO_OPEN_MOVEMENT`, `409 DUPLICATE_OPEN_WARNING`.
- **Audit:** `GATE_ENTRY_RECORDED`, `GATE_ENTRY_WITH_WARNING`, `GATE_EXIT_RECORDED`, `OUTWARD_EXIT_RECORDED`. | **Acceptance Test:** All online/offline Gate & outward pass tests (`08-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `gate_id` | String | Yes | `GATE-JTRWF-0001` (`LockService`) |
| B | `project_code` | String | Yes | `JTRWF` |
| C | `movement_type` | Enum | Yes | `EMP_ENTRY`, `VISITOR_ENTRY`, `VEHICLE_ENTRY`, `MATERIAL_INWARD`, `MATERIAL_OUTWARD`, `EQUIPMENT_OUTWARD` |
| D | `direction` | Enum | Yes | `IN`, `OUT` |
| E | `gate_location` | String | Yes | From `controlled_lists` |
| F | `employee_id` | String | No | FK -> `employees.employee_id` |
| G | `person_name` | String | Yes | Employee/visitor/driver name |
| H | `company_or_dept` | String | No | Company or department |
| I | `vehicle_id` | String | No | FK -> `vehicles.vehicle_id` |
| J | `vehicle_number` | String | No | Normalized uppercase plate |
| K | `driver_name` | String | No | Driver name |
| L | `purpose` | String | Yes | Movement purpose |
| M | `pass_id` | String | No | FK -> `gate_passes.pass_id` |
| N | `delivery_ref` | String | No | Challan/delivery note number |
| O | `entry_time` | ISO Datetime | Yes | Original event timestamp |
| P | `exit_time` | ISO Datetime | No | Original exit timestamp |
| Q | `exit_status` | Enum | Yes | `OPEN`, `CLOSED`, `CANCELLED` |
| R | `warning_flag` | Boolean | Yes | `TRUE`/`FALSE` |
| S | `warning_details` | String | No | Expired credential / duplicate note |
| T | `gate_user_email` | String | Yes | Recording Gate user |
| U | `is_offline_captured` | Boolean | Yes | `TRUE`/`FALSE` |
| V | `local_tx_id` | String | No | Client UUID v4 (idempotency key) |
| W | `device_id` | String | No | Registered offline device ID |
| X | `synced_at` | ISO Datetime | No | Server sync timestamp |
| Y | `sync_status` | Enum | Yes | `ONLINE`, `SYNCED`, `CONFLICT` |
| Z | `remarks` | String | No | Remarks |
| AA | `created_at` | ISO Datetime | Yes | Server timestamp |
| AB | `updated_by` | String | Yes | Actor email |
| AC | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 12: `vehicles` (Starts empty)
- **Req Ref:** `GATE-02` | **Data Owner:** Gate | **Roles:** `GATE` (CRUD), `STORES`, `MGMT` (read)
- **Backend:** `Gate.gs: upsertVehicle()`
- **Validation:** Unique uppercase `vehicle_number`. | **Permission:** `GATE` writes. | **Error:** `400 INVALID_VEHICLE_NO`.
- **Audit:** `VEHICLE_REGISTERED`. | **Acceptance Test:** Register vehicle and reuse on repeat arrival (`08-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `vehicle_id` | String | Yes | `VEH-JTRWF-0001` (`LockService`) |
| B | `vehicle_number` | String | Yes | Unique uppercase plate |
| C | `vehicle_type` | String | No | Truck, Pickup, Crane, Van |
| D | `transporter_name` | String | No | Transporter/vendor |
| E | `default_driver` | String | No | Usual driver name |
| F | `status` | Enum | Yes | `ACTIVE`, `ARCHIVED` |
| G | `created_by` | String | Yes | Actor email |
| H | `created_at` | ISO Datetime | Yes | Server timestamp |
| I | `updated_by` | String | Yes | Actor email |
| J | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 13: `gate_passes` (Starts empty)
- **Req Ref:** `GATE-03`, `STR-04`, `EQP-02` | **Data Owner:** Stores | **Roles:** `STORES` (create), `STORES_LEAD`/`BACKUP` (L1), `SITE_INCHARGE` (L2), `GATE` (verify exit), `MGMT`
- **Backend:** `Stores.gs: createOutwardPass()`, `Approvals.gs: decideApproval()`, `Gate.gs: verifyAndExitOutwardPass()`
- **Validation:** `required_approvals = 1` (`ROUTINE_OUTWARD`) or `2` (`PERMANENT_TRANSFER`, `DISPOSAL`, `SCRAP`); `status` must be `APPROVED` before Gate exit.
- **Permission:** `GATE` cannot create or approve passes. | **Error:** `403 PASS_NOT_APPROVED`, `409 PASS_ALREADY_EXITED`.
- **Audit:** `OUTWARD_PASS_CREATED`, `OUTWARD_PASS_APPROVED`, `OUTWARD_PASS_REJECTED`, `OUTWARD_PASS_EXITED`. | **Acceptance Test:** Verify 1-tier & 2-tier pass flows (`09-F`, `10-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `pass_id` | String | Yes | `PASS-JTRWF-0001` (`LockService`) |
| B | `project_code` | String | Yes | `JTRWF` |
| C | `pass_type` | Enum | Yes | `MATERIAL`, `TOOL_EQUIPMENT` |
| D | `pass_category` | Enum | Yes | `ROUTINE_OUTWARD`, `PERMANENT_TRANSFER`, `DISPOSAL`, `SCRAP` |
| E | `source_ref_id` | String | Yes | FK -> `custody_movements.custody_id` or `stock_transactions.tx_id` |
| F | `item_summary` | String | Yes | Human-readable summary |
| G | `destination` | String | Yes | Receiving site/vendor/yard |
| H | `carrier_or_custodian` | String | Yes | Person carrying item |
| I | `vehicle_number` | String | No | Outward vehicle plate |
| J | `required_approvals` | Integer | Yes | `1` or `2` |
| K | `approval_count` | Integer | Yes | `0`, `1`, or `2` |
| L | `status` | Enum | Yes | `DRAFT`, `PENDING_L1`, `PENDING_L2`, `APPROVED`, `REJECTED`, `EXITED`, `RETURNED`, `CANCELLED` |
| M | `expected_return_date` | ISO Date | No | Required for `ROUTINE_OUTWARD` returnables |
| N | `gate_exit_id` | String | No | FK -> `gate_movements.gate_id` |
| O | `exited_at` | ISO Datetime | No | Verified Gate exit timestamp |
| P | `exited_by` | String | No | Gate user email |
| Q | `created_by` | String | Yes | Actor email |
| R | `created_at` | ISO Datetime | Yes | Server timestamp |
| S | `updated_by` | String | Yes | Actor email |
| T | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 14: `store_items` (Starts empty)
- **Req Ref:** `STR-01`, `STR-03` | **Data Owner:** Stores | **Roles:** `STORES`, `STORES_LEAD`, `ADMIN` (fix), `MGMT` (read)
- **Backend:** `Stores.gs: saveItemMaster()`, `listStoreItems()`
- **Validation:** Unique `item_code`; `minimum_level >= 0`; `current_qty >= 0` (mutated atomically only by stock transactions).
- **Permission:** Only `STORES`/`ADMIN` write master. | **Error:** `409 DUPLICATE_ITEM_CODE`.
- **Audit:** `STORE_ITEM_CREATED`, `STORE_ITEM_UPDATED`. | **Acceptance Test:** Create item; confirm low-stock alert triggers when `current_qty <= minimum_level` (`09-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `item_id` | String | Yes | `STK-JTRWF-0001` (`LockService`) |
| B | `project_code` | String | Yes | `JTRWF` |
| C | `item_code` | String | Yes | Unique SKU/material code |
| D | `item_name` | String | Yes | Item name |
| E | `category` | String | Yes | From `controlled_lists` |
| F | `description` | String | No | Specification |
| G | `unit` | String | Yes | From `controlled_lists` (`NOS`, `KG`, `M`, `BOX`) |
| H | `current_qty` | Number | Yes | Atomic balance (`>= 0`) |
| I | `minimum_level` | Number | Yes | Reorder threshold (`>= 0`) |
| J | `low_stock_flag` | Boolean | Yes | `current_qty <= minimum_level` |
| K | `location` | String | Yes | Store bin/rack |
| L | `status` | Enum | Yes | `ACTIVE`, `ARCHIVED` |
| M | `created_by` | String | Yes | Actor email |
| N | `created_at` | ISO Datetime | Yes | Server timestamp |
| O | `updated_by` | String | Yes | Actor email |
| P | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 15: `stock_transactions` (Starts empty)
- **Req Ref:** `STR-02`, `STR-03` | **Data Owner:** Stores | **Roles:** `STORES`, `STORES_LEAD` (controlled adj), `MGMT` (read)
- **Backend:** `Stores.gs: postReceipt()`, `postStockTransaction()`
- **Validation:** `LockService` atomic balance update; `RECEIPT` links valid `gate_id`; negative stock blocked unless `STORES_LEAD`/`ADMIN` + `reason`.
- **Permission:** Only `STORES` posts; `GATE` cannot edit. | **Error:** `409 INSUFFICIENT_STOCK`, `400 REASON_REQUIRED`.
- **Audit:** `STOCK_RECEIPT_POSTED`, `STOCK_ISSUED`, `STOCK_RETURNED`, `STOCK_ADJUSTED`. | **Acceptance Test:** Receipt, issue, return, and controlled adjustment reconcile (`09-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `tx_id` | String | Yes | `TX-JTRWF-0001` (`LockService`) |
| B | `project_code` | String | Yes | `JTRWF` |
| C | `tx_type` | Enum | Yes | `OPENING`, `RECEIPT`, `ISSUE`, `RETURN`, `ADJUSTMENT_POS`, `ADJUSTMENT_NEG`, `TRANSFER_OUT` |
| D | `item_id` | String | Yes | FK -> `store_items.item_id` |
| E | `item_code` | String | Yes | Denormalized item code |
| F | `gate_id` | String | No | FK -> `gate_movements.gate_id` (required on `RECEIPT`) |
| G | `delivery_ref` | String | No | Challan/invoice ref |
| H | `supplier` | String | No | Vendor name |
| I | `tx_date` | ISO Datetime | Yes | Transaction timestamp |
| J | `ordered_or_challan_qty` | Number | No | Expected qty |
| K | `accepted_qty` | Number | No | Accepted qty (`>= 0`) |
| L | `rejected_qty` | Number | No | Rejected qty (`>= 0`) |
| M | `qty_delta` | Number | Yes | Signed balance change (`+` or `-`) |
| N | `balance_after` | Number | Yes | Resulting `current_qty` |
| O | `issued_to_employee_id` | String | No | FK -> `employees.employee_id` |
| P | `reason_or_remarks` | String | No | Mandatory for `ADJUSTMENT_*` |
| Q | `pass_id` | String | No | FK -> `gate_passes.pass_id` (for `TRANSFER_OUT`) |
| R | `status` | Enum | Yes | `POSTED`, `VOIDED` |
| S | `created_by` | String | Yes | Actor email |
| T | `created_at` | ISO Datetime | Yes | Server timestamp |

### Tab 16: `delivery_discrepancies` (Starts empty)
- **Req Ref:** `STR-02` | **Data Owner:** Stores | **Roles:** `STORES`, `STORES_LEAD`, `MGMT` (read)
- **Backend:** `Stores.gs: postReceipt()`, `resolveDiscrepancy()`
- **Validation:** Auto-created when `rejected_qty > 0` or `accepted_qty < ordered_or_challan_qty`.
- **Permission:** Only `STORES` resolves. | **Error:** `400 REASON_REQUIRED`.
- **Audit:** `DELIVERY_DISCREPANCY_LOGGED`, `DELIVERY_DISCREPANCY_RESOLVED`. | **Acceptance Test:** Partial receipt rejection creates discrepancy row (`09-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `discrepancy_id` | String | Yes | `DISC-JTRWF-0001` (`LockService`) |
| B | `tx_id` | String | Yes | FK -> `stock_transactions.tx_id` |
| C | `gate_id` | String | Yes | FK -> `gate_movements.gate_id` |
| D | `item_id` | String | Yes | FK -> `store_items.item_id` |
| E | `supplier` | String | No | Vendor |
| F | `challan_qty` | Number | Yes | Expected quantity |
| G | `accepted_qty` | Number | Yes | Accepted quantity |
| H | `rejected_qty` | Number | Yes | Rejected quantity |
| I | `discrepancy_type` | Enum | Yes | `SHORTAGE`, `DAMAGED`, `WRONG_ITEM`, `MIXED` |
| J | `status` | Enum | Yes | `OPEN`, `RESOLVED` |
| K | `resolution_notes` | String | No | Mandatory to resolve |
| L | `created_by` | String | Yes | Actor email |
| M | `created_at` | ISO Datetime | Yes | Server timestamp |
| N | `updated_by` | String | Yes | Actor email |
| O | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 17: `tools` & Tab 18: `equipment` (Both start empty)
- **Req Ref:** `EQP-01`, `EQP-03`, `10-F` | **Data Owner:** Stores (custody/master) / HSE (insp/cert) | **Roles:** `STORES`, `HSE`, `GATE` (read), `ADMIN`, `MGMT`
- **Backend:** `Equipment.gs: saveAsset()`, `HSE.gs: saveAssetInspection()`
- **Validation:** Immutable `TOOL-JTRWF-0001` (`tools`) / `EQP-JTRWF-0001` (`equipment`); unique `serial_number`; retired (`DISPOSED`/`SCRAPPED`) cannot re-enter service.
- **Permission:** `STORES`/`ADMIN` edit asset specs; `HSE` updates inspection/certification columns. | **Error:** `409 DUPLICATE_SERIAL`, `409 ASSET_RETIRED`.
- **Audit:** `TOOL_CREATED`, `EQUIPMENT_CREATED`, `ASSET_UPDATED`, `ASSET_RETIRED`. | **Acceptance Test:** Unique ID enforced; retired history retained (`10-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `asset_id` | String | Yes | `TOOL-JTRWF-0001` / `EQP-JTRWF-0001` (`LockService`) |
| B | `project_code` | String | Yes | `JTRWF` |
| C | `asset_class` | Enum | Yes | `TOOL` (Tab 17) or `EQUIPMENT` (Tab 18) |
| D | `category` | String | Yes | From `controlled_lists` |
| E | `description` | String | Yes | Asset description |
| F | `manufacturer` | String | No | Make/brand |
| G | `model` | String | No | Model name/number |
| H | `serial_number` | String | No | Unique when provided |
| I | `capacity` | String | No | Rating/capacity |
| J | `location` | String | Yes | Current storage/site location |
| K | `current_custodian_emp_id` | String | No | FK -> `employees.employee_id` |
| L | `current_custody_id` | String | No | FK -> `custody_movements.custody_id` |
| M | `condition` | Enum | Yes | `GOOD`, `FAIR`, `DAMAGED`, `OUT_OF_SERVICE` |
| N | `status` | Enum | Yes | `AVAILABLE`, `ISSUED`, `IN_MAINTENANCE`, `PENDING_TRANSFER`, `TRANSFERRED_OUT`, `DISPOSED`, `SCRAPPED` |
| O | `last_inspection_date` | ISO Date | No | Synced from `inspections` |
| P | `next_inspection_due` | ISO Date | No | Synced from `inspections` |
| Q | `inspection_status` | Enum | Yes | `PENDING`, `VALID`, `DUE_SOON`, `OVERDUE`, `FAILED` |
| R | `certification_expiry` | ISO Date | No | Synced from `certifications` |
| S | `certification_status` | Enum | Yes | `NONE`, `VALID`, `EXPIRING_SOON`, `EXPIRED` |
| T | `maintenance_due_date` | ISO Date | No | Next maintenance due |
| U | `photo_attachment_id` | String | No | FK -> `attachments.attachment_id` |
| V | `created_by` | String | Yes | Actor email |
| W | `created_at` | ISO Datetime | Yes | Server timestamp |
| X | `updated_by` | String | Yes | Actor email |
| Y | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 19: `custody_movements` (Starts empty)
- **Req Ref:** `EQP-02`, `00-9` | **Data Owner:** Stores | **Roles:** `STORES`, `STORES_LEAD`, `SITE_INCHARGE`, `GATE` (verify), `MGMT`
- **Backend:** `Equipment.gs: createMovement()`, `returnAsset()`
- **Validation:** `LockService` prevents concurrent active custody on same `asset_id`; `expected_return_date` required for `OUTWARD_TEMP`.
- **Permission:** `STORES` creates/returns; `GATE` verifies approved exit only. | **Error:** `409 CONFLICTING_CUSTODY`.
- **Audit:** `CUSTODY_MOVEMENT_CREATED`, `CUSTODY_RETURNED`, `CUSTODY_OVERDUE`. | **Acceptance Test:** Block 2nd active custody; approve -> exit -> return (`10-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `custody_id` | String | Yes | `MOV-JTRWF-0001` (`LockService`) |
| B | `project_code` | String | Yes | `JTRWF` |
| C | `asset_class` | Enum | Yes | `TOOL`, `EQUIPMENT` |
| D | `asset_id` | String | Yes | FK -> `tools` or `equipment` |
| E | `movement_type` | Enum | Yes | `INTERNAL_ALLOCATION`, `OUTWARD_TEMP`, `PERMANENT_TRANSFER`, `DISPOSAL`, `SCRAP` |
| F | `from_location` | String | Yes | Source location |
| G | `to_location` | String | Yes | Destination location |
| H | `custodian_emp_id` | String | No | FK -> `employees.employee_id` |
| I | `custodian_name` | String | Yes | Custodian or recipient |
| J | `pass_id` | String | No | FK -> `gate_passes.pass_id` |
| K | `issue_date` | ISO Datetime | Yes | Issue/request date |
| L | `expected_return_date` | ISO Date | No | Required for returnables |
| M | `actual_return_date` | ISO Datetime | No | Closure date |
| N | `return_condition` | Enum | No | `GOOD`, `FAIR`, `DAMAGED` |
| O | `status` | Enum | Yes | `PENDING_L1`, `PENDING_L2`, `APPROVED`, `ISSUED_OUT`, `RETURNED`, `OVERDUE`, `COMPLETED_DISPOSED`, `REJECTED`, `CANCELLED` |
| P | `warning_acknowledged` | Boolean | Yes | `TRUE` if cert expired warning acknowledged |
| Q | `remarks` | String | No | Notes |
| R | `created_by` | String | Yes | Actor email |
| S | `created_at` | ISO Datetime | Yes | Server timestamp |
| T | `updated_by` | String | Yes | Actor email |
| U | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 20: `inspections` (Starts empty)
- **Req Ref:** `EQP-03`, `HSE-02` | **Data Owner:** HSE | **Roles:** `HSE` (write), `STORES`, `MGMT` (read)
- **Backend:** `HSE.gs: saveAssetInspection()`
- **Validation:** `asset_id` exists in `tools`/`equipment`; `next_due_date >= inspection_date`.
- **Permission:** Only `HSE` writes. | **Error:** `404 ASSET_NOT_FOUND`, `400 INVALID_DATE_RANGE`.
- **Audit:** `ASSET_INSPECTION_RECORDED`. | **Acceptance Test:** Link inspection + photo to asset and verify master dates sync (`11-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `inspection_id` | String | Yes | `INSP-JTRWF-0001` (`LockService`) |
| B | `project_code` | String | Yes | `JTRWF` |
| C | `asset_class` | Enum | Yes | `TOOL`, `EQUIPMENT` |
| D | `asset_id` | String | Yes | FK -> `tools` or `equipment` |
| E | `inspection_type` | String | Yes | From `controlled_lists` |
| F | `inspection_date` | ISO Date | Yes | `YYYY-MM-DD` |
| G | `next_due_date` | ISO Date | Yes | `>= inspection_date` |
| H | `result` | Enum | Yes | `PASS`, `PASS_WITH_OBSERVATION`, `FAIL` |
| I | `inspector_email` | String | Yes | Recording HSE user |
| J | `observations` | String | No | Notes |
| K | `status` | Enum | Yes | `VALID`, `DUE_SOON`, `OVERDUE`, `FAILED` |
| L | `created_by` | String | Yes | Actor email |
| M | `created_at` | ISO Datetime | Yes | Server timestamp |
| N | `updated_by` | String | Yes | Actor email |
| O | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 21: `certifications` (Starts empty)
- **Req Ref:** `HR-04`, `EQP-03`, `HSE-01`, `HSE-02` | **Data Owner:** HSE / HR | **Roles:** `HSE`, `HR`, `GATE` (warning flag only), `MGMT`
- **Backend:** `HSE.gs: saveCertification()`, `HR.gs: saveQualification()`
- **Validation:** `target_id` exists; `expiry_date >= issue_date`.
- **Permission:** `HSE` writes induction/safety/asset certs; `HR` writes trade quals; `is_sensitive` hidden from `GATE`. | **Error:** `404 TARGET_NOT_FOUND`, `400 INVALID_DATE_RANGE`.
- **Audit:** `CERTIFICATION_RECORDED`, `CERTIFICATION_UPDATED`. | **Acceptance Test:** Expiry flags alert in HR, HSE, Equipment, and Gate (`07-F`, `11-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `cert_id` | String | Yes | `CERT-JTRWF-0001` (`LockService`) |
| B | `project_code` | String | Yes | `JTRWF` |
| C | `target_type` | Enum | Yes | `EMPLOYEE`, `TOOL`, `EQUIPMENT` |
| D | `target_id` | String | Yes | FK -> `employees`, `tools`, or `equipment` |
| E | `cert_category` | Enum | Yes | `INDUCTION`, `SAFETY_TRAINING`, `FITNESS_CERT`, `CALIBRATION`, `TRADE_QUAL` |
| F | `cert_name` | String | Yes | Certificate/credential title |
| G | `cert_number` | String | No | Reference number |
| H | `issuing_authority` | String | No | Issuer |
| I | `issue_date` | ISO Date | Yes | `YYYY-MM-DD` |
| J | `expiry_date` | ISO Date | Yes | `>= issue_date` |
| K | `status` | Enum | Yes | `VALID`, `EXPIRING_SOON`, `EXPIRED`, `REVOKED` |
| L | `is_sensitive` | Boolean | Yes | `TRUE`/`FALSE` |
| M | `remarks` | String | No | Notes |
| N | `created_by` | String | Yes | Actor email |
| O | `created_at` | ISO Datetime | Yes | Server timestamp |
| P | `updated_by` | String | Yes | Actor email |
| Q | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 22: `hse_records` (Starts empty)
- **Req Ref:** `HSE-01`, `HSE-02` | **Data Owner:** HSE | **Roles:** `HSE`, `HR` (non-sensitive summary), `MGMT` (read)
- **Backend:** `HSE.gs: saveEmployeeHseRecord()`, `listHseRecords()`
- **Validation:** Valid `linked_type` & `linked_id`.
- **Permission:** Sensitive records hidden from `GATE`/`STORES`. | **Error:** `400 LINKED_ENTITY_REQUIRED`.
- **Audit:** `HSE_RECORD_CREATED`, `HSE_RECORD_UPDATED`. | **Acceptance Test:** Record induction/training linked to `EMP-JTRWF-0001` (`11-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `hse_id` | String | Yes | `HSE-JTRWF-0001` (`LockService`) |
| B | `project_code` | String | Yes | `JTRWF` |
| C | `record_type` | Enum | Yes | `INDUCTION`, `TRAINING`, `OBSERVATION`, `FITNESS` |
| D | `linked_type` | Enum | Yes | `EMPLOYEE`, `TOOL`, `EQUIPMENT`, `PERMIT` |
| E | `linked_id` | String | Yes | Target ID |
| F | `record_date` | ISO Date | Yes | Event date |
| G | `location` | String | No | Site area |
| H | `valid_until` | ISO Date | No | Expiry date |
| I | `status` | Enum | Yes | `VALID`, `EXPIRING_SOON`, `EXPIRED`, `OPEN`, `CLOSED` |
| J | `is_sensitive` | Boolean | Yes | `TRUE`/`FALSE` |
| K | `responsible_email` | String | Yes | HSE owner |
| L | `observations` | String | No | Notes |
| M | `created_by` | String | Yes | Actor email |
| N | `created_at` | ISO Datetime | Yes | Server timestamp |
| O | `updated_by` | String | Yes | Actor email |
| P | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 23: `client_permits` (Starts empty)
- **Req Ref:** `HSE-03`, `00-9`, `11-F` | **Data Owner:** HSE | **Roles:** `HSE` (CRUD), `MGMT` (read), `GATE`/`STORES` (read ref)
- **Backend:** `HSE.gs: saveClientPermit()`, `listClientPermits()`
- **Validation:** `client_permit_no` non-empty; `valid_to >= valid_from`; reference-only (no BALSONS issuance workflow).
- **Permission:** Only `HSE`/`ADMIN` write; zero client logins. | **Error:** `400 INVALID_DATE_RANGE`.
- **Audit:** `CLIENT_PERMIT_REF_CREATED`, `CLIENT_PERMIT_REF_UPDATED`. | **Acceptance Test:** Record client permit + photo + PDF; confirm validity & zero issuance UI (`11-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `permit_id` | String | Yes | `PERMIT-JTRWF-0001` (`LockService`) |
| B | `project_code` | String | Yes | `JTRWF` |
| C | `client_permit_no` | String | Yes | Client's permit number |
| D | `issuing_client_name` | String | Yes | Client/EPC issuer name |
| E | `permit_type` | String | Yes | From `controlled_lists` |
| F | `work_location` | String | Yes | Work zone |
| G | `description` | String | No | Scope of work |
| H | `valid_from` | ISO Date | Yes | Start validity |
| I | `valid_to` | ISO Date | Yes | `>= valid_from` |
| J | `validity_status` | Enum | Yes | `VALID_REFERENCE`, `EXPIRING_SOON`, `EXPIRED`, `CLOSED` |
| K | `responsible_hse_email` | String | Yes | Recording HSE user |
| L | `remarks` | String | No | Reference notes |
| M | `created_by` | String | Yes | Actor email |
| N | `created_at` | ISO Datetime | Yes | Server timestamp |
| O | `updated_by` | String | Yes | Actor email |
| P | `updated_at` | ISO Datetime | Yes | Server timestamp |

### Tab 24: `approvals` (Starts empty)
- **Req Ref:** `STR-04`, `EQP-02`, `00-3` | **Data Owner:** Stores / Site In-charge | **Roles:** `STORES_LEAD`, `STORES_BACKUP`, `SITE_INCHARGE`, `MGMT`
- **Backend:** `Approvals.gs: decideApproval()`, `listPendingApprovals()`
- **Validation:** `L1` requires `is_stores_lead || is_stores_backup`; `L2` requires `is_site_incharge` after `L1 === APPROVED`; rejection requires `comments`.
- **Permission:** `GATE` and non-approvers denied. | **Error:** `403 UNAUTHORIZED_APPROVER`, `400 REASON_REQUIRED`.
- **Audit:** `APPROVAL_GRANTED`, `APPROVAL_REJECTED`. | **Acceptance Test:** 1-tier & 2-tier approval chains enforced (`09-F`, `10-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `approval_id` | String | Yes | `APR-JTRWF-0001` (`LockService`) |
| B | `target_type` | Enum | Yes | `GATE_PASS`, `CUSTODY_MOVEMENT` |
| C | `target_id` | String | Yes | FK -> `gate_passes` or `custody_movements` |
| D | `tier` | Enum | Yes | `L1_STORES_LEAD`, `L2_SITE_INCHARGE` |
| E | `decision` | Enum | Yes | `PENDING`, `APPROVED`, `REJECTED` |
| F | `approver_email` | String | No | Decided by email |
| G | `decided_at` | ISO Datetime | No | Server timestamp |
| H | `comments` | String | No | Mandatory on `REJECTED` |
| I | `created_at` | ISO Datetime | Yes | Server timestamp |

### Tab 25: `attachments` (Starts empty)
- **Req Ref:** `M-ATT-01`, `01-5` | **Data Owner:** Portal Owners / Admin | **Roles:** `HR`, `GATE`, `STORES`, `HSE`, `ADMIN`, `MGMT`
- **Backend:** `DriveFiles.gs: uploadAttachment()`, `getAttachmentUrl()`, `archiveAttachment()`
- **Validation:** MIME in `{image/jpeg, image/png, application/pdf}`, size `<= 5 MB`, valid `linked_type`/`linked_id`.
- **Permission:** Write restricted to parent portal; `RESTRICTED_HR_HSE` hidden from `GATE`/`STORES`. | **Error:** `400 INVALID_FILE_TYPE`, `FILE_TOO_LARGE`.
- **Audit:** `ATTACHMENT_UPLOADED`, `ATTACHMENT_VIEWED`, `ATTACHMENT_ARCHIVED`. | **Acceptance Test:** Upload, preview, download, and archive metadata tested (`06-C`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `attachment_id` | String | Yes | `ATTCH-JTRWF-0001` (`LockService`) |
| B | `project_code` | String | Yes | `JTRWF` |
| C | `linked_type` | Enum | Yes | `EMPLOYEE`, `GATE_MOVEMENT`, `STOCK_TX`, `TOOL`, `EQUIPMENT`, `INSPECTION`, `HSE_RECORD`, `CLIENT_PERMIT` |
| D | `linked_id` | String | Yes | Parent record ID |
| E | `file_name` | String | Yes | Original sanitized filename |
| F | `mime_type` | String | Yes | `image/jpeg`, `image/png`, `application/pdf` |
| G | `file_size_bytes` | Integer | Yes | `<= 5242880` |
| H | `sha256_or_checksum` | String | No | Integrity checksum |
| I | `drive_file_id` | String | Yes | Google Drive file ID |
| J | `drive_folder_id` | String | Yes | Restricted subfolder ID |
| K | `visibility` | Enum | Yes | `INTERNAL_PORTAL`, `RESTRICTED_HR_HSE` |
| L | `uploaded_by` | String | Yes | Actor email |
| M | `uploaded_at` | ISO Datetime | Yes | Server timestamp |
| N | `status` | Enum | Yes | `ACTIVE`, `ARCHIVED` |

### Tab 26: `audit_events` (Starts empty)
- **Req Ref:** `M-AUD-01`, `06-C` | **Data Owner:** Administration | **Roles:** `ADMIN`, `MGMT` (full read); Writers (append)
- **Backend:** `Audit.gs: logAudit()`, `listAuditEvents()`
- **Validation:** Non-empty `actor_email`, `action`, `entity_type`, `entity_id`.
- **Permission:** Append-only; zero edit/delete routes. | **Error:** Failure logs to `system_health` and aborts sensitive write.
- **Audit:** Self-auditing immutable trail. | **Acceptance Test:** Every mutation, approval, export, sync writes exact trail (`06-C`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `audit_id` | String | Yes | `AUD-JTRWF-0001` (`LockService`) |
| B | `project_code` | String | Yes | `JTRWF` |
| C | `timestamp` | ISO Datetime | Yes | Server timestamp |
| D | `actor_email` | String | Yes | Signed-in user email |
| E | `actor_role` | String | Yes | Active role code |
| F | `portal` | String | Yes | Portal key |
| G | `action` | String | Yes | Action constant |
| H | `entity_type` | String | Yes | Target resource |
| I | `entity_id` | String | Yes | Target record ID |
| J | `old_summary` | String | No | JSON/text prior state summary |
| K | `new_summary` | String | No | JSON/text new state summary |
| L | `device_context` | String | No | `ONLINE` or `OFFLINE:<device_id>` |

### Tab 27: `sync_queue` (Starts empty)
- **Req Ref:** `GATE-04`, `ADM-02`, `06-D` | **Data Owner:** Administration / Gate | **Roles:** `GATE` (submit), `ADMIN`, `MGMT` (review/resolve)
- **Backend:** `Sync.gs: syncOfflineBatch()`, `Admin.gs: resolveSyncConflict()`
- **Validation:** `LockService` checks unique `local_tx_id` (UUID v4); resolution requires `resolution_notes`.
- **Permission:** Only `ADMIN`/`MGMT` resolve conflicts. | **Error:** Duplicate -> `DUPLICATE_IGNORED`; conflict preserved until resolved.
- **Audit:** `OFFLINE_SYNC_ACCEPTED`, `OFFLINE_SYNC_DUPLICATE_IGNORED`, `OFFLINE_SYNC_CONFLICT`, `SYNC_CONFLICT_RESOLVED`. | **Acceptance Test:** Batch replay idempotency + Admin conflict resolution (`06-D`, `12-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `sync_id` | String | Yes | `SYNC-JTRWF-0001` (`LockService`) |
| B | `local_tx_id` | String | Yes | Unique client UUID v4 |
| C | `device_id` | String | Yes | Gate device identifier |
| D | `gate_user_email` | String | Yes | Submitting Gate user |
| E | `movement_type` | String | Yes | Gate movement type |
| F | `original_event_time` | ISO Datetime | Yes | Offline capture time |
| G | `received_at` | ISO Datetime | Yes | Server receipt time |
| H | `payload_json` | String | Yes | Original submitted payload |
| I | `status` | Enum | Yes | `SYNCED`, `DUPLICATE_IGNORED`, `CONFLICT`, `FAILED`, `RESOLVED` |
| J | `server_gate_id` | String | No | Assigned `GATE-JTRWF-*` |
| K | `conflict_reason` | String | No | Conflict explanation |
| L | `resolution_action` | Enum | No | `ACCEPT_SERVER`, `APPLY_CLIENT_OVERRIDE`, `MARK_VOID` |
| M | `resolution_notes` | String | No | Mandatory Admin reason |
| N | `resolved_by` | String | No | Admin email |
| O | `resolved_at` | ISO Datetime | No | Server timestamp |

### Tab 28: `backup_runs` (Starts empty)
- **Req Ref:** `ADM-03`, `06-D`, `12-F` | **Data Owner:** Administration | **Roles:** `ADMIN`, `MGMT`
- **Backend:** `Admin.gs: runBackup()`, `recordRestoreTest()`, `Triggers.gs: scheduledBackup()`
- **Validation:** `test_restore_sheet_id !== PROD_SPREADSHEET_ID`.
- **Permission:** Only `ADMIN`/`MGMT` & trigger. | **Error:** `400 CANNOT_RESTORE_OVER_PROD`; Drive error -> `FAILED` + `system_health`.
- **Audit:** `BACKUP_EXECUTED`, `BACKUP_FAILED`, `RESTORE_TEST_LOGGED`. | **Acceptance Test:** Execute backup + test-copy restore verification (`06-D`, `12-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `backup_id` | String | Yes | `BKP-JTRWF-0001` (`LockService`) |
| B | `run_type` | Enum | Yes | `SCHEDULED`, `MANUAL`, `RESTORE_TEST` |
| C | `triggered_by` | String | Yes | Actor email or `SYSTEM_TRIGGER` |
| D | `started_at` | ISO Datetime | Yes | Timestamp |
| E | `completed_at` | ISO Datetime | No | Timestamp |
| F | `status` | Enum | Yes | `SUCCESS`, `FAILED`, `VERIFIED` |
| G | `backup_drive_file_id` | String | No | Backup Sheet file ID |
| H | `test_restore_sheet_id` | String | No | Test copy ID (must != Prod) |
| I | `record_counts_json` | String | No | Tab row count snapshot |
| J | `notes` | String | No | Verification notes |

### Tab 29: `system_health` (Starts empty)
- **Req Ref:** `04-5`, `12-F` | **Data Owner:** Administration | **Roles:** `ADMIN`, `MGMT`
- **Backend:** `Admin.gs: getSystemHealth()`, `acknowledgeHealthAlert()`, `logHealthError()`
- **Validation:** `severity` in `{INFO, WARN, ERROR, QUOTA}`.
- **Permission:** Only `ADMIN`/`MGMT` view & acknowledge. | **Error:** Non-admins see safe retry message only.
- **Audit:** `SYSTEM_HEALTH_ALERT`, `SYSTEM_HEALTH_ACK`. | **Acceptance Test:** Simulate quota/runtime failure -> logged & visible in Admin (`12-F`).

| Col | Header | Type | Req | Validation / FK / Notes |
|---|---|---|---|---|
| A | `health_id` | String | Yes | `HLTH-JTRWF-0001` |
| B | `timestamp` | ISO Datetime | Yes | Server timestamp |
| C | `severity` | Enum | Yes | `INFO`, `WARN`, `ERROR`, `QUOTA` |
| D | `module` | String | Yes | Backend `.gs` module |
| E | `message` | String | Yes | Diagnostic summary |
| F | `context_json` | String | No | Non-secret diagnostic metadata |
| G | `acknowledged_by` | String | No | Admin email |
| H | `acknowledged_at` | ISO Datetime | No | Server timestamp |
