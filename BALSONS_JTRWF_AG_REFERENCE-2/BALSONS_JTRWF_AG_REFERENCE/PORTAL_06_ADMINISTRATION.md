# Portal Specification: Administration

## Purpose

Provide BALSONS-controlled administration for users, permissions, configuration, audit, backup, and offline synchronization.

## Registers and controls

- User accounts
- Roles and permissions
- Department access
- Project settings
- Numbering sequences
- Controlled lists
- Audit history
- Attachment policy
- Backup status
- Restore test records
- Offline synchronization queue
- Conflict review

## Key workflows

1. Create, activate, suspend, or deactivate a user.
2. Assign a role and department.
3. Configure approved workflow owners.
4. Review audit events.
5. Review failed or conflicting synchronization.
6. Run or verify backups.
7. Test restore procedures.
8. Configure project reference data.

## Controls

- No shared generic accounts.
- Privileged changes require an audit event.
- Deleted operational records should be archived or soft-deleted according to policy.
- Backup and restore status must be visible.
- Synchronization conflicts cannot be silently discarded.

## Reports

User access, audit activity, synchronization exceptions, backup status, record counts, and system health.

