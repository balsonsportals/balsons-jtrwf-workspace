# 05. Offline Gate Synchronization Design — BALSONS JTRWF (Reworked)

**Document:** Step 1 Deliverable 5 of 7  
**Scope:** Portal 2 (Gate Entry Register) + Portal 6 (Administration Conflict Review)  
**Client Engine:** `app/offline-store.js` (IndexedDB `balsons_jtrwf_gate_db`)  
**Backend Engine:** `gas/Sync.gs` + `LockService.getScriptLock()` + `sync_queue` & `gate_movements` tabs  
**Status:** Design specification for review (No production code written)

---

## 1. End-to-End State Machine

```text
[ONLINE BOOTSTRAP]
  Gate terminal loads -> `gate.getOfflineRefSnapshot({ device_id })`
  -> Stores clearance-only employees, APPROVED gate_passes, OPEN gate_movements in `ref_cache`
  -> Stamps `last_ref_sync_at` (displayed persistently on Gate header & offline banner)

[OFFLINE CAPTURE] (`navigator.onLine === false` OR `google.script.run` transport failure)
  1. Gate staff records Employee/Visitor/Vehicle Entry, Exit, or Approved Outward Pass Exit.
  2. Client validates required fields & checks local `ref_cache`:
     - Expired induction/cert -> shows NON-BLOCKING warning banner; allows recording.
     - Outward pass exit -> must match an `APPROVED` pass in `ref_cache` (blocks unapproved).
  3. Client generates `local_tx_id` (UUID v4) + `original_event_time` (ISO timestamp) + `device_id`.
  4. Saves item in IndexedDB `pending_tx` with `local_status = 'PENDING_SYNC'`.
  5. Compresses any attached photo (`<= 1 MB`) into IndexedDB `pending_blobs`.
  6. Updates `ref_cache` optimistically so an offline Entry can be Exited offline too!

[RECONNECT & BATCH SYNC] (`online` event or "Sync Now" click)
  Client sends chunks of up to 10 items sorted chronologically by `original_event_time`:
  -> `sync.syncOfflineBatch({ device_id, items })`

[SERVER PROCESSING (`Sync.gs` inside `LockService.getScriptLock().waitLock(10000)`)]
  For each item in `items`:
    1. Check `sync_queue` for `local_tx_id`:
       - Found -> Return `{ local_tx_id, status: 'DUPLICATE_IGNORED', server_gate_id }` (Idempotent!)
    2. Validate `gate_user_email` is `ACTIVE` `GATE` role & required payload fields exist.
    3. Resolve references (including intra-batch `local_tx_id -> server_gate_id` if Entry + Exit were both offline).
    4. Detect server state conflict:
       - Exit on already `CLOSED` movement -> write `sync_queue` (`status = 'CONFLICT'`, `conflict_reason = 'MOVEMENT_ALREADY_CLOSED'`).
       - Outward pass no longer `APPROVED` -> write `sync_queue` (`status = 'CONFLICT'`, `conflict_reason = 'PASS_NOT_APPROVED_OR_EXITED'`).
       - Duplicate `OPEN` employee entry without `warning_acknowledged` -> write `sync_queue` (`status = 'CONFLICT'`).
    5. Clean item -> Generate `GATE-JTRWF-XXXX` via `IdGen.gs`, write `gate_movements` preserving `entry_time = original_event_time` and setting `synced_at = serverTime`, write `sync_queue` (`SYNCED`), append `audit_events`.
  Release Lock -> Return per-item results -> Client marks `SYNCED`/`DUPLICATE_IGNORED`/`CONFLICT` & uploads `pending_blobs`.
```

---

## 2. IndexedDB Schema & Batch JSON Contract

### 2.1 IndexedDB Object Stores (`balsons_jtrwf_gate_db`)
| Store | Primary Key | Fields | Purpose |
|---|---|---|---|
| `device_meta` | `key` | `device_id`, `gate_location`, `last_ref_sync_at`, `last_batch_sync_at` | Persistent device ID + sync timestamps |
| `ref_cache` | `cache_key` | `employees` (clearance-only fields), `approved_passes`, `open_movements` | Offline lookup & warning/pass checks |
| `pending_tx` | `local_tx_id` | `local_tx_id`, `device_id`, `gate_user_email`, `operation`, `target_gate_id`, `target_local_tx_id`, `pass_id`, `original_event_time`, `payload`, `local_status`, `server_gate_id`, `conflict_reason`, `retry_count`, `last_error` | Durable queue visible until resolved |
| `pending_blobs` | `local_blob_id` | `local_blob_id`, `local_tx_id`, `file_name`, `mime_type`, `compressed_base64`, `upload_status` | Photo queue uploaded after `server_gate_id` returns |

