/**
 * Gate.gs
 * Portal 2: Gate Entry Register (online + offline reference snapshot + outward pass verification).
 */

function getOfflineRefSnapshot_(user, payload) {
  assertAuthorized_(user, 'gate_movements', 'READ');
  const emps = readTabObjects_('employees')
    .filter(function (e) { return e.status === 'ACTIVE'; })
    .map(projectEmployeeClearance_);

  const approvedPasses = readTabObjects_('gate_passes')
    .filter(function (gp) { return gp.status === 'APPROVED'; })
    .map(stripInternalRowMeta_);

  const openMovements = readTabObjects_('gate_movements')
    .filter(function (g) { return g.exit_status === 'OPEN'; })
    .map(stripInternalRowMeta_);

  return {
    syncedAt: nowIso_(),
    employees: emps,
    approvedPasses: approvedPasses,
    openMovements: openMovements
  };
}

function listGateMovements_(user, payload) {
  assertAuthorized_(user, 'gate_movements', 'READ');
  const p = payload || {};
  return queryTab_('gate_movements', {
    page: p.page,
    pageSize: p.pageSize,
    search: p.search,
    dateCol: 'entry_time',
    dateFrom: p.dateFrom,
    dateTo: p.dateTo,
    filterFn: function (r) {
      if (p.movementType && r.movement_type !== p.movementType) return false;
      if (p.exitStatus && r.exit_status !== p.exitStatus) return false;
      return true;
    }
  });
}

function searchGateReference_(user, payload) {
  assertAuthorized_(user, 'gate_movements', 'READ');
  const q = String((payload && payload.query) || '').trim().toLowerCase();
  if (q.length < 1) return { employees: [], passes: [], vehicles: [] };

  const employees = readTabObjects_('employees')
    .filter(function (e) {
      return (e.employee_id + ' ' + e.employee_code + ' ' + e.full_name).toLowerCase().indexOf(q) !== -1;
    })
    .slice(0, 15)
    .map(projectEmployeeClearance_);

  const passes = readTabObjects_('gate_passes')
    .filter(function (gp) {
      return (gp.pass_id + ' ' + gp.item_summary + ' ' + gp.carrier_or_custodian).toLowerCase().indexOf(q) !== -1;
    })
    .slice(0, 15)
    .map(stripInternalRowMeta_);

  const vehicles = readTabObjects_('vehicles')
    .filter(function (v) {
      return (v.vehicle_number + ' ' + v.transporter_name).toLowerCase().indexOf(q) !== -1;
    })
    .slice(0, 10)
    .map(stripInternalRowMeta_);

  return { employees: employees, passes: passes, vehicles: vehicles };
}

function recordGateEntry_(user, payload) {
  assertAuthorized_(user, 'gate_movements', 'CREATE');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy recording gate entry.');

  try {
    return createGateEntryCore_(user, payload, { isOffline: false });
  } finally {
    lock.releaseLock();
  }
}

