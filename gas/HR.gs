/**
 * HR.gs
 * Portal 1: HR & Manpower (employees, shifts, roll call, attendance reconciliation).
 */

function listEmployees_(user, payload) {
  const canFull = hasPermission_(user, 'employees', 'READ');
  const canClearance = hasPermission_(user, 'employees', 'READ_CLEARANCE');
  if (!canFull && !canClearance) {
    assertAuthorized_(user, 'employees', 'READ');
  }

  const p = payload || {};
  const result = queryTab_('employees', {
    page: p.page,
    pageSize: p.pageSize,
    search: p.search,
    filterFn: function (row) {
      if (p.status && row.status !== p.status) return false;
      if (p.department && row.department_code !== p.department) return false;
      return true;
    }
  });

  if (!canFull && canClearance) {
    result.rows = result.rows.map(projectEmployeeClearance_);
  }
  return result;
}

function projectEmployeeClearance_(e) {
  const hasWarn = e.induction_status === 'EXPIRED' || e.induction_status === 'EXPIRING_SOON' ||
    e.qualification_status === 'EXPIRED' || e.qualification_status === 'EXPIRING_SOON';
  return {
    employee_id: e.employee_id,
    employee_code: e.employee_code,
    full_name: e.full_name,
    department_code: e.department_code,
    status: e.status,
    induction_status: e.induction_status,
    induction_expiry: e.induction_expiry,
    qualification_status: e.qualification_status,
    qualification_expiry: e.qualification_expiry,
    warning_flag: hasWarn
  };
}

