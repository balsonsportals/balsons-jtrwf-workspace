# Shared Architecture and Data Model

## 1. Recommended architecture

Use a private cloud-hosted responsive web application with a managed relational database, private document storage, BALSONS-controlled authentication, server-side authorization, audit logging, automated backups, and installable web-app support.

Gate offline mode uses local device storage for pending transactions and synchronizes them when connectivity returns.

## 2. Core entities

- `users`
- `roles`
- `permissions`
- `employees`
- `departments`
- `shifts`
- `roll_call_records`
- `gate_movements`
- `vehicles`
- `gate_passes`
- `store_items`
- `stock_transactions`
- `tools`
- `equipment`
- `custody_movements`
- `inspections`
- `certifications`
- `hse_records`
- `client_permits`
- `attachments`
- `approvals`
- `audit_events`
- `sync_queue`
- `system_settings`

## 3. Identifier conventions

Use immutable server-generated IDs. Suggested human-readable prefixes:

- `EMP-JTRWF-0001`
- `GATE-JTRWF-0001`
- `PASS-JTRWF-0001`
- `STK-JTRWF-0001`
- `TOOL-JTRWF-0001`
- `EQP-JTRWF-0001`
- `HSE-JTRWF-0001`
- `PERMIT-JTRWF-0001`

The prefix and sequence must be configurable by Administration.

## 4. Record states

Use controlled states such as Draft, Submitted, Pending Approval, Approved, Rejected, Active, Completed, Returned, Cancelled, Expired, Overdue, and Archived. State changes must be validated and audited.

## 5. Attachment rules

Store the file name, type, size, uploader, upload time, linked record, checksum if supported, and visibility classification. Preserve the original file and retain a download or preview action according to permission.

## 6. Synchronization rules

Offline Gate records require a local transaction ID, device ID, original event time, synchronization time, and synchronization status. Synchronization must be idempotent. Conflicts are placed in an Administration review queue.

## 7. Audit requirements

Audit create, update, approval, rejection, deletion, attachment changes, role changes, offline synchronization, conflict resolution, and exports. Store actor, action, record, old value summary, new value summary, timestamp, and device or session context where available.