function createGateEntryCore_(user, payload, opts) {
  const p = payload || {};
  const movementType = String(p.movement_type || 'EMP_ENTRY').toUpperCase();
  const gateLocation = String(p.gate_location || '').trim();
  const personName = String(p.person_name || '').trim();
  const purpose = String(p.purpose || '').trim();

  if (['EMP_ENTRY', 'VISITOR_ENTRY', 'VEHICLE_ENTRY', 'MATERIAL_INWARD'].indexOf(movementType) === -1) {
    throw makeApiError_('VALIDATION_ERROR', 'Use outward pass verification for outward movements.');
  }
  const fieldErrors = {};
  if (!gateLocation) fieldErrors.gate_location = 'Gate location is required';
  if (!personName) fieldErrors.person_name = 'Person or driver name is required';
  if (!purpose) fieldErrors.purpose = 'Purpose is required';
  if ((movementType === 'VEHICLE_ENTRY' || movementType === 'MATERIAL_INWARD') && !String(p.vehicle_number || '').trim()) {
    fieldErrors.vehicle_number = 'Vehicle number is required';
  }
  if (Object.keys(fieldErrors).length > 0) {
    throw makeApiError_('VALIDATION_ERROR', 'Please fill all required Gate entry fields.', fieldErrors);
  }

  const allMovs = readTabObjects_('gate_movements');
  let warningFlag = Boolean(p.warning_flag);
  const warnings = p.warning_details ? [String(p.warning_details)] : [];

  // Employee clearance warning check (non-blocking per locked rule)
  let companyOrDept = String(p.company_or_dept || '').trim();
  if (p.employee_id) {
    const emp = findTabObject_('employees', 'employee_id', p.employee_id);
    if (!emp) throw makeApiError_('NOT_FOUND', 'Employee not found: ' + p.employee_id);
    if (emp.status !== 'ACTIVE') {
      warningFlag = true;
      warnings.push('Employee status is ' + emp.status);
    }
    if (emp.induction_status === 'EXPIRED' || emp.induction_status === 'EXPIRING_SOON' || emp.induction_status === 'PENDING') {
      warningFlag = true;
      warnings.push('Induction ' + emp.induction_status + (emp.induction_expiry ? ' (' + emp.induction_expiry + ')' : ''));
    }
    if (emp.qualification_status === 'EXPIRED' || emp.qualification_status === 'EXPIRING_SOON') {
      warningFlag = true;
      warnings.push('Credential ' + emp.qualification_status + (emp.qualification_expiry ? ' (' + emp.qualification_expiry + ')' : ''));
    }
    if (!companyOrDept) companyOrDept = emp.department_code;

    const duplicateOpen = allMovs.find(function (g) {
      return g.employee_id === emp.employee_id && g.exit_status === 'OPEN';
    });
    if (duplicateOpen) {
      if (!opts.isOffline && !p.confirmDuplicate) {
        throw makeApiError_('DUPLICATE_OPEN_WARNING', 'Employee already has an OPEN entry (' + duplicateOpen.gate_id + '). Confirm to proceed.');
      }
      warningFlag = true;
      warnings.push('Duplicate open entry existed: ' + duplicateOpen.gate_id);
    }
  }

  let vehicleId = '';
  const vehNo = String(p.vehicle_number || '').trim().toUpperCase();
  if (vehNo) {
    vehicleId = upsertVehicleInternal_(user, vehNo, p.vehicle_type, p.transporter_name, personName);
  }

  const now = nowIso_();
  const gateId = nextId('GATE', true);
  const rec = {
    gate_id: gateId,
    project_code: 'JTRWF',
    movement_type: movementType,
    direction: 'IN',
    gate_location: gateLocation,
    employee_id: String(p.employee_id || ''),
    person_name: personName,
    company_or_dept: companyOrDept,
    vehicle_id: vehicleId,
    vehicle_number: vehNo,
    driver_name: String(p.driver_name || (movementType === 'VEHICLE_ENTRY' ? personName : '')),
    purpose: purpose,
    pass_id: '',
    delivery_ref: String(p.delivery_ref || '').trim(),
    entry_time: String(p.entry_time || now),
    exit_time: '',
    exit_status: 'OPEN',
    warning_flag: warningFlag,
    warning_details: warnings.join('; '),
    gate_user_email: user.email,
    is_offline_captured: Boolean(opts.isOffline),
    local_tx_id: opts.localTxId || '',
    device_id: opts.deviceId || '',
    synced_at: opts.isOffline ? now : '',
    sync_status: opts.isOffline ? 'SYNCED' : 'ONLINE',
    remarks: String(p.remarks || ''),
    created_at: now,
    updated_by: user.email,
    updated_at: now
  };

  insertTabObject_('gate_movements', rec);
  logAudit_({
    actor: user,
    portal: 'GATE',
    action: warningFlag ? 'GATE_ENTRY_WITH_WARNING' : 'GATE_ENTRY_RECORDED',
    entityType: 'gate_movements',
    entityId: gateId,
    newSummary: { movement_type: movementType, person_name: personName, warning: rec.warning_details },
    deviceContext: opts.isOffline ? ('OFFLINE:' + opts.deviceId) : 'ONLINE',
    hasLock: true
  });

  return { movement: rec, warningShown: warningFlag };
}

