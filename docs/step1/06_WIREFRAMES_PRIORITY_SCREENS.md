# 06. Wireframes for the Seven Priority Screens — BALSONS JTRWF (Reworked)

**Document:** Step 1 Deliverable 6 of 7  
**UI Spec Reference:** `02_UI_BRAND_AND_WORKSPACE_SPECIFICATION.md`  
**Brand Palette:** Light neutral canvas (`#F5F7FA`), white cards (`#FFFFFF`), deep BALSONS blue (`#0F3D6E` nav / `#16528E` primary CTA), restrained status pills with explicit text labels (`ACTIVE`, `VALID`, `WARNING`, `OVERDUE`, `OFFLINE`, `DISCREPANCY`).  
**Status:** Complete desktop & mobile wireframes for Step 1 review

---

## 0. Responsive Branded Workspace Shell & Role Visibility

```text
+---------------------------------------------------------------------------------------------------+
| [=] [BALSONS LOGO | JTRWF]  [ Search: EMP / GATE / PASS / STK / EQP / PERMIT... ] [● Online] [🔔] [User v] |
+---------------------+-----------------------------------------------------------------------------+
| LEFT NAV            | Breadcrumb: BALSONS JTRWF > [Portal] > [Sub-view]                           |
|---------------------|-----------------------------------------------------------------------------|
| • Operations Home   |  [Persistent Gate Offline Banner when offline:                              |
| • My Workspace      |   "⚠ OFFLINE MODE | Last Ref Sync: 11:05 | Pending Queue: 2 | [Sync Now]"]|
| ------------------- |                                                                             |
| 1. HR & Manpower    |  +----------------------------------------+ +-----------------------------+ |
| 2. Gate Register    |  | Main Content: KPI Cards, Action Queue, | | Slide-over Detail Drawer    | |
| 3. Stores           |  | Searchable/Paginated Register Table,   | | - System ID & Owner         | |
| 4. Tools & Equip    |  | Short Task-Oriented Forms              | | - Next Action & Due Date    | |
| 5. HSE              |  |                                        | | - Drive Photos/Attachments  | |
| 6. Administration   |  +----------------------------------------+ | - Approvals & Audit History | |
+---------------------+---------------------------------------------+-----------------------------+
| Mobile (<768px) Sticky Bottom Actions: [Gate Entry] [Gate Exit] [Stores Receipt] [HSE Photo]      |
+---------------------------------------------------------------------------------------------------+
```

**Shell Rules:** Empty registers display clean empty-state prompts (`"No records yet — registers start empty at launch"`). Validation errors preserve every typed form value and highlight offending fields inline.

---

## Screen 1: Operations Home (`Home.gs: getOperationsHome()`)

```text
+---------------------------------------------------------------------------------------------------+
| OPERATIONS HOME — BALSONS JTRWF                              [Date Range: Today v] [↻ Refresh]    |
+---------------------------------------------------------------------------------------------------+
| Clickable KPI Grid (every card opens its filtered source portal register; hidden if no permission) |
| +-----------------+ +-----------------+ +-----------------+ +-----------------+ +---------------+ |
| | Active Manpower | | Inside Site Now | | Open Gate Movs  | | Receipts Await. | | Low Stock     | |
| |        0        | |        0        | |        0        | |        0        | |       0       | |
| +-----------------+ +-----------------+ +-----------------+ +-----------------+ +---------------+ |
| +-----------------+ +-----------------+ +-----------------+ +-----------------+ +---------------+ |
| | Issued Equip.   | | Overdue Returns | | Expiring Creds  | | Client Permits  | | HSE / Sync    | |
| |        0        | |        0        | |   (14d): 0      | |   Valid: 0      | |   Alerts: 0   | |
| +-----------------+ +-----------------+ +-----------------+ +-----------------+ +---------------+ |
+---------------------------------------------------------------------------------------------------+
| Attention Queue                                       | Quick Actions (Filtered by Signed-in Role)|
| [Pending Approvals (0)] [Exceptions (0)] [Expiries(0)]| • [+ Record Gate Entry]  (Gate)           |
| Empty state: "All queues are clear."                  | • [+ Verify Material Receipt] (Stores)    |
|                                                       | • [+ Record Client Permit] (HSE)          |
+-------------------------------------------------------+-------------------------------------------+
```