### 2.2 `sync.syncOfflineBatch` Request & Response
```json
// Request
{
  "device_id": "DEV-GATE1-88F2",
  "items": [
    {
      "local_tx_id": "9a1f2c40-7b11-4e2a-9c12-123456789abc",
      "operation": "ENTRY",
      "original_event_time": "2026-12-07T11:10:15+05:30",
      "payload": {
        "movement_type": "EMP_ENTRY",
        "gate_location": "Main Gate 1",
        "employee_id": "EMP-JTRWF-0001",
        "person_name": "Ramesh Kumar",
        "purpose": "Day Shift",
        "warning_flag": true,
        "warning_details": "Induction EXPIRED on 2026-12-01",
        "warning_acknowledged": true
      }
    }
  ]
}

// Response
{
  "ok": true,
  "data": {
    "results": [
      {
        "local_tx_id": "9a1f2c40-7b11-4e2a-9c12-123456789abc",
        "status": "SYNCED",
        "server_gate_id": "GATE-JTRWF-0014",
        "synced_at": "2026-12-07T11:25:02+05:30"
      }
    ]
  }
}
```

---

## 3. Retry, Recovery & Conflict Matrix

- **Retry Backoff:** Transient failures (`network`, `503 LOCK_TIMEOUT`, `QUOTA_ERROR`) retry at `5s -> 15s -> 45s -> 2m`. Items stay in `pending_tx` with `FAILED_RETRY` until acknowledged.
- **No Silent Loss:** `pending_tx` records are never purged until server returns `SYNCED` or `DUPLICATE_IGNORED` with a `server_gate_id` (and `CONFLICT` stays visible to both Gate and Admin until resolved).
- **Conflict Resolution (`Admin.gs: resolveSyncConflict()`):**
  - `ACCEPT_SERVER`: Keeps existing server state, closes `sync_queue` as `RESOLVED` with mandatory notes.
  - `APPLY_CLIENT_OVERRIDE`: Applies offline timestamp/movement under `LockService`, sets `sync_queue` -> `RESOLVED`, logs `SYNC_CONFLICT_RESOLVED`.
  - `MARK_VOID`: Marks offline submission voided with mandatory notes.

---

## 4. Offline Synchronization Governance Matrix (9 Mandatory Fields)

| Control / Flow | Req Ref | Data Owner | User Role | Sheet / Backend Function | Validation Rule | Permission Rule | Error Behavior | Audit Event | Acceptance Test |
|---|---|---|---|---|---|---|---|---|---|
| **Offline Reference Snapshot** | `03-2`, `GATE-04` | Gate / HR / Stores | `GATE` | `employees`, `gate_passes`, `gate_movements` / `Gate.gs: getOfflineRefSnapshot()` | Returns active clearance summaries, `APPROVED` passes, and `OPEN` movements only; stamps `last_ref_sync_at` | `GATE` role only; strips `mobile` & `emergency_contact` | If offline during refresh, keep prior cache & display cache age warning | None on routine snapshot | Go offline -> confirm cached employee warning & approved pass display (`08-F`) |
| **Offline Entry & Exit Capture** | `GATE-04`, `06-D` | Gate | `GATE` | `app/offline-store.js` (`pending_tx`, `ref_cache`) | UUID `local_tx_id`, `device_id`, `original_event_time`; expired induction warns & allows; unapproved outward pass blocked | Authenticated active `GATE` terminal only | Missing field preserves inputs; offline failure keeps item in `pending_tx` | Emitted on server sync (`OFFLINE_SYNC_ACCEPTED`) | Disconnect network, record entry (with warning) + exit, verify both in Pending Queue (`08-F`, `00-9`) |
| **Idempotent Batch Sync** | `GATE-04`, `06-D` | Gate / Admin | `GATE` | `sync_queue`, `gate_movements` / `Sync.gs: syncOfflineBatch()` | `LockService`; dedupes via `sync_queue.local_tx_id`; preserves `original_event_time` | Registered active `GATE` user only | Duplicate returns `DUPLICATE_IGNORED`; lock/quota error triggers backoff retry | `OFFLINE_SYNC_ACCEPTED`, `OFFLINE_SYNC_DUPLICATE_IGNORED` | Replay exact batch twice -> 1 `gate_movements` row created, original timestamp kept (`06-D`) |
| **Offline Photo Queue Sync** | `GATE-02`, `M-ATT-01` | Gate | `GATE` | `pending_blobs` -> `DriveFiles.gs: uploadAttachment()` | Compressed JPEG/PNG `<= 1 MB`; links to `server_gate_id` after sync | `GATE` attachment upload permission | Photo upload failure leaves movement `SYNCED` & marks photo `RETRY_UPLOAD` | `ATTACHMENT_UPLOADED` | Capture Gate photo offline, reconnect, confirm Drive attachment linked (`08-F`) |
| **Conflict Detection & Admin Resolution** | `ADM-02`, `06-D` | Administration | `ADMIN`, `MGMT` | `sync_queue`, `gate_movements` / `Admin.gs: resolveSyncConflict()` | `LockService`; mandatory `resolution_notes`; action in `{ACCEPT_SERVER, APPLY_CLIENT_OVERRIDE, MARK_VOID}` | Only `ADMIN` / `MGMT` resolve; conflicts never discarded | Missing notes -> `400 REASON_REQUIRED`; already resolved -> `409` | `OFFLINE_SYNC_CONFLICT`, `SYNC_CONFLICT_RESOLVED` | Close movement online while Gate offline -> sync -> Admin resolves conflict with notes (`08-F`, `12-F`) |
