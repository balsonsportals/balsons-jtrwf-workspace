# Portal Specification: Gate Entry Register

## Purpose

Record and control internal BALSONS site entry, exit, vehicle, visitor, and material movement activity, including offline operation.

## Registers

- Employee entry and exit
- Visitor entry and exit
- Vehicle register
- Material inward
- Material outward
- Tool and equipment outward movement
- Gate pass register
- Offline synchronization queue

## Core fields

Gate record ID, movement type, person or vehicle, employee or visitor reference, vehicle number, driver, purpose, related pass or delivery reference, date and time, gate user, warning status, attachments, exit status, and remarks.

## Key workflows

1. Search employee, visitor, vehicle, item, or approved pass.
2. Show credential or induction warning where applicable.
3. Allow Gate staff to record entry after warning.
4. Record exit against the original movement.
5. Verify approved outward movement before exit.
6. Capture photos or documents when required.
7. Queue offline records and synchronize safely.

## Controls

- Duplicate open movement warning.
- Exit cannot silently create a second movement.
- Outward movement must reference an approved pass.
- Offline and synchronized timestamps are retained.

## Reports

Daily gate register, current persons inside, open movements, vehicle movements, material movements, equipment exits, warnings, and synchronization exceptions.