- **Req Ref:** `M-UI-01`, `00-5` | **Data Owner:** Portal Owners | **User Role:** All `ACTIVE` roles
- **Sheet / Backend:** Summary tabs / `Home.gs: getOperationsHome()`, `getMyWorkspace()`, `globalSearch()`
- **Validation:** `dateFrom <= dateTo`; `globalSearch` min 2 chars.
- **Permission:** KPIs, queues, and search results filtered strictly to caller's role (`MGMT` sees all 6).
- **Error Behavior:** Partial read failure shows inline retry banner without blanking dashboard.
- **Audit Event:** `MGMT_CROSS_PORTAL_VIEW` (when `MGMT` opens cross-portal records).
- **Acceptance Test:** Click each KPI card -> opens matching portal with pre-applied filter (`00-5`).

---

## Screen 2: Mobile Gate Entry and Exit (`Gate.gs`, `Sync.gs`)

```text
+----------------------------------------------+   +------------------------------------------------+
| MOBILE (390px) — GATE ENTRY & EXIT           |   | DESKTOP — GATE REGISTER & CURRENTLY INSIDE     |
| [⚠ OFFLINE | Ref Sync: 11:05 | Queue: 2]     |   | [Search Emp/Veh/Pass...] [Pending Queue] [Sync]|
+----------------------------------------------+   +------------------------------------------------+
| [Emp Entry] [Visitor] [Vehicle] [Outward]    |   | Movement Type*: (o) Emp ( ) Visitor ( ) Veh    |
|----------------------------------------------|   |                 ( ) Mat In  ( ) Outward Pass   |
| Search Employee / Pass / Vehicle:            |   +------------------------------------------------+
| [ EMP-JTRWF-0001 — Ramesh Kumar     ] [Find] |   | Warning Banner (Non-blocking):                 |
|----------------------------------------------|   | [!] WARNING: Safety Induction EXPIRED 01-Dec   |
| Clearance: ACTIVE | Dept: Civil              |   |     Gate staff may still record entry.         |
| [!] WARNING: Induction EXPIRED (Proceed OK)  |   | [x] Acknowledge warning & proceed              |
| Gate Location*: [Main Gate 1       v]        |   +------------------------------------------------+
| Direction*:     [ENTRY (IN)        v]        |   | Currently Inside (OPEN Movements)              |
| Purpose*:       [Site Shift A       ]        |   | GATE-JTRWF-0001 | Ramesh | 08:02 | [Record Exit]|
| Photo (opt):    [📷 Camera] [📎 File]        |   |------------------------------------------------|
| Remarks:        [__________________]        |   | Approved Outward Passes Ready for Exit:        |
| [         RECORD ENTRY (OR QUEUE)          ] |   | PASS-JTRWF-0003 | Eqp Vibrator | [Verify Exit] |
+----------------------------------------------+   +------------------------------------------------+
```

- **Req Ref:** `GATE-01`–`GATE-04`, `08-F` | **Data Owner:** Gate | **User Role:** `GATE`, `ADMIN`, `MGMT` (read)
- **Sheet / Backend:** `gate_movements`, `vehicles`, `gate_passes`, `sync_queue` / `Gate.gs`, `Sync.gs`, `offline-store.js`
- **Validation:** Required `movement_type`, `gate_location`, `person_name`, `purpose`; outward exit requires `APPROVED` `pass_id`; exit closes existing `OPEN` row; duplicate open entry warns.
- **Permission:** `GATE` sees minimal HR clearance only; cannot create or approve Stores outward passes.
- **Error Behavior:** Preserves typed form values on validation error; offline network drop queues with `local_tx_id`.
- **Audit Event:** `GATE_ENTRY_RECORDED`, `GATE_ENTRY_WITH_WARNING`, `GATE_EXIT_RECORDED`, `OUTWARD_EXIT_RECORDED`, `OFFLINE_SYNC_ACCEPTED`.
- **Acceptance Test:** Expired induction warns & enters; exit closes same record; offline batch syncs once (`08-F`, `00-9`).

---

## Screen 3: Stores Receipt Queue (`Stores.gs`)

