# Portal Specification: HSE

## Purpose

Maintain internal BALSONS HSE evidence for employees, tools, equipment, and client-issued permits.

## Registers

- Employee induction
- Safety training
- Employee HSE documents
- Tool inspections
- Equipment inspections
- Fitness and certification records
- Client permit references
- HSE photographs and attachments

## Client permit rule

The client issues the permit. BALSONS HSE records the permit reference, stores the permit copy and evidence, and monitors validity. The system does not issue a BALSONS permit.

## Core fields

HSE record ID, record type, linked employee/tool/equipment/permit, date, location, validity, status, responsible HSE user, observation or remarks, photos, and documents.

## Key workflows

1. Record employee induction and training.
2. Link inspections to the correct tool or equipment ID.
3. Record certification and expiry.
4. Create client permit reference.
5. Upload permit copy, photographs, and supporting documents.
6. Show upcoming and expired records.

## Controls

- HSE records must link to a valid employee, tool, equipment, or permit reference.
- Expiry dates create visible alerts.
- Attachment changes are audited.
- Client permit status is reference-only and cannot be approved as a BALSONS-issued permit.

## Reports

Induction status, employee training, inspection due, certification expiry, permit validity, missing evidence, and HSE document register.

