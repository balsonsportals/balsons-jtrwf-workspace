# AG and Claude Implementation Handoff

## Role split

BALSONS acts as the design authority and final requirements owner. AG/Claude acts as the implementation developer. Implementation must follow the master specification and portal specifications.

## Required first response from AG/Claude

Before coding, provide:

1. Traceability matrix from requirements to screens, Sheets tabs, Apps Script functions, permissions, and acceptance tests.
2. Proposed Google Sheets tab schema with exact headers and data types.
3. Apps Script file map and API contract.
4. Git repository structure and local setup instructions.
5. Offline Gate synchronization design.
6. Initial UI wireframes or screenshots for the seven priority screens.
7. Risk and quota assessment for the free stack.

## Implementation rules

- Keep all production code in the Git repository.
- Keep configuration separate from code.
- Keep employee records, permit files, and operational data out of Git.
- Use server-side authorization for every Apps Script operation.
- Use LockService for sequence numbers and concurrent movement updates.
- Validate all required fields on the server.
- Make write operations idempotent where a retry can occur.
- Record audit events for all material changes.
- Preserve existing data when changing a schema through migration functions.
- Deliver one complete tested phase at a time.

## Required deliverables per phase

- Source code
- Updated schema specification
- Test data or mock data
- Automated or repeatable test instructions
- Screenshots of key views
- Changelog
- Known limitations
- Deployment instructions

## Definition of done

A phase is complete when its workflows work through the normal user interface, permissions are verified, duplicate and error paths are handled, audit records are created, the free-stack limits are considered, and the acceptance checks pass.