```text
+---------------------------------------------------------------------------------------------------+
| STORES > RECEIPT QUEUE & CONSUMABLES               [+ Item Master] [+ Issue/Return] [+ Outward]   |
+---------------------------------------------------------------------------------------------------+
| Tabs: [Awaiting Gate Receipts (0)] [Item Master & Stock (0)] [Stock Tx] [Discrepancies (0)]       |
+---------------------------------------------------------------------------------------------------+
| Gate Material Deliveries Awaiting Stores Verification:                                            |
| Gate ID         | Arrival   | Vehicle    | Delivery Ref | Supplier      | Action                  |
|-----------------|-----------|------------|--------------|---------------|-------------------------|
| GATE-JTRWF-0002 | 11:04     | MH12AB1234 | CH-4481      | ABC Hardware  | [Verify & Receive]      |
+---------------------------------------------------------------------------------------------------+
| Verify & Receive Drawer:                                                                          |
| Linked Gate Ref: GATE-JTRWF-0002 (Locked) | Item*: [STK-JTRWF-0001 — Safety Gloves (NOS) v]      |
| Challan Qty*: [ 100 ]   Accepted Qty*: [ 95 ]   Rejected Qty*: [ 5 ]  -> Auto-creates Discrepancy |
| Discrepancy Type*: [DAMAGED v]   Reason*: [5 pairs torn outer box]                                |
| Delivery Note Photo: [📷 Capture] [📎 Attach]               [ Post Receipt & Update Stock ]       |
+---------------------------------------------------------------------------------------------------+
```

- **Req Ref:** `STR-01`–`STR-04`, `09-F` | **Data Owner:** Stores | **User Role:** `STORES`, `STORES_LEAD`, `MGMT` (read)
- **Sheet / Backend:** `gate_movements`, `store_items`, `stock_transactions`, `delivery_discrepancies` / `Stores.gs: postReceipt()`
- **Validation:** `LockService` atomic balance update; `accepted_qty >= 0`, `rejected_qty >= 0`, sum `> 0`; `rejected_qty > 0` requires discrepancy reason; negative stock blocked unless `STORES_LEAD`/`ADMIN` + reason.
- **Permission:** Only `STORES` posts/edits Stores records; `GATE` read-only.
- **Error Behavior:** Invalid `gate_id` or negative qty shows inline field error & preserves inputs.
- **Audit Event:** `STOCK_RECEIPT_POSTED`, `DELIVERY_DISCREPANCY_LOGGED`.
- **Acceptance Test:** Partial accept + reject against Gate ref updates stock & discrepancy log (`09-F`, `00-9`).

---

## Screen 4: Equipment Register (`Equipment.gs`, `Approvals.gs`)

```text
+---------------------------------------------------------------------------------------------------+
| TOOLS & EQUIPMENT > ASSET REGISTER                   [+ New Tool/Equip] [+ Request Outward Mov]   |
+---------------------------------------------------------------------------------------------------+
| Filters: [Class: All v] [Status: All v] [Cert/Insp: All v] [Search Unique ID / Serial / Custodian]|
| Tabs: [Tools & Equipment (0)] [Custody Movements (0)] [Pending Approvals (0)] [Overdue Returns(0)]|
+---------------------------------------------------------------------------------------------------+
| Unique ID     | Class | Description       | Custodian | Status    | Insp / Cert   | Action        |
|---------------|-------|-------------------|-----------|-----------|---------------|---------------|
| EQP-JTRWF-001 | EQUIP | Concrete Vibrator | Store     | AVAILABLE | [VALID] 10-27 | [Allocate/Mov]|
+---------------------------------------------------------------------------------------------------+
| Movement & Outward Request Drawer:                                                                |
| Asset: EQP-JTRWF-001 | Movement Type*: [PERMANENT_TRANSFER v]                                     |
| Required Approvals Shown: [L1: Stores Lead / Backup] + [L2: BALSONS Site In-charge]              |
| Destination*: [Site Yard 2] | Custodian/Carrier*: [EMP-JTRWF-0001] | [ Submit Movement Request ]  |
+---------------------------------------------------------------------------------------------------+
```

