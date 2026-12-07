# Step 1 Design Package — BALSONS JTRWF (Reworked)

**Status:** Reworked for BALSONS Design Head review. **No implementation code (`Code.gs`, Sheets setup, or UI files) has been created.**

## Reworked Deliverables (`docs/step1/`)

1. [01_REQUIREMENTS_TRACEABILITY_MATRIX.md](./01_REQUIREMENTS_TRACEABILITY_MATRIX.md) — Aligned to the 14-step execution order; maps every master, portal (`PORTAL_01`–`06`), and checklist (`06`–`12`) requirement with all 9 governance attributes.
2. [02_GOOGLE_SHEETS_SCHEMA.md](./02_GOOGLE_SHEETS_SCHEMA.md) — Exact **29-tab** Google Sheets schema with **complete column-by-column tables** (`A..`), `PropertiesService` keys, restricted Drive folders, and all 9 governance attributes per tab.
3. [03_APPS_SCRIPT_API_CONTRACT.md](./03_APPS_SCRIPT_API_CONTRACT.md) — Full `gas/*.gs` module architecture and `apiDispatch(action, payload)` contracts with exact request/response JSON shapes and 9 governance attributes.
4. [04_GIT_REPOSITORY_AND_FOLDER_STRUCTURE.md](./04_GIT_REPOSITORY_AND_FOLDER_STRUCTURE.md) — Repository layout inside `D:\BALSONS JUPITER PROJECT\FINAL PORTALS`, environment isolation, `clasp` + `gas-mock.js` setup, and visibility/security controls.
5. [05_OFFLINE_GATE_SYNCHRONIZATION_DESIGN.md](./05_OFFLINE_GATE_SYNCHRONIZATION_DESIGN.md) — IndexedDB store schema, end-to-end sync state machine, batch JSON contract, `local_tx_id` + `LockService` idempotency, and Admin conflict resolution.
6. [06_WIREFRAMES_PRIORITY_SCREENS.md](./06_WIREFRAMES_PRIORITY_SCREENS.md) — Branded shell + desktop & mobile wireframes and field/rule specs for all 7 priority screens.
7. [07_FREE_STACK_RISK_QUOTA_BACKUP_RECOVERY.md](./07_FREE_STACK_RISK_QUOTA_BACKUP_RECOVERY.md) — Free Google stack quota limits, `Session.getActiveUser()` consumer-Gmail verification plan, daily backup manifest format, and test-copy restore runbook.
