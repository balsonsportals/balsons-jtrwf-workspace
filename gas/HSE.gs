/**
 * HSE.gs
 * Portal 5: Employee induction/training, tool/equipment inspections & certifications, client-issued permit references.
 */

function computeValidityStatus_(expiryDateStr) {
  if (!expiryDateStr) return 'VALID';
  const exp = String(expiryDateStr).slice(0, 10);
  const today = todayIso_();
  if (exp < today) return 'EXPIRED';
  const warnDays = 14;
  const warnDate = Utilities.formatDate(new Date(Date.now() + warnDays * 86400000), 'Asia/Kolkata', 'yyyy-MM-dd');
  if (exp <= warnDate) return 'EXPIRING_SOON';
  return 'VALID';
}

function listHseRecords_(user, payload) {
  assertAuthorized_(user, 'hse_records', 'READ');
  const p = payload || {};
  return queryTab_('hse_records', {
    page: p.page, pageSize: p.pageSize, search: p.search,
    filterFn: function (r) {
      if (isTrue_(r.is_sensitive) && ['HSE', 'ADMIN', 'MGMT'].indexOf(user.role_code) === -1) return false;
      if (p.recordType && r.record_type !== p.recordType) return false;
      return true;
    }
  });
}

function saveEmployeeHseRecord_(user, payload) {
  assertAuthorized_(user, 'hse_records', 'CREATE');
  const p = payload || {};
  const empId = String(p.employee_id || '').trim();
  const recType = String(p.record_type || 'INDUCTION').toUpperCase();
  const recDate = String(p.record_date || todayIso_()).slice(0, 10);
  const validUntil = String(p.valid_until || '').slice(0, 10);

  if (!empId) throw makeApiError_('LINKED_ENTITY_REQUIRED', 'Valid Employee ID is required.');
  if (validUntil && validUntil < recDate) {
    throw makeApiError_('INVALID_DATE_RANGE', 'Validity expiry date cannot be before record date.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy saving HSE record.');

  try {
    const emp = findTabObject_('employees', 'employee_id', empId);
    if (!emp) throw makeApiError_('EMPLOYEE_NOT_FOUND', 'Employee not found: ' + empId);

    const status = validUntil ? computeValidityStatus_(validUntil) : 'VALID';
    const now = nowIso_();
    const hseId = nextId('HSE', true);

    const rec = {
      hse_id: hseId,
      project_code: 'JTRWF',
      record_type: recType,
      linked_type: 'EMPLOYEE',
      linked_id: empId,
      record_date: recDate,
      location: String(p.location || emp.deployment_area || ''),
      valid_until: validUntil,
      status: status,
      is_sensitive: Boolean(p.is_sensitive),
      responsible_email: user.email,
      observations: String(p.observations || ''),
      created_by: user.email,
      created_at: now,
      updated_by: user.email,
      updated_at: now
    };
    insertTabObject_('hse_records', rec);

    let cert = null;
    if (recType === 'INDUCTION' || recType === 'TRAINING' || p.cert_name) {
      cert = saveCertificationInternal_(user, {
        target_type: 'EMPLOYEE',
        target_id: empId,
        cert_category: recType === 'INDUCTION' ? 'INDUCTION' : 'SAFETY_TRAINING',
        cert_name: p.cert_name || (recType === 'INDUCTION' ? 'Site Safety Induction' : 'HSE Training'),
        issue_date: recDate,
        expiry_date: validUntil || recDate,
        is_sensitive: Boolean(p.is_sensitive),
        remarks: p.observations || ''
      }, true);
    }

    if (recType === 'INDUCTION') {
      updateTabObject_('employees', 'employee_id', empId, {
        induction_status: status,
        induction_expiry: validUntil,
        next_action: status === 'EXPIRED' ? 'Renew Safety Induction' : '',
        updated_by: user.email,
        updated_at: now
      });
    }

    logAudit_({
      actor: user, portal: 'HSE', action: 'HSE_EMPLOYEE_RECORD_SAVED',
      entityType: 'hse_records', entityId: hseId,
      newSummary: { employee_id: empId, record_type: recType, status: status }, hasLock: true
    });
    return { hseRecord: rec, cert: cert };
  } finally {
    lock.releaseLock();
  }
}

function listInspections_(user, payload) {
  assertAuthorized_(user, 'inspections', 'READ');
  const p = payload || {};
  return queryTab_('inspections', {
    page: p.page, pageSize: p.pageSize, search: p.search,
    filterFn: function (r) {
      if (p.assetId && r.asset_id !== p.assetId) return false;
      return true;
    }
  });
}

function saveAssetInspection_(user, payload) {
  assertAuthorized_(user, 'inspections', 'CREATE');
  const p = payload || {};
  const assetClass = String(p.asset_class || 'EQUIPMENT').toUpperCase();
  const tab = assetClass === 'TOOL' ? 'tools' : 'equipment';
  const assetId = String(p.asset_id || '').trim();
  const inspDate = String(p.inspection_date || todayIso_()).slice(0, 10);
  const nextDue = String(p.next_due_date || '').slice(0, 10);
  const result = String(p.result || 'PASS').toUpperCase();

  if (!assetId || !nextDue || nextDue < inspDate) {
    throw makeApiError_('INVALID_DATE_RANGE', 'Valid asset_id and next_due_date >= inspection_date are required.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy saving inspection.');

  try {
    const asset = findTabObject_(tab, 'asset_id', assetId);
    if (!asset) throw makeApiError_('ASSET_NOT_FOUND', 'Asset not found: ' + assetId);

    const inspStatus = result === 'FAIL' ? 'FAILED' : computeValidityStatus_(nextDue).replace('EXPIRING_SOON', 'DUE_SOON').replace('EXPIRED', 'OVERDUE');
    const now = nowIso_();
    const inspId = nextId('INSP', true);

    const insp = {
      inspection_id: inspId,
      project_code: 'JTRWF',
      asset_class: assetClass,
      asset_id: assetId,
      inspection_type: String(p.inspection_type || 'QUARTERLY_FITNESS'),
      inspection_date: inspDate,
      next_due_date: nextDue,
      result: result,
      inspector_email: user.email,
      observations: String(p.observations || ''),
      status: inspStatus,
      created_by: user.email,
      created_at: now,
      updated_by: user.email,
      updated_at: now
    };
    insertTabObject_('inspections', insp);

    const assetPatch = {
      last_inspection_date: inspDate,
      next_inspection_due: nextDue,
      inspection_status: inspStatus,
      updated_by: user.email,
      updated_at: now
    };

    if (p.cert_expiry) {
      const certExp = String(p.cert_expiry).slice(0, 10);
      const cert = saveCertificationInternal_(user, {
        target_type: assetClass,
        target_id: assetId,
        cert_category: 'FITNESS_CERT',
        cert_name: p.cert_name || 'Asset Fitness Certification',
        cert_number: p.cert_number || '',
        issue_date: inspDate,
        expiry_date: certExp,
        is_sensitive: false,
        remarks: p.observations || ''
      }, true);
      assetPatch.certification_expiry = certExp;
      assetPatch.certification_status = cert.status;
    }

    const updatedAsset = updateTabObject_(tab, 'asset_id', assetId, assetPatch);
    logAudit_({
      actor: user, portal: 'HSE', action: 'ASSET_INSPECTION_RECORDED',
      entityType: 'inspections', entityId: inspId,
      newSummary: { asset_id: assetId, result: result, next_due_date: nextDue }, hasLock: true
    });
    return { inspection: insp, asset: updatedAsset };
  } finally {
    lock.releaseLock();
  }
}

function saveCertificationCore_(user, payload, portal) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy saving certification.');
  try {
    const cert = saveCertificationInternal_(user, payload, true);
    if (cert.target_type === 'EMPLOYEE') {
      updateTabObject_('employees', 'employee_id', cert.target_id, {
        qualification_status: cert.status,
        qualification_expiry: cert.expiry_date,
        updated_by: user.email,
        updated_at: nowIso_()
      });
    }
    return { certification: cert };
  } finally {
    lock.releaseLock();
  }
}

function saveCertificationInternal_(user, payload, hasLock) {
  const p = payload || {};
  const targetType = String(p.target_type || 'EMPLOYEE').toUpperCase();
  const targetId = String(p.target_id || '').trim();
  const issueDate = String(p.issue_date || todayIso_()).slice(0, 10);
  const expiryDate = String(p.expiry_date || '').slice(0, 10);

  if (!targetId || !expiryDate || expiryDate < issueDate) {
    throw makeApiError_('INVALID_DATE_RANGE', 'Valid target_id and expiry_date >= issue_date are required.');
  }

  const targetTab = targetType === 'EMPLOYEE' ? 'employees' : (targetType === 'TOOL' ? 'tools' : 'equipment');
  const keyCol = targetType === 'EMPLOYEE' ? 'employee_id' : 'asset_id';
  if (!findTabObject_(targetTab, keyCol, targetId)) {
    throw makeApiError_('NOT_FOUND', targetType + ' not found: ' + targetId);
  }

  const status = computeValidityStatus_(expiryDate);
  const now = nowIso_();
  const certId = nextId('CERT', hasLock);
  const rec = {
    cert_id: certId,
    project_code: 'JTRWF',
    target_type: targetType,
    target_id: targetId,
    cert_category: String(p.cert_category || 'TRADE_QUAL').toUpperCase(),
    cert_name: String(p.cert_name || 'Credential').trim(),
    cert_number: String(p.cert_number || '').trim(),
    issuing_authority: String(p.issuing_authority || '').trim(),
    issue_date: issueDate,
    expiry_date: expiryDate,
    status: status,
    is_sensitive: Boolean(p.is_sensitive),
    remarks: String(p.remarks || ''),
    created_by: user.email,
    created_at: now,
    updated_by: user.email,
    updated_at: now
  };
  insertTabObject_('certifications', rec);
  logAudit_({
    actor: user, portal: 'HSE', action: 'CERTIFICATION_RECORDED',
    entityType: 'certifications', entityId: certId,
    newSummary: { target_id: targetId, cert_name: rec.cert_name, expiry_date: expiryDate, status: status },
    hasLock: hasLock
  });
  return rec;
}

function listCertifications_(user, payload) {
  assertAuthorized_(user, 'certifications', 'READ');
  const p = payload || {};
  return queryTab_('certifications', {
    page: p.page, pageSize: p.pageSize, search: p.search,
    filterFn: function (r) {
      if (isTrue_(r.is_sensitive) && ['HSE', 'HR', 'ADMIN', 'MGMT'].indexOf(user.role_code) === -1) return false;
      if (p.targetId && r.target_id !== p.targetId) return false;
      return true;
    }
  });
}

function listClientPermits_(user, payload) {
  assertAuthorized_(user, 'client_permits', 'READ');
  const p = payload || {};
  return queryTab_('client_permits', {
    page: p.page, pageSize: p.pageSize, search: p.search,
    filterFn: function (r) {
      if (p.status && r.validity_status !== p.status) return false;
      return true;
    }
  });
}

/**
 * Reference-only client-issued permit register. No BALSONS permit issuance workflow.
 */
function saveClientPermit_(user, payload) {
  const p = payload || {};
  const isUpdate = Boolean(p.permit_id);
  assertAuthorized_(user, 'client_permits', isUpdate ? 'UPDATE' : 'CREATE');

  const clientPermitNo = String(p.client_permit_no || '').trim();
  const clientName = String(p.issuing_client_name || '').trim();
  const permitType = String(p.permit_type || '').trim();
  const location = String(p.work_location || '').trim();
  const validFrom = String(p.valid_from || '').slice(0, 10);
  const validTo = String(p.valid_to || '').slice(0, 10);

  if (!clientPermitNo || !clientName || !permitType || !location || !validFrom || !validTo) {
    throw makeApiError_('VALIDATION_ERROR', 'Client permit number, issuing client, type, location, and validity dates are required.');
  }
  if (validTo < validFrom) {
    throw makeApiError_('INVALID_DATE_RANGE', 'Valid To date cannot be before Valid From date.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy saving client permit reference.');

  try {
    const computed = computeValidityStatus_(validTo);
    const validityStatus = p.validity_status === 'CLOSED'
      ? 'CLOSED'
      : (computed === 'VALID' ? 'VALID_REFERENCE' : computed);
    const now = nowIso_();

    if (isUpdate) {
      const prev = findTabObject_('client_permits', 'permit_id', p.permit_id);
      if (!prev) throw makeApiError_('NOT_FOUND', 'Client permit reference not found.');
      const updated = updateTabObject_('client_permits', 'permit_id', p.permit_id, {
        client_permit_no: clientPermitNo,
        issuing_client_name: clientName,
        permit_type: permitType,
        work_location: location,
        description: String(p.description || ''),
        valid_from: validFrom,
        valid_to: validTo,
        validity_status: validityStatus,
        remarks: String(p.remarks || ''),
        updated_by: user.email,
        updated_at: now
      });
      logAudit_({
        actor: user, portal: 'HSE', action: 'CLIENT_PERMIT_REF_UPDATED',
        entityType: 'client_permits', entityId: p.permit_id,
        oldSummary: { status: prev.validity_status, valid_to: prev.valid_to },
        newSummary: { status: validityStatus, valid_to: validTo }, hasLock: true
      });
      return { permit: updated };
    }

    const permitId = nextId('PERMIT', true);
    const rec = {
      permit_id: permitId,
      project_code: 'JTRWF',
      client_permit_no: clientPermitNo,
      issuing_client_name: clientName,
      permit_type: permitType,
      work_location: location,
      description: String(p.description || ''),
      valid_from: validFrom,
      valid_to: validTo,
      validity_status: validityStatus,
      responsible_hse_email: user.email,
      remarks: String(p.remarks || ''),
      created_by: user.email,
      created_at: now,
      updated_by: user.email,
      updated_at: now
    };
    insertTabObject_('client_permits', rec);
    logAudit_({
      actor: user, portal: 'HSE', action: 'CLIENT_PERMIT_REF_CREATED',
      entityType: 'client_permits', entityId: permitId,
      newSummary: { client_permit_no: clientPermitNo, permit_type: permitType, validity_status: validityStatus },
      hasLock: true
    });
    return { permit: rec };
  } finally {
    lock.releaseLock();
  }
}
