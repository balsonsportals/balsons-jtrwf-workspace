# Portal Specification: Stores

## Purpose

Control consumable stock, receipts, issues, returns, adjustments, and material movement references for BALSONS internal operations.

## Registers

- Item master
- Opening balance
- Material receipt
- Material issue
- Material return
- Stock adjustment
- Transfer register
- Delivery discrepancy register

## Core fields

Item code, item name, category, description, unit, quantity, minimum level, location, supplier, delivery reference, receipt date, accepted quantity, rejected quantity, responsible user, and attachments.

## Key workflows

1. Receive delivery reference from Gate.
2. Verify physical material.
3. Record accepted and rejected quantities.
4. Post stock transaction.
5. Issue, return, or adjust quantity with reason.
6. Generate low-stock and discrepancy alerts.

## Controls

- Quantity cannot become negative without controlled adjustment permission.
- Every adjustment requires reason and audit entry.
- Receipt and issue records retain source references.
- Consumables are tracked by item code and quantity.

## Reports

Stock balance, receipts, issues, returns, low stock, discrepancies, movement history, and item consumption.

