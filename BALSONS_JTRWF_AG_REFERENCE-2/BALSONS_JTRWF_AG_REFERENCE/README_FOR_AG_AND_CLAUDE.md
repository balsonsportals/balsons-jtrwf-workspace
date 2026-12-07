# BALSONS JTRWF Documentation Package

Read these files in this order:

1. `00_MASTER_SYSTEM_SPECIFICATION.md`
2. `01_SHARED_ARCHITECTURE_AND_DATA_MODEL.md`
3. `02_UI_BRAND_AND_WORKSPACE_SPECIFICATION.md`
4. `03_SECURITY_OFFLINE_AND_ACCEPTANCE_SPECIFICATION.md`
5. The six portal specifications

The master document controls scope and locked decisions. Portal documents define the required registers, workflows, controls, and reports. If an implementation decision is not covered, preserve the principles in the master document and record the decision in an implementation log before changing behavior.

## Developer handoff expectation

AG/Claude should first produce a traceability matrix mapping every master and portal requirement to a screen, data entity, API operation, permission, and acceptance test. Development should then proceed through the shared foundation and the acceptance workflows defined in the master specification.

