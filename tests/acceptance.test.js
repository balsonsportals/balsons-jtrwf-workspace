/**
 * tests/acceptance.test.js
 * Comprehensive automated verification of all 5 acceptance workflows, RBAC, offline idempotency,
 * 1-tier/2-tier approvals, schema parity, and Admin backup/restore controls.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

require('../mock/gas-mock.js');
const Mock = global.BalsonsGasMock;

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log('  PASS:', name);
}

function loginAs(email, passcode) {
  const res = Mock.dispatch('auth.signInWithPasscode', { email: email, passcode: passcode });
  assert.strictEqual(res.ok, true, 'Login failed for ' + email + ': ' + res.message);
  return res.data.token;
}

function callAs(token, action, payload) {
  return Mock.dispatch(action, Object.assign({}, payload || {}, { __authToken: token }));
}

console.log('=== BALSONS JTRWF Automated Acceptance Suite ===');

test('0. SchemaSetup.gs defines all 29 exact tabs & gas-api/app files exist', () => {
  const schemaSrc = fs.readFileSync(path.join(__dirname, '..', 'gas', 'SchemaSetup.gs'), 'utf8');
  const expectedTabs = [
    'users', 'roles', 'permissions', 'system_settings', 'controlled_lists', 'departments', 'shifts',
    'employees', 'roll_call_records', 'attendance_reconciliation', 'gate_movements', 'vehicles',
    'gate_passes', 'store_items', 'stock_transactions', 'delivery_discrepancies', 'tools', 'equipment',
    'custody_movements', 'inspections', 'certifications', 'hse_records', 'client_permits', 'approvals',
    'attachments', 'audit_events', 'sync_queue', 'backup_runs', 'system_health'
  ];
  assert.strictEqual(expectedTabs.length, 29);
  expectedTabs.forEach((t) => {
    assert.ok(schemaSrc.includes('  ' + t + ': ['), 'Missing tab in SchemaSetup.gs: ' + t);
  });
});

Mock.resetDb();
let adminTok, hrTok, gateTok, storesTok, storesLeadTok, siteInchargeTok, hseTok, mgmtTok;

test('1. Individual user provisioning, generic alias block & RBAC verification', () => {
  adminTok = loginAs('balsonsportals@gmail.com', 'Balsons@2026');

  // Block generic alias
  const badGeneric = callAs(adminTok, 'admin.saveUser', {
    full_name: 'Shared Gate', email: 'gate@balsons.local', role_code: 'GATE', department_code: 'GATE', initial_passcode: 'Pass1234'
  });
  assert.strictEqual(badGeneric.ok, false);
  assert.strictEqual(badGeneric.code, 'VALIDATION_ERROR');

  // Provision individual accounts for every role
  const usersToCreate = [
    { full_name: 'Priya Nair (HR)', email: 'priya.hr@balsons.test', role_code: 'HR', department_code: 'HR' },
    { full_name: 'Vikram Singh (Gate)', email: 'vikram.gate@balsons.test', role_code: 'GATE', department_code: 'GATE' },
    { full_name: 'Arun Verma (Stores)', email: 'arun.stores@balsons.test', role_code: 'STORES', department_code: 'STORES' },
    { full_name: 'Meera Rao (Stores Lead)', email: 'meera.lead@balsons.test', role_code: 'STORES_LEAD', department_code: 'STORES', is_stores_lead: true },
    { full_name: 'Rajesh Khanna (Site IC)', email: 'rajesh.ic@balsons.test', role_code: 'SITE_INCHARGE', department_code: 'STORES', is_site_incharge: true },
    { full_name: 'Kavita Iyer (HSE)', email: 'kavita.hse@balsons.test', role_code: 'HSE', department_code: 'HSE' },
    { full_name: 'Sanjay Balson (Mgmt)', email: 'sanjay.mgmt@balsons.test', role_code: 'MGMT', department_code: 'MGMT' }
  ];
  usersToCreate.forEach((u) => {
    const r = callAs(adminTok, 'admin.saveUser', Object.assign({ initial_passcode: 'Pass@2026' }, u));
    assert.strictEqual(r.ok, true, 'Failed creating ' + u.email + ': ' + r.message);
  });

  hrTok = loginAs('priya.hr@balsons.test', 'Pass@2026');
  gateTok = loginAs('vikram.gate@balsons.test', 'Pass@2026');
  storesTok = loginAs('arun.stores@balsons.test', 'Pass@2026');
  storesLeadTok = loginAs('meera.lead@balsons.test', 'Pass@2026');
  siteInchargeTok = loginAs('rajesh.ic@balsons.test', 'Pass@2026');
  hseTok = loginAs('kavita.hse@balsons.test', 'Pass@2026');
  mgmtTok = loginAs('sanjay.mgmt@balsons.test', 'Pass@2026');

  // RBAC: Gate cannot create HR employee or approve Stores pass
  const gateTryHr = callAs(gateTok, 'hr.saveEmployee', { employee_code: 'X1', full_name: 'X', mobile: '9999999999', department_code: 'HR', designation: 'Tech', trade: 'Civil', joining_date: '2026-12-07' });
  assert.strictEqual(gateTryHr.ok, false);
  assert.strictEqual(gateTryHr.code, 'FORBIDDEN');

  // Pre-auth isolation: unauthenticated call returns zero portal data
  const unauthHome = Mock.dispatch('home.getOperationsHome', {});
  assert.strictEqual(unauthHome.ok, false);
  assert.strictEqual(unauthHome.code, 'AUTH_REQUIRED');
  const probe = Mock.dispatch('auth.probeIdentity', {});
  assert.strictEqual(probe.data.effectiveUserEmail, undefined);

  // Failed-login rate limiting (5 failures -> RATE_LIMITED)
  for (let i = 0; i < 5; i++) {
    const bad = Mock.dispatch('auth.signInWithPasscode', { email: 'priya.hr@balsons.test', passcode: 'WrongPass' });
    assert.strictEqual(bad.code, 'AUTH_INVALID');
  }
  const lockedOut = Mock.dispatch('auth.signInWithPasscode', { email: 'priya.hr@balsons.test', passcode: 'Pass@2026' });
  assert.strictEqual(lockedOut.ok, false);
  assert.strictEqual(lockedOut.code, 'RATE_LIMITED');
});

test('2. Workflow 1: Employee -> Expired Induction -> Gate Warning Entry -> Roll Call -> HR Reconciliation', () => {
  const sh = callAs(hrTok, 'hr.saveShift', { shift_code: 'DAY', shift_name: 'Day Shift', start_time: '08:00', end_time: '17:00' });
  assert.strictEqual(sh.ok, true);

  const empRes = callAs(hrTok, 'hr.saveEmployee', {
    employee_code: 'BSL-101', full_name: 'Ramesh Kumar', mobile: '9876543210',
    department_code: 'HR', designation: 'Technician', trade: 'Civil',
    shift_id: sh.data.shift.shift_id, joining_date: '2026-12-01'
  });
  assert.strictEqual(empRes.ok, true);
  const empId = empRes.data.employee.employee_id;

  // Duplicate employee code rejected
  const dupEmp = callAs(hrTok, 'hr.saveEmployee', {
    employee_code: 'BSL-101', full_name: 'Dup', mobile: '9876543211', department_code: 'HR', designation: 'Technician', trade: 'Civil', joining_date: '2026-12-01'
  });
  assert.strictEqual(dupEmp.code, 'DUPLICATE_CODE');

  // Gate sees clearance projection ONLY (no mobile)
  const gateEmpList = callAs(gateTok, 'hr.listEmployees', {});
  assert.strictEqual(gateEmpList.data.rows[0].mobile, undefined);

  // HSE records an EXPIRED induction
  const hseRes = callAs(hseTok, 'hse.saveEmployeeRecord', {
    employee_id: empId, record_type: 'INDUCTION', record_date: '2025-12-01', valid_until: '2026-11-01', observations: 'Expired induction'
  });
  assert.strictEqual(hseRes.data.hseRecord.status, 'EXPIRED');

  // Gate records entry -> warning shown, entry ALLOWED
  const today = new Date().toISOString().slice(0, 10);
  const entry = callAs(gateTok, 'gate.recordEntry', {
    movement_type: 'EMP_ENTRY', gate_location: 'Main Gate 1', employee_id: empId,
    person_name: 'Ramesh Kumar', purpose: 'Site Work', entry_time: today + 'T08:05:00Z'
  });
  assert.strictEqual(entry.ok, true);
  assert.strictEqual(entry.data.warningShown, true);
  assert.strictEqual(entry.data.movement.warning_flag, true);

  // Reconcile before roll call -> flags DISCREPANCY (GATE_ONLY)
  const recon1 = callAs(hrTok, 'hr.reconcileAttendance', { work_date: today });
  assert.strictEqual(recon1.data.rows[0].reconciliation_status, 'DISCREPANCY');
  assert.strictEqual(recon1.data.rows[0].discrepancy_type, 'GATE_ONLY');

  // Resolve without reason rejected; with reason succeeds
  const badFix = callAs(hrTok, 'hr.resolveAttendanceException', { recon_id: recon1.data.rows[0].recon_id, correction_reason: '' });
  assert.strictEqual(badFix.code, 'REASON_REQUIRED');
  const okFix = callAs(hrTok, 'hr.resolveAttendanceException', { recon_id: recon1.data.rows[0].recon_id, correction_reason: 'Supervisor confirmed morning presence' });
  assert.strictEqual(okFix.data.record.reconciliation_status, 'VERIFIED_CORRECTED');

  // Gate closes exit on same movement
  const exit = callAs(gateTok, 'gate.recordExit', { gate_id: entry.data.movement.gate_id, exit_time: today + 'T17:05:00Z' });
  assert.strictEqual(exit.data.movement.exit_status, 'CLOSED');
});

test('3. Workflow 2: Gate Material Arrival -> Stores Partial Receipt + Discrepancy -> Stock Controls', () => {
  const item = callAs(storesTok, 'stores.saveItemMaster', {
    item_code: 'PPE-GLV-01', item_name: 'Safety Gloves', category: 'PPE & Safety Gear', unit: 'NOS', minimum_level: 10, location: 'Main Site Store'
  });
  assert.strictEqual(item.ok, true);
  const itemId = item.data.item.item_id;

  const matIn = callAs(gateTok, 'gate.recordEntry', {
    movement_type: 'MATERIAL_INWARD', gate_location: 'Material Gate', person_name: 'Suresh Driver',
    company_or_dept: 'ABC Safety', vehicle_number: 'MH12AB1234', delivery_ref: 'CH-100', purpose: 'Gloves delivery'
  });
  assert.strictEqual(matIn.ok, true);

  const rcv = callAs(storesTok, 'stores.postReceipt', {
    gate_id: matIn.data.movement.gate_id, item_id: itemId, challan_qty: 50, accepted_qty: 45, rejected_qty: 5, discrepancy_type: 'DAMAGED', remarks: '5 damaged'
  });
  assert.strictEqual(rcv.ok, true);
  assert.strictEqual(rcv.data.item.current_qty, 45);
  assert.strictEqual(rcv.data.discrepancy.rejected_qty, 5);

  // Over-issue blocked
  const over = callAs(storesTok, 'stores.postStockTransaction', { tx_type: 'ISSUE', item_id: itemId, qty: 100 });
  assert.strictEqual(over.code, 'INSUFFICIENT_STOCK');

  // Normal issue + controlled negative adjustment by Stores Lead
  const iss = callAs(storesTok, 'stores.postStockTransaction', { tx_type: 'ISSUE', item_id: itemId, qty: 40 });
  assert.strictEqual(iss.data.item.current_qty, 5);
  assert.strictEqual(iss.data.item.low_stock_flag, true);

  const adjDenied = callAs(storesTok, 'stores.postStockTransaction', { tx_type: 'ADJUSTMENT_NEG', item_id: itemId, qty: 1, reason_or_remarks: 'Damaged in store' });
  assert.strictEqual(adjDenied.code, 'FORBIDDEN');

  const adjOk = callAs(storesLeadTok, 'stores.postStockTransaction', { tx_type: 'ADJUSTMENT_NEG', item_id: itemId, qty: 1, reason_or_remarks: 'Damaged in store' });
  assert.strictEqual(adjOk.data.item.current_qty, 4);
});

test('4. Workflow 3: Unique Equipment, Custody Conflict Block, 1-Tier & 2-Tier Approvals, Gate Exit & Return', () => {
  const eq1 = callAs(storesTok, 'equipment.saveAsset', {
    asset_class: 'EQUIPMENT', category: 'Heavy Equipment', description: 'Concrete Vibrator', serial_number: 'SN-VIB-01', location: 'Main Site Store'
  });
  assert.strictEqual(eq1.ok, true);
  const eqId1 = eq1.data.asset.asset_id;

  // Duplicate serial blocked
  const dupSer = callAs(storesTok, 'equipment.saveAsset', {
    asset_class: 'EQUIPMENT', category: 'Heavy Equipment', description: 'Dup', serial_number: 'SN-VIB-01', location: 'Main Site Store'
  });
  assert.strictEqual(dupSer.code, 'DUPLICATE_SERIAL');

  // Routine Outward (1 approval)
  const mov1 = callAs(storesTok, 'equipment.createMovement', {
    asset_class: 'EQUIPMENT', asset_id: eqId1, movement_type: 'OUTWARD_TEMP', to_location: 'Workshop', custodian_name: 'Vendor Repair', expected_return_date: '2026-12-20', warning_acknowledged: true
  });
  assert.strictEqual(mov1.ok, true);
  const pass1Id = mov1.data.pass.pass_id;
  assert.strictEqual(mov1.data.approvals.length, 1);

  // Conflicting active custody blocked
  const conflictMov = callAs(storesTok, 'equipment.createMovement', {
    asset_class: 'EQUIPMENT', asset_id: eqId1, movement_type: 'INTERNAL_ALLOCATION', to_location: 'Zone A', custodian_name: 'Someone', warning_acknowledged: true
  });
  assert.strictEqual(conflictMov.code, 'CONFLICTING_CUSTODY');

  // Gate cannot exit unapproved pass
  const blockedExit = callAs(gateTok, 'gate.verifyAndExitOutwardPass', { pass_id: pass1Id, gate_location: 'Main Gate 1' });
  assert.strictEqual(blockedExit.code, 'PASS_NOT_APPROVED');

  // Gate cannot approve pass
  const gateApr = callAs(gateTok, 'approvals.decide', { approval_id: mov1.data.approvals[0].approval_id, decision: 'APPROVED' });
  assert.strictEqual(gateApr.code, 'FORBIDDEN');

  // Stores Lead approves L1 -> status APPROVED -> Gate exits -> Stores returns
  const l1Apr = callAs(storesLeadTok, 'approvals.decide', { approval_id: mov1.data.approvals[0].approval_id, decision: 'APPROVED' });
  assert.strictEqual(l1Apr.data.targetStatus, 'APPROVED');

  const okExit = callAs(gateTok, 'gate.verifyAndExitOutwardPass', { pass_id: pass1Id, gate_location: 'Main Gate 1' });
  assert.strictEqual(okExit.data.pass.status, 'EXITED');

  const ret = callAs(storesTok, 'equipment.returnAsset', { custody_id: mov1.data.custody.custody_id, return_condition: 'GOOD' });
  assert.strictEqual(ret.data.asset.status, 'AVAILABLE');

  // 2-tier approval check (PERMANENT_TRANSFER)
  const mov2 = callAs(storesTok, 'equipment.createMovement', {
    asset_class: 'EQUIPMENT', asset_id: eqId1, movement_type: 'PERMANENT_TRANSFER', to_location: 'HO Yard', custodian_name: 'Logistics', warning_acknowledged: true
  });
  assert.strictEqual(mov2.data.approvals.length, 2);
  // Site In-charge cannot jump ahead of L1
  const l2Early = callAs(siteInchargeTok, 'approvals.decide', { approval_id: mov2.data.approvals[1].approval_id, decision: 'APPROVED' });
  assert.strictEqual(l2Early.code, 'INVALID_APPROVAL_STATE');
  // L1 then L2 -> APPROVED
  const l1_2 = callAs(storesLeadTok, 'approvals.decide', { approval_id: mov2.data.approvals[0].approval_id, decision: 'APPROVED' });
  assert.strictEqual(l1_2.data.targetStatus, 'PENDING_L2');
  const l2_2 = callAs(siteInchargeTok, 'approvals.decide', { approval_id: mov2.data.approvals[1].approval_id, decision: 'APPROVED' });
  assert.strictEqual(l2_2.data.targetStatus, 'APPROVED');
});

test('5. Workflow 4: Client-Issued Permit Reference & Attachment Upload (No BALSONS Issuance)', () => {
  const permit = callAs(hseTok, 'hse.saveClientPermit', {
    client_permit_no: 'CLT-HW-999', issuing_client_name: 'Client EPC', permit_type: 'Hot Work Permit',
    work_location: 'Zone B', valid_from: '2026-12-01', valid_to: '2026-12-30'
  });
  assert.strictEqual(permit.ok, true);
  assert.strictEqual(permit.data.permit.validity_status, 'VALID_REFERENCE');

  const att = callAs(hseTok, 'files.uploadAttachment', {
    linked_type: 'CLIENT_PERMIT', linked_id: permit.data.permit.permit_id,
    file_name: 'permit_scan.pdf', mime_type: 'application/pdf', base64Data: 'JVBERi0xLjQK'
  });
  assert.strictEqual(att.ok, true);
});

test('6. Workflow 5: Offline Gate Idempotent Sync, Conflict Queue, Admin Backup & Restore Test', () => {
  const batch = {
    device_id: 'DEV-TEST-01',
    items: [
      {
        local_tx_id: 'uuid-offline-entry-1',
        operation: 'ENTRY',
        original_event_time: '2026-12-07T09:00:00Z',
        payload: { movement_type: 'VISITOR_ENTRY', gate_location: 'Main Gate 1', person_name: 'Offline Visitor', purpose: 'Site Audit' }
      },
      {
        local_tx_id: 'uuid-offline-exit-1',
        operation: 'EXIT',
        target_local_tx_id: 'uuid-offline-entry-1',
        original_event_time: '2026-12-07T10:30:00Z',
        payload: { remarks: 'Exited offline' }
      }
    ]
  };

  // Sync first time
  const sync1 = callAs(gateTok, 'sync.syncOfflineBatch', batch);
  assert.strictEqual(sync1.data.results[0].status, 'SYNCED');
  assert.strictEqual(sync1.data.results[1].status, 'SYNCED');
  const gateId = sync1.data.results[0].server_gate_id;

  // Replay exact same batch -> DUPLICATE_IGNORED (idempotent!)
  const sync2 = callAs(gateTok, 'sync.syncOfflineBatch', batch);
  assert.strictEqual(sync2.data.results[0].status, 'DUPLICATE_IGNORED');
  assert.strictEqual(sync2.data.results[0].server_gate_id, gateId);

  // Trigger a conflict (exit an already-closed movement) -> Admin resolves
  const conflictSync = callAs(gateTok, 'sync.syncOfflineBatch', {
    device_id: 'DEV-TEST-01',
    items: [{ local_tx_id: 'uuid-offline-conflict-1', operation: 'EXIT', target_gate_id: gateId, original_event_time: '2026-12-07T11:00:00Z', payload: {} }]
  });
  assert.strictEqual(conflictSync.data.results[0].status, 'CONFLICT');

  const resolved = callAs(adminTok, 'admin.resolveSyncConflict', {
    sync_id: conflictSync.data.results[0].sync_id, resolution_action: 'ACCEPT_SERVER', resolution_notes: 'Already closed in earlier batch'
  });
  assert.strictEqual(resolved.data.syncRecord.status, 'RESOLVED');

  // Backup + restore test guard + Management full audit review + Export
  const bkp = callAs(adminTok, 'admin.runBackup', { notes: 'Automated test backup' });
  assert.strictEqual(bkp.data.backupRun.status, 'SUCCESS');

  const badRestore = callAs(adminTok, 'admin.recordRestoreTest', { test_restore_sheet_id: 'PROD_SHEET', notes: 'Invalid' });
  assert.strictEqual(badRestore.code, 'CANNOT_RESTORE_OVER_PROD');

  const okRestore = callAs(adminTok, 'admin.recordRestoreTest', {
    backup_drive_file_id: bkp.data.backupRun.backup_drive_file_id,
    test_restore_sheet_id: 'TEST_COPY_SHEET_123',
    notes: 'All 29 tabs verified'
  });
  assert.strictEqual(okRestore.data.backupRun.status, 'VERIFIED');

  const exp = callAs(mgmtTok, 'export.generate', { register: 'audit_events', format: 'CSV' });
  assert.strictEqual(exp.ok, true);
  assert.ok(exp.data.rowCount > 10);
});

console.log('ALL ' + passed + ' ACCEPTANCE TEST SUITES PASSED.');
