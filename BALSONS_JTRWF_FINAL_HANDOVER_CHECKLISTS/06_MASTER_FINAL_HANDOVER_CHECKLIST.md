# BALSONS JTRWF Final Handover Checklist

**Purpose:** Confirm that the internal workspace is complete, tested, authorized, and ready for daily BALSONS use.

## A. System foundation

- [ ] Production Apps Script project is created under the approved BALSONS account.
- [ ] Production Google Sheet is created and named for JTRWF internal operations.
- [ ] Production Google Drive folders are created with restricted access.
- [ ] Git repository contains the approved source code and documentation.
- [ ] Production deployment URL is recorded in the handover register.
- [ ] Development, test, and production configurations are separated.
- [ ] All registers start empty as approved.
- [ ] Project code is configured as `JTRWF`.
- [ ] Record numbering is configured and tested.
- [ ] Time zone and date format are configured for BALSONS operations.

## B. Access and authorization

- [ ] Individual accounts are created for Administration, HR, Gate, Stores, HSE, and authorized management.
- [ ] No shared generic account is used.
- [ ] Role permissions are tested with real role profiles.
- [ ] Authorized management access is confirmed.
- [ ] Department access boundaries are confirmed.
- [ ] User activation and deactivation are tested.
- [ ] Sign-out, session timeout, and re-login are tested.
- [ ] Administration owns the user and permission register.
- [ ] The authorized management representative signs the access approval.

## C. Data, documents, and audit

- [ ] All production Sheets tabs have approved headers and validation rules.
- [ ] Drive folder permissions are restricted to authorized BALSONS users.
- [ ] File upload, preview, download, and attachment linkage are tested.
- [ ] Audit events are generated for create, edit, approval, rejection, archive, and export actions.
- [ ] Audit records identify the individual user and timestamp.
- [ ] Soft-delete or archive behavior is tested.
- [ ] CSV, XLSX, and PDF exports are tested where provided.

## D. Offline and reliability

- [ ] Gate entry works during loss of connectivity.
- [ ] Gate exit works during loss of connectivity.
- [ ] Pending synchronization is visible to Gate users.
- [ ] Synchronization retries safely.
- [ ] Duplicate submissions are prevented.
- [ ] Conflicts appear in the Administration review queue.
- [ ] Original event time is preserved after synchronization.
- [ ] Backup is completed successfully.
- [ ] Restore is tested in a separate test copy.
- [ ] Apps Script quota and error handling are tested.

## E. Security and release

- [ ] No production employee data or permit files are stored in Git.
- [ ] No credentials or secrets are committed to Git.
- [ ] Production permissions are server-side enforced.
- [ ] Unauthorized record access is rejected.
- [ ] Error messages do not expose sensitive information.
- [ ] Mobile and desktop smoke tests pass.
- [ ] Critical defects are closed.
- [ ] Known limitations are documented.
- [ ] Release version and date are recorded.

## F. Handover evidence

- [ ] Final screenshots are stored.
- [ ] User guide is delivered.
- [ ] Administrator guide is delivered.
- [ ] Backup and restore instructions are delivered.
- [ ] Issue and escalation procedure is delivered.
- [ ] Portal owners complete sign-off.
- [ ] Authorized management gives final go-live approval.

## Final authorization

System owner: ____________________  Date: __________

Development lead: ____________________  Date: __________

BALSONS authorized management: ____________________  Date: __________

