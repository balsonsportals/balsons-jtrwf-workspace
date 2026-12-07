# BALSONS JTRWF Internal Operations Workspace

Internal-only operations workspace for **BALSONS** (`JTRWF` project code) unifying **HR & Manpower**, **Gate Entry Register (with Offline Mode)**, **Stores**, **Tools & Equipment**, **HSE**, and **Administration** on Google Sheets, Google Apps Script (HTML Service), Google Drive, and Private Git.

## Architecture & Repository Layout

- `app/` — Authoritative responsive frontend (`index.html`, `styles.css`, `app.js`, `components.js`, `offline-store.js`, `gas-api.js`)
- `gas/` — Google Apps Script backend (`SchemaSetup.gs`, `Code.gs`, `Auth.gs`, `SheetRepo.gs`, `IdGen.gs`, `Audit.gs`, `Home.gs`, `HR.gs`, `Gate.gs`, `Sync.gs`, `Stores.gs`, `Equipment.gs`, `Approvals.gs`, `HSE.gs`, `Admin.gs`, `DriveFiles.gs`, `Export.gs`, `Triggers.gs`, `appsscript.json`, and bundled `ui_*.html`)
- `mock/` — Local `gas-mock.js` simulating all 29 tabs and `apiDispatch()` contracts without hitting Google Sheets
- `tests/` — Automated acceptance suite (`node tests/acceptance.test.js`)
- `scripts/` — UI bundler (`node scripts/sync-gas-ui.js`) syncing `app/` into `gas/ui_*.html`
- `docs/step1/` — Locked Step 1 design deliverables (`01`–`07`)
- `docs/phases/` — Test evidence, User/Admin guide, and handover report

## Local Development & Verification

1. **Preview UI locally (`gas-mock.js`):** Open `app/index.html` over any local HTTP server (e.g., `npx serve .` or VS Code Live Server). Default mock owner login: `balsonsportals@gmail.com` / `Balsons@2026`.
2. **Sync frontend changes to Apps Script HTML partials:**
   ```powershell
   node .\scripts\sync-gas-ui.js
   ```
3. **Run automated acceptance tests:**
   ```powershell
   node .\tests\acceptance.test.js
   ```

## Apps Script Deployment (`clasp`)

1. Copy `.clasp.example.json` to `.clasp.json` (gitignored) and set your `TEST` or `PROD` `scriptId`.
2. Push backend + UI:
   ```powershell
   clasp -A ".\.clasprc.json" push -f
   ```
3. In the Apps Script Editor, run `initializeTestDatabase()` (for Test) or `initializeProdDatabase()` (for Production), then `setOwnerPasscodeFromEditor('<personal-passcode>')` and `installDailyTriggers()`.
4. Deploy as Web App (`clasp -A ".\.clasprc.json" create-deployment -d "Release description"`).

## Security Rules

- **Never** commit `.clasprc.json`, `.clasp.json`, `.env*`, credentials, employee records, or permit files to Git.
- **No** shared generic accounts (`admin@`, `gate@`, etc. are blocked server-side).
- **No** Supabase or Cloudflare services in this build.