function recordGateExit_(user, payload) {
  assertAuthorized_(user, 'gate_movements', 'UPDATE');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy closing gate movement.');

  try {
    return closeGateMovementCore_(user, payload, { isOffline: false });
  } finally {
    lock.releaseLock();
  }
}

function closeGateMovementCore_(user, payload, opts) {
  const p = payload || {};
  const gateId = String(p.gate_id || '').trim();
  if (!gateId) throw makeApiError_('VALIDATION_ERROR', 'gate_id is required to record exit.');

  const mov = findTabObject_('gate_movements', 'gate_id', gateId);
  if (!mov) throw makeApiError_('NO_OPEN_MOVEMENT', 'Gate movement not found: ' + gateId);
  if (mov.exit_status !== 'OPEN') {
    throw makeApiError_('ALREADY_CLOSED', 'Gate movement ' + gateId + ' is already ' + mov.exit_status + '.');
  }

  const exitTime = String(p.exit_time || nowIso_());
  if (exitTime < mov.entry_time) {
    throw makeApiError_('VALIDATION_ERROR', 'Exit time cannot be earlier than entry time.');
  }

  const updated = updateTabObject_('gate_movements', 'gate_id', gateId, {
    exit_time: exitTime,
    exit_status: 'CLOSED',
    remarks: p.remarks ? (mov.remarks ? mov.remarks + ' | Exit: ' + p.remarks : String(p.remarks)) : mov.remarks,
    updated_by: user.email,
    updated_at: nowIso_()
  });

  logAudit_({
    actor: user, portal: 'GATE', action: 'GATE_EXIT_RECORDED',
    entityType: 'gate_movements', entityId: gateId,
    oldSummary: { exit_status: 'OPEN' },
    newSummary: { exit_status: 'CLOSED', exit_time: exitTime },
    deviceContext: opts.isOffline ? ('OFFLINE:' + opts.deviceId) : 'ONLINE',
    hasLock: true
  });
  return { movement: updated };
}

function verifyAndExitOutwardPass_(user, payload) {
  assertAuthorized_(user, 'gate_passes', 'VERIFY_EXIT');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy verifying outward pass.');

  try {
    return verifyOutwardExitCore_(user, payload, { isOffline: false });
  } finally {
    lock.releaseLock();
  }
}