- **Req Ref:** `EQP-01`–`EQP-03`, `10-F` | **Data Owner:** Stores (custody) / HSE (insp/cert) | **User Role:** `STORES`, `STORES_LEAD`, `SITE_INCHARGE`, `HSE`, `GATE` (read), `MGMT`
- **Sheet / Backend:** `tools`, `equipment`, `custody_movements`, `gate_passes`, `approvals` / `Equipment.gs`, `Approvals.gs`
- **Validation:** Unique immutable ID; blocks conflicting active custody; temporary outward requires `expected_return_date`; 1 vs 2 approvals enforced.
- **Permission:** `STORES` initiates/returns; `STORES_LEAD`/`BACKUP` approves L1; `SITE_INCHARGE` approves L2; `GATE` verifies approved exit only.
- **Error Behavior:** Concurrent custody -> `409 CONFLICTING_CUSTODY`; expired cert warns before submit.
- **Audit Event:** `ASSET_CREATED`, `CUSTODY_MOVEMENT_CREATED`, `APPROVAL_GRANTED`, `CUSTODY_RETURNED`.
- **Acceptance Test:** Block concurrent custody; verify 1-tier & 2-tier approval + Gate exit + return (`10-F`).

---

## Screen 5: HR Manpower Dashboard (`HR.gs`)

```text
+---------------------------------------------------------------------------------------------------+
| HR & MANPOWER > DASHBOARD & RECONCILIATION          [+ Add Employee] [+ Roll Call] [Reconcile]    |
+---------------------------------------------------------------------------------------------------+
| KPIs: [Active Employees: 0] [On Shift: 0] [Gate vs Roll Call Exceptions: 0] [Expiring Creds: 0]   |
| Tabs: [Employee Master] [Deployments & Shifts] [Supervisor Roll Call] [Attendance Reconciliation]   |
+---------------------------------------------------------------------------------------------------+
| Reconciliation (Date: 2026-12-07 | Shift: Day Shift)                                              |
| Emp ID         | Name         | Gate In | Gate Out | Roll Call | Status        | Action           |
|----------------|--------------|---------|----------|-----------|---------------|------------------|
| EMP-JTRWF-0001 | Ramesh Kumar | 08:01   | --       | PRESENT   | [MATCHED]     | [Details]        |
| EMP-JTRWF-0002 | Suresh Patel | --      | --       | PRESENT   | [DISCREPANCY] | [Resolve/Correct]|
+---------------------------------------------------------------------------------------------------+
| Resolve Discrepancy Modal:                                                                        |
| Discrepancy: ROLLCALL_ONLY | Status*: [VERIFIED_CORRECTED v]                                      |
| Mandatory Correction Reason*: [Gate entry missed during power cut; supervisor verified]  [ Save ] |
+---------------------------------------------------------------------------------------------------+
```

- **Req Ref:** `HR-01`–`HR-04`, `07-F` | **Data Owner:** HR | **User Role:** `HR`, `SUPERVISOR` (roll call), `MGMT` (read)
- **Sheet / Backend:** `employees`, `shifts`, `roll_call_records`, `attendance_reconciliation` / `HR.gs`
- **Validation:** Unique `employee_code`; inactive employees blocked from shifts/roll call; correction requires non-empty `correction_reason`.
- **Permission:** Full employee profile restricted to `HR`/`ADMIN`/`MGMT`; `GATE` has zero access.
- **Error Behavior:** Missing `correction_reason` -> `400 REASON_REQUIRED`; inputs preserved.
- **Audit Event:** `EMPLOYEE_CREATED`, `ROLL_CALL_RECORDED`, `ATTENDANCE_RECONCILED`, `ATTENDANCE_CORRECTED`.
- **Acceptance Test:** Flag Gate vs roll-call mismatch & resolve with mandatory reason (`07-F`, `00-9`).

---

## Screen 6: HSE Permit Reference (`HSE.gs`)

