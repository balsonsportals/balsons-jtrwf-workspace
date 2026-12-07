# Free Platform and Deployment Specification

## 1. Recommended zero-cost stack

| Layer | Recommended platform | Use |
|---|---|---|
| Data | Google Sheets | Structured project registers and transaction data |
| Backend | Google Apps Script | APIs, validation, workflows, permissions, reports, and synchronization |
| Files | Google Drive | Photos, permits, certificates, employee documents, and attachments |
| Frontend source | Private Git repository | Version-controlled HTML, CSS, JavaScript, and documentation |
| Production interface | Apps Script HTML Service web app | Secure internal workspace tied to the Apps Script project |
| Preview and static testing | Git hosting pages or local development | UI review and offline testing without production data |
| Local mock | JavaScript mock service | Development and testing without contacting Sheets |

## 2. Why this fits BALSONS

This stack avoids paid hosting and subscription databases, uses tools suited to operational registers, and keeps the project maintainable by BALSONS Administration. Google Drive provides the document store, while Apps Script keeps business rules close to the data.

## 3. Deployment rule

The Git repository is the authoritative source for frontend and Apps Script files. Production should be deployed as an Apps Script web app so internal authentication and Google services work without exposing operational data through a public static site.

Git-hosted pages may be used for UI previews, documentation, and mock-data testing. Do not place production credentials, employee records, permit files, or operational data in Git.

## 4. Suggested repository structure

```text
balsons-jtrwf-workspace/
  app/
    index.html
    styles.css
    app.js
    components.js
    offline-store.js
    gas-api.js
  gas/
    Code.gs
    Auth.gs
    Gate.gs
    HR.gs
    Stores.gs
    Equipment.gs
    HSE.gs
    Admin.gs
    Audit.gs
    DriveFiles.gs
    Sync.gs
  mock/
    gas-mock.js
  docs/
  tests/
  appsscript.json
  README.md
```

## 5. Free operation controls

- Compress and organize images and documents in Drive folders.
- Use Sheets tabs by functional register instead of uncontrolled files.
- Add pagination and date filters to avoid loading entire sheets.
- Use LockService for sequence numbers and movement transactions.
- Add scheduled Apps Script triggers only for expiry, backup, and synchronization checks.
- Record quota failures in Administration and show recoverable messages.

## 6. Cost and limitation statement

The proposed stack is designed to run with free Google Workspace and Git hosting facilities. Actual limits depend on the BALSONS Google account type, Apps Script quotas, Drive storage, Sheets size, and Git provider policies. The implementation must include pagination, file-size limits, retry handling, and backups so the system remains dependable within those limits.

