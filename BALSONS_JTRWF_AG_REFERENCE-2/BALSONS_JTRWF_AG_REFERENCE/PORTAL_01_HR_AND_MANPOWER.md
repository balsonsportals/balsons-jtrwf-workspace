# Portal Specification: HR and Manpower

## Purpose

Maintain the BALSONS JTRWF employee and manpower record from onboarding through deployment, attendance verification, qualification monitoring, and exit.

## Registers

- Employee master
- Deployment register
- Shift register
- Supervisor roll call
- Attendance reconciliation
- Training and induction
- Qualification and credential register
- Employee documents

## Core fields

Employee ID, employee code, name, mobile, department, designation, trade, supervisor, joining date, deployment area, shift, active status, induction status, qualification status, expiry dates, emergency contact, photo, and attachments.

## Key workflows

1. Create and activate employee.
2. Assign department, deployment, supervisor, and shift.
3. Record induction and training.
4. Record supervisor roll call.
5. Reference Gate entry and exit totals.
6. Compare Gate movement with roll call.
7. Flag missing, duplicate, or conflicting attendance.
8. Produce manpower and attendance reports.

## Controls

- Employee code must be unique.
- Inactive employees cannot be assigned new shifts.
- Expiring credentials generate visible warnings.
- Attendance corrections require reason and audit entry.

## Reports

Daily manpower, shift attendance, Gate versus roll-call exceptions, active personnel, expiring credentials, deployment by department, and employee document status.

