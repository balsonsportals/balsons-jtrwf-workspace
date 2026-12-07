# BALSONS JTRWF Project Design and Development Flow

## Authority model

- **BALSONS Design Head:** owns scope, branding, operating rules, approvals, and final acceptance.
- **AG/Claude Developer:** designs the technical implementation, builds the system, tests the system, and provides evidence.
- **Portal Owners:** verify workflows and authorize their individual portals.
- **Authorized Management:** approves production release and internal use.

## End-to-end flow

```mermaid
flowchart TD
    A[Start: BALSONS JTRWF internal workspace] --> B[Lock business scope and boundaries]
    B --> C[Confirm six portals and internal-only access]
    C --> D[Approve free technology stack]
    D --> E[Create master specification and portal specifications]
    E --> F[Create traceability matrix]
    F --> G{BALSONS design approval}
    G -- Rework required --> E
    G -- Approved --> H[Design information architecture]
    H --> I[Define Sheets registers and exact headers]
    I --> J[Define Apps Script services and API contract]
    J --> K[Define Drive folders and attachment rules]
    K --> L[Define roles, permissions, and audit rules]
    L --> M[Design BALSONS JTRWF workspace shell]
    M --> N[Prototype Operations Home, Gate, and Stores]
    N --> O{UI and workflow approval}
    O -- Rework required --> M
    O -- Approved --> P[Create Git repository and project structure]
    P --> Q[Build shared Apps Script foundation]
    Q --> R[Build authentication and permissions]
    R --> S[Build audit, attachments, numbering, and validation]
    S --> T[Build responsive frontend shell]
    T --> U{Foundation tests pass}
    U -- Fail --> Q
    U -- Pass --> V[Build Gate Entry Register]
    V --> W[Build offline queue and synchronization]
    W --> X[Build Stores receipt and stock workflows]
    X --> Y{Gate-to-Stores workflow passes}
    Y -- Fail --> V
    Y -- Pass --> Z[Build Tools and Equipment]
    Z --> AA[Build approvals, custody, inspections, and returns]
    AA --> AB{Movement and custody tests pass}
    AB -- Fail --> Z
    AB -- Pass --> AC[Build HR and Manpower]
    AC --> AD[Build roll call and Gate attendance reconciliation]
    AD --> AE{HR workflow passes}
    AE -- Fail --> AC
    AE -- Pass --> AF[Build HSE]
    AF --> AG[Build employee, asset, and client permit evidence]
    AG --> AH{HSE workflow passes}
    AH -- Fail --> AF
    AH -- Pass --> AI[Build Administration controls]
    AI --> AJ[Build backup, restore, sync review, and system health]
    AJ --> AK{Administration tests pass}
    AK -- Fail --> AI
    AK -- Pass --> AL[Run integrated system test]
    AL --> AM[Run security and permission test]
    AM --> AN[Run mobile and desktop test]
    AN --> AO[Run offline Gate test]
    AO --> AP{All acceptance tests pass}
    AP -- Fail --> AQ[Log defect and assign owner]
    AQ --> AR[Fix and retest affected phase]
    AR --> AL
    AP -- Pass --> AS[Portal owner authorization]
    AS --> AT{All six portals authorized}
    AT -- No --> AU[Return portal for correction]
    AU --> AR
    AT -- Yes --> AV[Prepare final handover evidence]
    AV --> AW[Complete master handover checklist]
    AW --> AX[Management go-live approval]
    AX --> AY{Approved for production}
    AY -- No --> AQ
    AY -- Yes --> AZ[Deploy Apps Script production web app]
    AZ --> BA[Open internal BALSONS operations]
    BA --> BB[Monitor, back up, and improve under change control]
```

## Portal development sequence

```mermaid
flowchart LR
    A[Shared foundation] --> B[Gate Entry]
    B --> C[Stores]
    C --> D[Tools and Equipment]
    D --> E[HR and Manpower]
    E --> F[HSE]
    F --> G[Administration hardening]
    G --> H[Integrated authorization]
```

## Gate-to-Stores operational flow

```mermaid
sequenceDiagram
    participant G as Gate User
    participant S as Apps Script
    participant D as Google Sheets
    participant T as Stores User
    participant A as Administration

    G->>S: Record vehicle and delivery arrival
    S->>D: Save gate movement and delivery reference
    T->>S: Open delivery receipt
    S->>D: Validate and save accepted/rejected quantities
    S->>D: Update stock transaction and audit event
    T->>S: Create tool/equipment outward movement
    S->>D: Route approval to Stores Lead or backup
    T->>S: Approve movement
    S->>D: Save approval and issue gate reference
    G->>S: Verify reference and record exit
    S->>D: Close gate movement and update custody status
    A->>S: Review conflicts, exceptions, or overdue returns
```

## Employee-to-attendance flow

```mermaid
flowchart TD
    A[HR creates employee] --> B[Assign department, supervisor, deployment, and shift]
    B --> C[HSE records induction and training]
    C --> D[Gate checks current status]
    D --> E{Credential or induction expired?}
    E -- Yes --> F[Show warning]
    F --> G[Gate records entry if authorized by operating rule]
    E -- No --> G[Gate records entry]
    G --> H[Gate records exit]
    H --> I[Supervisor records roll call]
    I --> J[HR compares Gate and roll call]
    J --> K{Discrepancy?}
    K -- Yes --> L[Create exception for HR review]
    K -- No --> M[Verify attendance]
    L --> N[Record correction reason and audit]
    N --> M
```

## Authorization gates

| Gate | Approval owner | Required evidence |
|---|---|---|
| Scope lock | BALSONS Design Head | Locked master specification |
| UI and workflow lock | BALSONS Design Head | Approved prototypes and traceability matrix |
| Foundation release | AG/Claude plus BALSONS review | Passing foundation tests |
| Portal release | Individual portal owner | Portal checklist and test evidence |
| Movement authorization | Stores Lead or designated backup | Approved outward movement |
| Permanent transfer, disposal, or scrap | Stores Lead plus Site In-charge | Two approvals and audit history |
| HSE evidence authorization | HSE owner | Linked records and attachments |
| Production release | Authorized management | Completed master handover checklist |

## Definition of ready-to-use

The system is ready for BALSONS internal use when:

- All six portals are deployed and reachable.
- Individual accounts and permissions are tested.
- Each portal owner signs its checklist.
- Gate works offline and synchronizes safely.
- Stores and equipment movements are approved and traceable.
- HR attendance comparison works from both sources.
- HSE records accept photos and documents.
- Administration can review audit, backup, restore, and synchronization status.
- The master handover checklist and management approval are complete.

