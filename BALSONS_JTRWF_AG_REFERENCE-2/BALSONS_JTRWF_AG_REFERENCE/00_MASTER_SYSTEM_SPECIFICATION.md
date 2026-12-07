# BALSONS JTRWF Internal Operations Workspace

**Document role:** Master reference for AG/Claude development  
**Status:** Baseline locked for implementation planning  
**Audience:** BALSONS project owner, AG developer, Claude implementation assistant  
**Scope:** BALSONS internal use for the JTRWF project only

## 1. Purpose

Build a new standalone, modern BALSONS workspace for internal JTRWF operations. The system centralizes HR and manpower, gate entry, stores, tools and equipment, HSE records, and administration in one controlled workspace.

The system must be simple to operate, strong in record control, usable on desktop and mobile, and dependable at the gate when connectivity is unavailable.

## 2. Locked scope

The system contains six functional portals:

1. HR & Manpower
2. Gate Entry Register
3. Stores
4. Tools & Equipment
5. HSE
6. Administration

The system is for BALSONS internal use. There are no client accounts, client dashboards, client approvals, or client workflows. Client-issued permits are recorded internally by BALSONS HSE for reference and evidence.

All registers start empty. No historical records are required at launch.

## 3. Locked business decisions

- Expired induction or credentials show a warning. Gate staff may still record entry.
- HR verifies attendance from both gate movements and supervisor shift roll call.
- Every equipment unit receives a unique ID and individual history.
- Consumables are tracked by item code and quantity.
- Routine outward movements require Stores Lead or designated backup approval.
- Permanent transfer, disposal, and scrap require Stores Lead plus BALSONS Site In-charge approval.
- Gate verifies the approved movement and records physical exit.
- Client-issued permits are referenced by HSE. BALSONS does not issue project permits.
- Individual accounts are required for Administration, HR, Gate, Stores, HSE, and authorized management.
- Authorized management has full administrator-level access.
- Gate entry and exit support offline capture and later synchronization.
- Branding uses the official BALSONS logo with a fresh JTRWF lockup.

## 4. Product principles

- One workspace, clear departmental ownership.
- Every important record has an ID, owner, status, timestamp, and history.
- Forms are short and task-oriented.
- Search, filters, attachments, and exports are available where useful.
- Permissions are enforced server-side and recorded in the audit history.
- Duplicate submissions and conflicting movements are detected.
- The system must remain maintainable by BALSONS Administration.

## 5. Primary workspace views

### Operations Home

Show active manpower, current site entries, open gate movements, receipts awaiting verification, low-stock items, issued equipment, overdue returns, expiring credentials, permit references, and HSE items requiring attention. Every metric opens its filtered source register.

### My Workspace

Show assigned tasks, pending approvals, returned submissions, incomplete records, overdue items, and saved filters for the signed-in user.

### Department Workspace

Each portal contains summary cards, a work queue, searchable register, filters, quick actions, record detail, attachments, activity history, and exports.

## 6. Shared record requirements

Every operational record should support, as applicable:

- System-generated record ID
- Project code `JTRWF`
- Department owner
- Record status
- Created by and created timestamp
- Last updated by and updated timestamp
- Responsible person
- Linked employee, gate movement, item, tool, equipment, or permit
- Attachments and photos
- Approval history
- Change history
- Related records
- Next action and due date

## 7. Minimum platform capabilities

- Individual sign-in and role-based access
- Responsive desktop, tablet, and mobile interface
- Search, filters, sorting, pagination, and saved views
- Attachment upload with file metadata
- Photo capture from mobile devices
- Audit log for create, edit, approval, rejection, deletion, and synchronization
- Export to CSV/XLSX/PDF where appropriate
- Notifications or visible action queues
- Backup and restore
- Offline Gate queue with synchronization status
- Duplicate and conflict detection

## 8. Initial implementation sequence

1. Shared foundation, authentication, roles, audit, attachments, and project settings.
2. Branded workspace shell and Operations Home.
3. Gate Entry Register with offline queue.
4. Stores receipts and movement references.
5. Tools & Equipment custody and unique IDs.
6. HR & Manpower and attendance reconciliation.
7. HSE employee, asset, and client permit records.
8. Administration controls, backup, synchronization review, and internal pilot.

## 9. Acceptance workflows

The first release is accepted when BALSONS can complete these workflows:

- Create an employee, record induction, record gate entry with a warning, and reconcile attendance with roll call.
- Record a material vehicle arrival, verify a Stores receipt, and update stock quantity.
- Create an equipment movement, obtain the required approval, record Gate exit, and close the return.
- Record a client-issued permit with photos and documents and show its validity status.
- Capture a Gate entry and exit offline, reconnect, synchronize once, and retain a complete audit trail.

## 10. Out-of-scope boundaries

The initial system does not include client access, client approvals, client billing, external collaboration, BALSONS permit issuance, or imported historical registers.

