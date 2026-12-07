# Portal Specification: Tools and Equipment

## Purpose

Maintain a complete individual history of reusable tools and equipment, including custody, allocation, inspection, certification, maintenance, movement, and return.

## Registers

- Tool master
- Equipment master
- Custody register
- Allocation register
- Movement register
- Inspection register
- Certification register
- Maintenance register
- Return and overdue register

## Core fields

Unique ID, asset type, category, description, manufacturer, model, serial number, capacity, location, custodian, condition, status, inspection date, certification expiry, maintenance due date, photos, and documents.

## Key workflows

1. Create unique equipment or tool record.
2. Assign location and custodian.
3. Record inspection and certification.
4. Create outward movement request.
5. Obtain Stores Lead or backup approval.
6. Obtain Site In-charge approval for permanent transfer, disposal, or scrap.
7. Gate verifies exit.
8. Record return, transfer, or closure.

## Controls

- Unique ID cannot be reused.
- One item cannot have conflicting active custody.
- Overdue returns appear in the action queue.
- Expired certification produces a warning.
- Disposal and scrap permanently retain the asset history.

## Reports

Equipment availability, issued items, custody by person, location register, inspection expiry, certification expiry, maintenance due, overdue returns, and movement history.