function saveEmployee_(user, payload) {
  const p = payload || {};
  const isUpdate = Boolean(p.employee_id);
  assertAuthorized_(user, 'employees', isUpdate ? 'UPDATE' : 'CREATE');

  const required = ['employee_code', 'full_name', 'mobile', 'department_code', 'designation', 'trade', 'joining_date'];
  const fieldErrors = {};
  required.forEach(function (f) {
    if (!String(p[f] || '').trim()) fieldErrors[f] = 'Required field';
  });
  if (Object.keys(fieldErrors).length > 0) {
    throw makeApiError_('VALIDATION_ERROR', 'Please complete all required employee fields.', fieldErrors);
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy saving employee.');

  try {
    const empCode = String(p.employee_code).trim().toUpperCase();
    const existing = readTabObjects_('employees');
    for (let i = 0; i < existing.length; i++) {
      if (String(existing[i].employee_code).toUpperCase() === empCode && existing[i].employee_id !== p.employee_id) {
        throw makeApiError_('DUPLICATE_CODE', 'Employee code already exists: ' + empCode, { employee_code: 'Already in use' });
      }
    }

    const now = nowIso_();
    if (isUpdate) {
      const prev = findTabObject_('employees', 'employee_id', p.employee_id);
      if (!prev) throw makeApiError_('NOT_FOUND', 'Employee not found: ' + p.employee_id);
      if (p.shift_id && prev.status !== 'ACTIVE') {
        throw makeApiError_('EMPLOYEE_INACTIVE', 'Inactive employees cannot be assigned shifts.');
      }

      const patch = {
        employee_code: empCode,
        full_name: String(p.full_name).trim(),
        mobile: String(p.mobile).trim(),
        department_code: String(p.department_code).trim(),
        designation: String(p.designation).trim(),
        trade: String(p.trade).trim(),
        supervisor_name: String(p.supervisor_name || '').trim(),
        deployment_area: String(p.deployment_area || '').trim(),
        shift_id: String(p.shift_id || '').trim(),
        joining_date: String(p.joining_date).slice(0, 10),
        emergency_contact: String(p.emergency_contact || '').trim(),
        photo_attachment_id: String(p.photo_attachment_id || prev.photo_attachment_id || ''),
        updated_by: user.email,
        updated_at: now
      };
      const updated = updateTabObject_('employees', 'employee_id', p.employee_id, patch);
      logAudit_({
        actor: user, portal: 'HR', action: 'EMPLOYEE_UPDATED',
        entityType: 'employees', entityId: p.employee_id,
        oldSummary: { full_name: prev.full_name, dept: prev.department_code, shift: prev.shift_id },
        newSummary: patch, hasLock: true
      });
      return { employee: updated };
    }

    const empId = nextId('EMP', true);
    const record = {
      employee_id: empId,
      project_code: 'JTRWF',
      employee_code: empCode,
      full_name: String(p.full_name).trim(),
      mobile: String(p.mobile).trim(),
      department_code: String(p.department_code).trim(),
      designation: String(p.designation).trim(),
      trade: String(p.trade).trim(),
      supervisor_name: String(p.supervisor_name || '').trim(),
      deployment_area: String(p.deployment_area || '').trim(),
      shift_id: String(p.shift_id || '').trim(),
      joining_date: String(p.joining_date).slice(0, 10),
      status: 'ACTIVE',
      induction_status: 'PENDING',
      induction_expiry: '',
      qualification_status: 'NONE',
      qualification_expiry: '',
      emergency_contact: String(p.emergency_contact || '').trim(),
      photo_attachment_id: String(p.photo_attachment_id || ''),
      next_action: 'Record Safety Induction',
      next_action_due: '',
      created_by: user.email,
      created_at: now,
      updated_by: user.email,
      updated_at: now
    };
    insertTabObject_('employees', record);
    logAudit_({
      actor: user, portal: 'HR', action: 'EMPLOYEE_CREATED',
      entityType: 'employees', entityId: empId,
      newSummary: { employee_code: empCode, full_name: record.full_name, department: record.department_code },
      hasLock: true
    });
    return { employee: record };
  } finally {
    lock.releaseLock();
  }
}

function setEmployeeStatus_(user, payload) {
  assertAuthorized_(user, 'employees', 'UPDATE');
  const p = payload || {};
  const empId = String(p.employee_id || '').trim();
  const status = String(p.status || '').toUpperCase();
  const reason = String(p.reason || '').trim();
  if (['ACTIVE', 'INACTIVE', 'ARCHIVED'].indexOf(status) === -1) {
    throw makeApiError_('VALIDATION_ERROR', 'Invalid employee status.');
  }
  if (status !== 'ACTIVE' && !reason) {
    throw makeApiError_('REASON_REQUIRED', 'Reason is required when deactivating or archiving an employee.', { reason: 'Reason required' });
  }
  const prev = findTabObject_('employees', 'employee_id', empId);
  if (!prev) throw makeApiError_('NOT_FOUND', 'Employee not found.');

  const updated = updateTabObject_('employees', 'employee_id', empId, {
    status: status,
    shift_id: status === 'ACTIVE' ? prev.shift_id : '',
    updated_by: user.email,
    updated_at: nowIso_()
  });
  logAudit_({
    actor: user, portal: 'HR', action: 'EMPLOYEE_STATUS_CHANGED',
    entityType: 'employees', entityId: empId,
    oldSummary: { status: prev.status }, newSummary: { status: status, reason: reason }
  });
  return { employee: updated };
}

function saveShift_(user, payload) {
  assertAuthorized_(user, 'shifts', 'CREATE');
  const p = payload || {};
  const code = String(p.shift_code || '').trim().toUpperCase();
  const name = String(p.shift_name || '').trim();
  const start = String(p.start_time || '').trim();
  const end = String(p.end_time || '').trim();
  if (!code || !name || !start || !end) {
    throw makeApiError_('VALIDATION_ERROR', 'Shift code, name, start time, and end time are required.');
  }
  const existing = readTabObjects_('shifts');
  if (existing.some(function (s) { return String(s.shift_code).toUpperCase() === code && s.shift_id !== p.shift_id; })) {
    throw makeApiError_('DUPLICATE_CODE', 'Shift code already exists: ' + code);
  }
  const now = nowIso_();
  const shiftId = p.shift_id || ('SHF-' + String(existing.length + 1).padStart(4, '0'));
  if (p.shift_id) {
    const updated = updateTabObject_('shifts', 'shift_id', shiftId, {
      shift_code: code, shift_name: name, start_time: start, end_time: end,
      is_active: p.is_active !== false, updated_by: user.email, updated_at: now
    });
    logAudit_({ actor: user, portal: 'HR', action: 'SHIFT_SAVED', entityType: 'shifts', entityId: shiftId, newSummary: updated });
    return { shift: updated };
  }
  const rec = {
    shift_id: shiftId, shift_code: code, shift_name: name, start_time: start, end_time: end,
    is_active: true, created_by: user.email, created_at: now, updated_by: user.email, updated_at: now
  };
  insertTabObject_('shifts', rec);
  logAudit_({ actor: user, portal: 'HR', action: 'SHIFT_SAVED', entityType: 'shifts', entityId: shiftId, newSummary: rec });
  return { shift: rec };
}

function assignDeploymentShift_(user, payload) {
  assertAuthorized_(user, 'employees', 'UPDATE');
  const p = payload || {};
  const emp = findTabObject_('employees', 'employee_id', p.employee_id);
  if (!emp) throw makeApiError_('NOT_FOUND', 'Employee not found.');
  if (emp.status !== 'ACTIVE') {
    throw makeApiError_('EMPLOYEE_INACTIVE', 'Inactive employees cannot be assigned shifts or deployments.');
  }
  const shift = findTabObject_('shifts', 'shift_id', p.shift_id);
  if (!shift || !isTrue_(shift.is_active)) {
    throw makeApiError_('VALIDATION_ERROR', 'Valid active shift is required.');
  }
  const updated = updateTabObject_('employees', 'employee_id', emp.employee_id, {
    shift_id: shift.shift_id,
    deployment_area: String(p.deployment_area || emp.deployment_area || ''),
    supervisor_name: String(p.supervisor_name || emp.supervisor_name || ''),
    updated_by: user.email,
    updated_at: nowIso_()
  });
  logAudit_({
    actor: user, portal: 'HR', action: 'DEPLOYMENT_UPDATED',
    entityType: 'employees', entityId: emp.employee_id,
    oldSummary: { shift_id: emp.shift_id, area: emp.deployment_area },
    newSummary: { shift_id: shift.shift_id, area: updated.deployment_area }
  });
  return { employee: updated };
}

function saveRollCall_(user, payload) {
  assertAuthorized_(user, 'roll_call_records', 'CREATE');
  const p = payload || {};
  const workDate = String(p.work_date || '').slice(0, 10);
  const shiftId = String(p.shift_id || '').trim();
  const entries = Array.isArray(p.entries) ? p.entries : [];
  if (!workDate || !shiftId || entries.length === 0) {
    throw makeApiError_('VALIDATION_ERROR', 'work_date, shift_id, and at least one entry are required.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy saving roll call.');

  try {
    const existing = readTabObjects_('roll_call_records');
    const emps = readTabObjects_('employees');
    const empMap = {};
    emps.forEach(function (e) { empMap[e.employee_id] = e; });

    let savedCount = 0;
    let skippedDuplicates = 0;
    const now = nowIso_();

    entries.forEach(function (item) {
      const emp = empMap[item.employee_id];
      if (!emp) throw makeApiError_('NOT_FOUND', 'Unknown employee: ' + item.employee_id);
      if (emp.status !== 'ACTIVE') {
        throw makeApiError_('EMPLOYEE_INACTIVE', 'Cannot record roll call for inactive employee: ' + emp.full_name);
      }
      const dup = existing.some(function (r) {
        return r.employee_id === emp.employee_id && String(r.work_date).slice(0, 10) === workDate && r.shift_id === shiftId;
      });
      if (dup) {
        skippedDuplicates += 1;
        return;
      }

      const rcId = nextId('RC', true);
      const row = {
        roll_call_id: rcId,
        work_date: workDate,
        shift_id: shiftId,
        employee_id: emp.employee_id,
        deployment_area: String(item.deployment_area || emp.deployment_area || 'Site'),
        supervisor_email: user.email,
        roll_status: String(item.roll_status || 'PRESENT').toUpperCase(),
        remarks: String(item.remarks || ''),
        created_by: user.email,
        created_at: now,
        updated_by: user.email,
        updated_at: now
      };
      insertTabObject_('roll_call_records', row);
      existing.push(row);
      savedCount += 1;
    });

    logAudit_({
      actor: user, portal: 'HR', action: 'ROLL_CALL_RECORDED',
      entityType: 'roll_call_records', entityId: workDate + ':' + shiftId,
      newSummary: { savedCount: savedCount, skippedDuplicates: skippedDuplicates },
      hasLock: true
    });
    return { savedCount: savedCount, skippedDuplicates: skippedDuplicates };
  } finally {
    lock.releaseLock();
  }
}

function listRollCalls_(user, payload) {
  assertAuthorized_(user, 'roll_call_records', 'READ');
  const p = payload || {};
  return queryTab_('roll_call_records', {
    page: p.page, pageSize: p.pageSize, search: p.search,
    dateCol: 'work_date', dateFrom: p.dateFrom, dateTo: p.dateTo,
    filterFn: function (r) {
      if (p.shiftId && r.shift_id !== p.shiftId) return false;
      return true;
    }
  });
}

function reconcileAttendance_(user, payload) {
  assertAuthorized_(user, 'attendance_reconciliation', 'CREATE');
  const p = payload || {};
  const workDate = String(p.work_date || todayIso_()).slice(0, 10);
  const shiftId = String(p.shift_id || '').trim();

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy reconciling attendance.');

  try {
    const emps = readTabObjects_('employees').filter(function (e) { return e.status === 'ACTIVE'; });
    const gateMovs = readTabObjects_('gate_movements').filter(function (g) {
      return g.movement_type === 'EMP_ENTRY' && String(g.entry_time || '').slice(0, 10) === workDate;
    });
    const rollCalls = readTabObjects_('roll_call_records').filter(function (r) {
      return String(r.work_date).slice(0, 10) === workDate && (!shiftId || r.shift_id === shiftId);
    });
    const existingRecons = readTabObjects_('attendance_reconciliation');

    const now = nowIso_();
    const results = [];

    emps.forEach(function (emp) {
      if (shiftId && emp.shift_id && emp.shift_id !== shiftId) return;
      const empGates = gateMovs.filter(function (g) { return g.employee_id === emp.employee_id; });
      const empRcs = rollCalls.filter(function (r) { return r.employee_id === emp.employee_id; });
      if (empGates.length === 0 && empRcs.length === 0) return;

      let gateFirstIn = '';
      let gateLastOut = '';
      let hasOpen = false;
      empGates.forEach(function (g) {
        if (!gateFirstIn || g.entry_time < gateFirstIn) gateFirstIn = g.entry_time;
        if (g.exit_time && (!gateLastOut || g.exit_time > gateLastOut)) gateLastOut = g.exit_time;
        if (g.exit_status === 'OPEN') hasOpen = true;
      });
      const gateStatus = empGates.length === 0 ? 'NO_GATE_RECORD' : (hasOpen ? 'OPEN_ENTRY' : 'IN_OUT_COMPLETE');
      const rcStatus = empRcs.length > 0 ? empRcs[empRcs.length - 1].roll_status : 'MISSING';

      let reconStatus = 'MATCHED';
      let discType = '';
      if (empGates.length > 0 && (rcStatus === 'MISSING' || rcStatus === 'ABSENT')) {
        reconStatus = 'DISCREPANCY';
        discType = 'GATE_ONLY';
      } else if (empGates.length === 0 && rcStatus === 'PRESENT') {
        reconStatus = 'DISCREPANCY';
        discType = 'ROLLCALL_ONLY';
      } else if (empGates.length > 1) {
        reconStatus = 'DISCREPANCY';
        discType = 'DUPLICATE_GATE';
      }

      const prev = existingRecons.find(function (ar) {
        return ar.employee_id === emp.employee_id && String(ar.work_date).slice(0, 10) === workDate;
      });

      if (prev) {
        if (prev.reconciliation_status === 'VERIFIED_CORRECTED') {
          results.push(stripInternalRowMeta_(prev));
          return;
        }
        const upd = updateTabObject_('attendance_reconciliation', 'recon_id', prev.recon_id, {
          shift_id: shiftId || emp.shift_id || '',
          gate_first_in: gateFirstIn,
          gate_last_out: gateLastOut,
          gate_status: gateStatus,
          roll_call_status: rcStatus,
          reconciliation_status: reconStatus,
          discrepancy_type: discType,
          updated_at: now
        });
        results.push(upd);
      } else {
        const rec = {
          recon_id: nextId('ATT', true),
          work_date: workDate,
          employee_id: emp.employee_id,
          shift_id: shiftId || emp.shift_id || '',
          gate_first_in: gateFirstIn,
          gate_last_out: gateLastOut,
          gate_status: gateStatus,
          roll_call_status: rcStatus,
          reconciliation_status: reconStatus,
          discrepancy_type: discType,
          correction_reason: '',
          verified_by: '',
          verified_at: '',
          updated_at: now
        };
        insertTabObject_('attendance_reconciliation', rec);
        results.push(rec);
      }
    });

    logAudit_({
      actor: user, portal: 'HR', action: 'ATTENDANCE_RECONCILED',
      entityType: 'attendance_reconciliation', entityId: workDate,
      newSummary: { count: results.length, discrepancies: results.filter(function (r) { return r.reconciliation_status === 'DISCREPANCY'; }).length },
      hasLock: true
    });
    return { work_date: workDate, rows: results };
  } finally {
    lock.releaseLock();
  }
}

function listAttendanceRecon_(user, payload) {
  assertAuthorized_(user, 'attendance_reconciliation', 'READ');
  const p = payload || {};
  return queryTab_('attendance_reconciliation', {
    page: p.page, pageSize: p.pageSize, search: p.search,
    dateCol: 'work_date', dateFrom: p.dateFrom, dateTo: p.dateTo,
    filterFn: function (r) {
      if (p.status && r.reconciliation_status !== p.status) return false;
      return true;
    }
  });
}

function resolveAttendanceException_(user, payload) {
  assertAuthorized_(user, 'attendance_reconciliation', 'UPDATE');
  const p = payload || {};
  const reconId = String(p.recon_id || '').trim();
  const reason = String(p.correction_reason || '').trim();
  if (!reason) {
    throw makeApiError_('REASON_REQUIRED', 'Correction reason is mandatory.', { correction_reason: 'Mandatory reason' });
  }
  const prev = findTabObject_('attendance_reconciliation', 'recon_id', reconId);
  if (!prev) throw makeApiError_('NOT_FOUND', 'Reconciliation record not found.');

  const now = nowIso_();
  const updated = updateTabObject_('attendance_reconciliation', 'recon_id', reconId, {
    reconciliation_status: 'VERIFIED_CORRECTED',
    correction_reason: reason,
    verified_by: user.email,
    verified_at: now,
    updated_at: now
  });
  logAudit_({
    actor: user, portal: 'HR', action: 'ATTENDANCE_CORRECTED',
    entityType: 'attendance_reconciliation', entityId: reconId,
    oldSummary: { status: prev.reconciliation_status, discrepancy: prev.discrepancy_type },
    newSummary: { status: 'VERIFIED_CORRECTED', reason: reason }
  });
  return { record: updated };
}

function saveQualification_(user, payload) {
  assertAuthorized_(user, 'certifications', 'CREATE');
  return saveCertificationCore_(user, payload, 'HR');
}