```text
+---------------------------------------------------------------------------------------------------+
| HSE > CLIENT PERMIT REFERENCES & EVIDENCE           [+ Record Client Permit] [+ Asset Inspection] |
+---------------------------------------------------------------------------------------------------+
| Notice: "Client issues project permits. BALSONS HSE records permit references & evidence only."    |
| Tabs: [Client Permit References (0)] [Employee Inductions (0)] [Asset Inspections (0)] [Expiries] |
+---------------------------------------------------------------------------------------------------+
| Permit ID       | Client Permit No | Type     | Zone   | Valid From | Valid To   | Status   | Docs|
|-----------------|------------------|----------|--------|------------|------------|----------|-----|
| PERMIT-JTRWF-01 | CLT-HW-2026-091  | Hot Work | Zone B | 2026-12-07 | 2026-12-10 | [VALID]  |  2  |
+---------------------------------------------------------------------------------------------------+
| Record Client Permit Drawer (Reference-Only — No BALSONS Issuance or Approval Action):            |
| Client Permit No*: [CLT-HW-2026-091]  Issuing Client*: [Client EPC]  Permit Type*: [Hot Work v]   |
| Work Location*: [Zone B]  Valid From*: [2026-12-07]  Valid To*: [2026-12-10]                      |
| Evidence*: [📷 Take Photo] [📎 Attach Permit PDF]                     [ Save Permit Reference ]   |
+---------------------------------------------------------------------------------------------------+
```

- **Req Ref:** `HSE-01`–`HSE-03`, `11-F` | **Data Owner:** HSE | **User Role:** `HSE`, `MGMT` (read), `GATE`/`STORES` (read ref)
- **Sheet / Backend:** `client_permits`, `hse_records`, `inspections`, `certifications`, `attachments` / `HSE.gs`, `DriveFiles.gs`
- **Validation:** Required `client_permit_no`, `valid_to >= valid_from`; allowed MIME (`JPG/PNG/PDF`) `<= 5 MB`; zero BALSONS permit issuance.
- **Permission:** Only `HSE` writes; zero client accounts.
- **Error Behavior:** Invalid date/file preserves entered data and highlights field.
- **Audit Event:** `CLIENT_PERMIT_REF_CREATED`, `CLIENT_PERMIT_REF_UPDATED`, `ATTACHMENT_UPLOADED`.
- **Acceptance Test:** Create permit reference with photo + PDF; verify validity status & zero issuance controls (`11-F`).

---

## Screen 7: Administration User Management (`Admin.gs`)

```text
+---------------------------------------------------------------------------------------------------+
| ADMINISTRATION > USERS, AUDIT, SYNC & BACKUP        [+ Add Individual User] [Run Backup Now]      |
+---------------------------------------------------------------------------------------------------+
| Tabs: [Users & Roles] [Settings & Sequences] [Controlled Lists] [Audit Log] [Sync Conflicts] [Bkp]|
+---------------------------------------------------------------------------------------------------+
| Individual Users Table (No shared generic accounts):                                              |
| User ID        | Email                    | Role   | Dept   | Approver Flags      | Status | Act  |
|----------------|--------------------------|--------|--------|---------------------|--------|------|
| USR-JTRWF-0001 | person@balsons...        | STORES | STORES | Stores Lead         | ACTIVE | Edit |
+---------------------------------------------------------------------------------------------------+
| Add / Edit User Drawer:                                                                           |
| Full Name*: [_______________]  Individual Email*: [_____________________]                         |
| Role*: [ADMIN/MGMT/HR/GATE/STORES/HSE v]  Department*: [___________ v]                            |
| Approver Flags: [ ] Stores Lead  [ ] Stores Backup  [ ] Site In-charge                            |
| Status*: [ACTIVE v]                                                      [ Save User & Audit ]    |
+---------------------------------------------------------------------------------------------------+
```

- **Req Ref:** `ADM-01`–`ADM-03`, `12-F` | **Data Owner:** Administration | **User Role:** `ADMIN`, `MGMT`
- **Sheet / Backend:** `users`, `roles`, `permissions`, `audit_events`, `sync_queue`, `backup_runs`, `system_health` / `Admin.gs`
- **Validation:** Unique lowercase email; reject generic accounts; valid `role_code` & `department_code`.
- **Permission:** Restricted strictly to `ADMIN` and `MGMT`.
- **Error Behavior:** Non-admin -> `403 FORBIDDEN`; duplicate email -> `409 DUPLICATE_USER`.
- **Audit Event:** `USER_CREATED`, `USER_UPDATED`, `USER_STATUS_CHANGED`, `PERMISSION_UPDATED`.
- **Acceptance Test:** Create, suspend/deactivate, reactivate user; verify immediate server enforcement (`12-F`, `06-B`).
