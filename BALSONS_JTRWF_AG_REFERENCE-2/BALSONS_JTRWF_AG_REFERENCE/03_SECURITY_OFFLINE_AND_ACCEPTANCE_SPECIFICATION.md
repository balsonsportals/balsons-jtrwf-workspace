# Security, Offline, and Acceptance Specification

## 1. Security baseline

- Individual accounts only
- Strong authentication
- Server-side role checks for every read and write
- Least-privilege departmental access
- Full access for authorized management as approved by BALSONS
- Secure private document storage
- Audit logging for privileged actions
- Session timeout and account deactivation
- Backup retention and restore testing

## 2. Offline Gate baseline

- Gate entry and exit remain usable during connection loss.
- The device shows the last synchronized reference data time.
- Pending records remain visible until synchronized.
- Sync retries safely after temporary failure.
- Duplicate submissions are prevented.
- Conflicts are flagged for Administration review.
- Original event times are preserved.

## 3. Acceptance checklist

- Each role can access only its permitted workspace.
- Authorized management can review all portals.
- Expired credential warning does not block Gate recording.
- Attendance comparison displays Gate and roll-call sources.
- Equipment IDs remain unique.
- Consumable quantities reconcile after receipt, issue, return, and adjustment.
- Routine outward movement requires Stores approval.
- Permanent transfer, disposal, and scrap require two approvals.
- Client permit records accept documents and photographs.
- Offline Gate records synchronize exactly once.
- Audit history identifies every material change.
- Backup restore completes in a test environment.

