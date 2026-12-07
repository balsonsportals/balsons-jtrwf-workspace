# 04. Git Repository & Folder Structure — BALSONS JTRWF (Reworked)

**Document:** Step 1 Deliverable 4 of 7  
**Git Remote:** `https://github.com/balsonsportals/balsons-jtrwf-workspace.git`  
**Local Workspace Root:** `D:\BALSONS JUPITER PROJECT\FINAL PORTALS`  
**clasp Account:** `balsonsportals@gmail.com` (`D:\BALSONS JUPITER PROJECT\FINAL PORTALS\.clasprc.json`, gitignored)  
**Status:** Design specification for Step 1 review

> **Visibility Note for Review:** `04_FREE_PLATFORM_AND_DEPLOYMENT_SPECIFICATION.md` specifies a **Private Git repository**, while the fast-track checklist notes **public Git** (for GitHub Pages static UI preview). Regardless of whether `balsonsportals/balsons-jtrwf-workspace` is kept Private or switched to Public for GitHub Pages UI preview, **strict zero-data/zero-secret controls** apply at all times: zero employee data, zero permit files, zero Google Sheet/Drive IDs, and zero `.clasprc.json` tokens may ever enter Git.

---

## 1. Repository & Folder Layout

```text
D:\BALSONS JUPITER PROJECT\FINAL PORTALS\
  .git/                                        # Local Git repo (user: balsonsportals)
  .gitignore                                   # Excludes .clasprc.json, .clasp*.json, .env*, desktop.ini, *.key, node_modules/
  .clasprc.json                                # Local clasp OAuth token (GITIGNORED)
  .clasp.json                                  # Bound TEST or PROD scriptId & rootDir: "gas" (GITIGNORED; template committed as .clasp.example.json)
  .clasp.example.json                          # Template showing rootDir without live scriptId
  .claspignore                                 # Prevents docs/, mock/, tests/, reference MDs from being pushed to Apps Script
  README.md                                    # Setup, gas-mock.js local preview, clasp push, and 14-step checklist
  13_PROJECT_DESIGN_AND_DEVELOPMENT_FLOW.md    # Master flow reference
  BALSONS_JTRWF_AG_REFERENCE-2/                # Locked BALSONS baseline specifications
  BALSONS_JTRWF_FINAL_HANDOVER_CHECKLISTS/     # Master & 6 portal handover checklists (06-12)

  docs/
    step1/                                     # Step 1 deliverables (01-07) for Design Head approval
    phases/                                    # Evidence per phase: screenshots, test results, changelogs, user/admin guides

  app/                                         # Authoritative frontend HTML/CSS/JS (static preview + bundled into GAS)
    index.html                                 # Responsive BALSONS JTRWF shell
    styles.css                                 # Deep BALSONS blue + neutral canvas + mobile bottom bar
    app.js                                     # Router, session context, offline monitor, saved filters
    components.js                              # Reusable tables, KPI cards, drawers, badges, image compressor
    offline-store.js                           # IndexedDB offline Gate queue & reference snapshot store
    gas-api.js                                 # Unified client API: google.script.run in GAS, gas-mock.js locally
    assets/                                    # Official BALSONS logo + JTRWF lockup (brand assets only)

  gas/                                         # Google Apps Script backend pushed via clasp (rootDir)
    appsscript.json                            # GAS manifest (Asia/Kolkata, V8, Sheets/Drive scopes)
    SchemaSetup.gs                             # Step 2: creates empty 29 tabs + approved config seeds
    Code.gs                                    # Step 3: doGet() + include() + apiDispatch()
    Auth.gs                                    # Individual user auth + server-side RBAC
    SheetRepo.gs                               # Paginated Sheet I/O + soft-archive helpers
    IdGen.gs                                   # LockService + PropertiesService sequence generator
    Audit.gs                                   # Append-only audit_events writer/reader
    Home.gs                                    # Operations Home + My Workspace + global search
    HR.gs                                      # Portal 1 backend
    Gate.gs                                    # Portal 2 backend
    Stores.gs                                  # Portal 3 backend
    Equipment.gs                               # Portal 4 backend
    Approvals.gs                               # L1 & L2 approval engine
    HSE.gs                                     # Portal 5 backend
    Admin.gs                                   # Portal 6 backend
    DriveFiles.gs                              # Restricted Drive attachments
    Sync.gs                                    # Idempotent offline Gate sync
    Export.gs                                  # CSV/XLSX/PDF export + audit
    Triggers.gs                                # Scheduled expiry, overdue & backup triggers
    ui_*.html                                  # HTML Service bundled views/styles/scripts synced from app/

  mock/                                        # Local UI preview & contract testing
    gas-mock.js                                # Full in-memory/localStorage mock of apiDispatch() (empty-start + sample-test toggle)

  tests/                                       # Automated & repeatable verification
    unit/                                      # Validation, ID locking, stock balance, sync idempotency tests
    integration/                               # All 5 end-to-end acceptance workflows against gas-mock.js & TEST GAS
    smoke-checklist.md                         # Desktop + mobile + offline verification checklist
```