function verifyOutwardExitCore_(user, payload, opts) {
  const p = payload || {};
  const passId = String(p.pass_id || '').trim();
  const gateLocation = String(p.gate_location || 'Main Gate 1').trim();
  const exitTime = String(p.exit_time || nowIso_());

  const pass = findTabObject_('gate_passes', 'pass_id', passId);
  if (!pass) throw makeApiError_('NOT_FOUND', 'Gate pass not found: ' + passId);
  if (pass.status === 'EXITED' || pass.status === 'RETURNED') {
    throw makeApiError_('PASS_ALREADY_EXITED', 'Gate pass ' + passId + ' has already exited.');
  }
  if (pass.status !== 'APPROVED') {
    logAudit_({
      actor: user, portal: 'GATE', action: 'OUTWARD_EXIT_BLOCKED',
      entityType: 'gate_passes', entityId: passId,
      newSummary: { status: pass.status }, hasLock: true
    });
    throw makeApiError_('PASS_NOT_APPROVED', 'Outward pass ' + passId + ' is ' + pass.status + '. Stores approval is required before Gate exit.');
  }

  const now = nowIso_();
  const gateId = nextId('GATE', true);
  const movType = pass.pass_type === 'TOOL_EQUIPMENT' ? 'EQUIPMENT_OUTWARD' : 'MATERIAL_OUTWARD';
  const vehNo = String(p.vehicle_number || pass.vehicle_number || '').trim().toUpperCase();

  const movement = {
    gate_id: gateId,
    project_code: 'JTRWF',
    movement_type: movType,
    direction: 'OUT',
    gate_location: gateLocation,
    employee_id: '',
    person_name: pass.carrier_or_custodian,
    company_or_dept: pass.destination,
    vehicle_id: vehNo ? upsertVehicleInternal_(user, vehNo, '', '', pass.carrier_or_custodian) : '',
    vehicle_number: vehNo,
    driver_name: String(p.driver_name || pass.carrier_or_custodian),
    purpose: 'Approved Outward: ' + pass.item_summary,
    pass_id: pass.pass_id,
    delivery_ref: pass.source_ref_id,
    entry_time: exitTime,
    exit_time: exitTime,
    exit_status: 'CLOSED',
    warning_flag: false,
    warning_details: '',
    gate_user_email: user.email,
    is_offline_captured: Boolean(opts.isOffline),
    local_tx_id: opts.localTxId || '',
    device_id: opts.deviceId || '',
    synced_at: opts.isOffline ? now : '',
    sync_status: opts.isOffline ? 'SYNCED' : 'ONLINE',
    remarks: String(p.remarks || ''),
    created_at: now,
    updated_by: user.email,
    updated_at: now
  };
  insertTabObject_('gate_movements', movement);

  const updatedPass = updateTabObject_('gate_passes', 'pass_id', passId, {
    status: 'EXITED',
    gate_exit_id: gateId,
    exited_at: exitTime,
    exited_by: user.email,
    updated_by: user.email,
    updated_at: now
  });

  if (pass.pass_type === 'TOOL_EQUIPMENT' && pass.source_ref_id) {
    const cust = findTabObject_('custody_movements', 'custody_id', pass.source_ref_id);
    if (cust) {
      const nextCustStatus = (cust.movement_type === 'PERMANENT_TRANSFER' || cust.movement_type === 'DISPOSAL' || cust.movement_type === 'SCRAP')
        ? 'COMPLETED_DISPOSED'
        : 'ISSUED_OUT';
      updateTabObject_('custody_movements', 'custody_id', cust.custody_id, {
        status: nextCustStatus,
        updated_by: user.email,
        updated_at: now
      });
      const assetTab = cust.asset_class === 'TOOL' ? 'tools' : 'equipment';
      const nextAssetStatus = cust.movement_type === 'PERMANENT_TRANSFER' ? 'TRANSFERRED_OUT'
        : (cust.movement_type === 'DISPOSAL' ? 'DISPOSED'
          : (cust.movement_type === 'SCRAP' ? 'SCRAPPED' : 'ISSUED'));
      updateTabObject_(assetTab, 'asset_id', cust.asset_id, {
        status: nextAssetStatus,
        location: pass.destination,
        updated_by: user.email,
        updated_at: now
      });
    }
  }

  logAudit_({
    actor: user, portal: 'GATE', action: 'OUTWARD_EXIT_RECORDED',
    entityType: 'gate_passes', entityId: passId,
    newSummary: { gate_id: gateId, destination: pass.destination },
    deviceContext: opts.isOffline ? ('OFFLINE:' + opts.deviceId) : 'ONLINE',
    hasLock: true
  });
  return { pass: updatedPass, movement: movement };
}

function upsertVehicleInternal_(user, vehicleNumber, vehicleType, transporter, driver) {
  const existing = findTabObject_('vehicles', 'vehicle_number', vehicleNumber);
  if (existing) return existing.vehicle_id;
  const now = nowIso_();
  const vehId = nextId('VEH', true);
  insertTabObject_('vehicles', {
    vehicle_id: vehId,
    vehicle_number: vehicleNumber,
    vehicle_type: String(vehicleType || ''),
    transporter_name: String(transporter || ''),
    default_driver: String(driver || ''),
    status: 'ACTIVE',
    created_by: user.email,
    created_at: now,
    updated_by: user.email,
    updated_at: now
  });
  logAudit_({
    actor: user, portal: 'GATE', action: 'VEHICLE_REGISTERED',
    entityType: 'vehicles', entityId: vehId, newSummary: { vehicle_number: vehicleNumber }, hasLock: true
  });
  return vehId;
}