---

## 2. Proposed `gas/appsscript.json` & `.claspignore`

- **`gas/appsscript.json`:**
  - `timeZone`: `"Asia/Kolkata"`
  - `runtimeVersion`: `"V8"`
  - `webapp`: `{ "executeAs": "USER_DEPLOYING", "access": "ANYONE_WITH_LINK" }` OR `{ "executeAs": "USER_ACCESSING", "access": "ANYONE" }` (validated in Step 3 against consumer `@gmail.com` `Session.getActiveUser()` test — see Deliverable 7).
  - `oauthScopes`: minimal `spreadsheets`, `drive`, `script.scriptapp` (triggers), `userinfo.email`.
- **`.claspignore`:** Ignores `**/**` except `gas/**` so `docs/`, `mock/`, `tests/`, and `.git/` are never uploaded to Apps Script.

---

## 3. Environment Separation & 14-Step Build Governance

| Environment | Git Branch / Tag | Google Sheet & Drive | Apps Script Project | Config Isolation |
|---|---|---|---|---|
| **Local UI / Dev** | `dev` / feature commits | None (`mock/gas-mock.js`) | None | Synthetic mock data only; `MOCK MODE` badge displayed |
| **Test / UAT** | `main` | `JTRWF_TEST_DB` + Test Drive folder | Test GAS project (`ENV_MODE=TEST`) | `.clasp.json` points to Test scriptId; restore tests run here |
| **Production** | `release/v1.0.0` tag | `JTRWF_PROD_DB` (starts empty) + Restricted Prod Drive | Prod GAS Web App (`ENV_MODE=PROD`) | Prod `PropertiesService` stores `PROD_SPREADSHEET_ID` & `DRIVE_ROOT_FOLDER_ID` |

### Governance Matrix (9 Mandatory Fields)

| Control | Req Ref | Data Owner | User Role | Artifact / Tool | Validation Rule | Permission Rule | Error Behavior | Audit Event | Acceptance Test |
|---|---|---|---|---|---|---|---|---|---|
| **Zero secrets & prod data in Git** | `06-E`, `04-3` | Administration | Developer, Admin | `.gitignore`, `git` | Block `.clasprc.json`, `.clasp.json`, `.env*`, `*.key`, CSV/XLSX dumps, and live IDs | Only code, docs, mocks, and tests committed | Commit/push blocked if sensitive file staged | Git commit log + `06-E` sign-off | Verify `git ls-files` contains zero secrets or prod data (`06-E`) |
| **Environment-isolated `clasp` deploy** | `06-A`, `14-Step` | Administration | Admin, Developer | `.clasp.json`, `.claspignore`, `PropertiesService` | `.claspignore` ships `gas/` only; `ENV_MODE` verified before deploy | Only `balsonsportals@gmail.com` executes Prod deploy | Abort deploy if `ENV_MODE` or Sheet ID mismatches target env | Deployment version & URL logged in `06-A` | Push to Test script without touching Prod Sheet (`06-A`) |
| **Authoritative `app/` + `gas/` sync & `gas-mock.js` parity** | `04-1`, `05-DoD` | Developer / Admin | Developer, Portal Owners | `app/`, `gas/ui_*.html`, `mock/gas-mock.js`, `tests/` | Every action in `03_APPS_SCRIPT_API_CONTRACT.md` must pass identically in `gas-mock.js` & GAS | Mock data stays synthetic and isolated from Prod | Failed contract check blocks phase completion | Test evidence stored in `docs/phases/` | Run `tests/integration/` against `gas-mock.js` & Test GAS (`11-Step`) |
