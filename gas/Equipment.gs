/**
 * Equipment.gs
 * Portal 4: Unique Tools (TOOL-JTRWF-*) & Equipment (EQP-JTRWF-*), custody, movements, returns & maintenance.
 */

function listAssets_(user, payload) {
  const p = payload || {};
  const assetClass = String(p.asset_class || 'ALL').toUpperCase();
  let rows = [];
  if (assetClass === 'ALL' || assetClass === 'TOOL') {
    assertAuthorized_(user, 'tools', 'READ');
    rows = rows.concat(readTabObjects_('tools'));
  }
  if (assetClass === 'ALL' || assetClass === 'EQUIPMENT') {
    assertAuthorized_(user, 'equipment', 'READ');
    rows = rows.concat(readTabObjects_('equipment'));
  }
  if (p.status) {
    rows = rows.filter(function (r) { return r.status === p.status; });
  }
  if (p.search) {
    const q = String(p.search).toLowerCase();
    rows = rows.filter(function (r) { return JSON.stringify(r).toLowerCase().indexOf(q) !== -1; });
  }
  rows.reverse();
  const page = Math.max(1, parseInt(p.page || '1', 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(p.pageSize || '25', 10) || 25));
  const start = (page - 1) * pageSize;
  return {
    rows: rows.slice(start, start + pageSize).map(stripInternalRowMeta_),
    total: rows.length,
    page: page,
    pageSize: pageSize
  };
}

function saveAsset_(user, payload) {
  const p = payload || {};
  const assetClass = String(p.asset_class || 'EQUIPMENT').toUpperCase();
  if (['TOOL', 'EQUIPMENT'].indexOf(assetClass) === -1) {
    throw makeApiError_('VALIDATION_ERROR', 'asset_class must be TOOL or EQUIPMENT.');
  }
  const tab = assetClass === 'TOOL' ? 'tools' : 'equipment';
  const isUpdate = Boolean(p.asset_id);
  assertAuthorized_(user, tab, isUpdate ? 'UPDATE' : 'CREATE');

  if (!String(p.category || '').trim() || !String(p.description || '').trim() || !String(p.location || '').trim()) {
    throw makeApiError_('VALIDATION_ERROR', 'Category, description, and location are required.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy saving asset.');

  try {
    const serial = String(p.serial_number || '').trim();
    if (serial) {
      const allAssets = readTabObjects_('tools').concat(readTabObjects_('equipment'));
      if (allAssets.some(function (a) { return String(a.serial_number).trim() === serial && a.asset_id !== p.asset_id; })) {
        throw makeApiError_('DUPLICATE_SERIAL', 'Serial number already registered: ' + serial, { serial_number: 'Duplicate serial' });
      }
    }

    const now = nowIso_();
    if (isUpdate) {
      const prev = findTabObject_(tab, 'asset_id', p.asset_id);
      if (!prev) throw makeApiError_('NOT_FOUND', 'Asset not found: ' + p.asset_id);
      if (['DISPOSED', 'SCRAPPED', 'TRANSFERRED_OUT'].indexOf(prev.status) !== -1) {
        throw makeApiError_('ASSET_RETIRED', 'Retired/disposed asset history cannot be altered or reactivated.');
      }

      const updated = updateTabObject_(tab, 'asset_id', p.asset_id, {
        category: String(p.category).trim(),
        description: String(p.description).trim(),
        manufacturer: String(p.manufacturer || ''),
        model: String(p.model || ''),
        serial_number: serial,
        capacity: String(p.capacity || ''),
        location: String(p.location).trim(),
        condition: String(p.condition || prev.condition || 'GOOD').toUpperCase(),
        maintenance_due_date: String(p.maintenance_due_date || prev.maintenance_due_date || ''),
        photo_attachment_id: String(p.photo_attachment_id || prev.photo_attachment_id || ''),
        updated_by: user.email,
        updated_at: now
      });
      logAudit_({
        actor: user, portal: 'EQUIPMENT', action: 'ASSET_UPDATED',
        entityType: tab, entityId: p.asset_id,
        oldSummary: { location: prev.location, condition: prev.condition },
        newSummary: { location: updated.location, condition: updated.condition }, hasLock: true
      });
      return { asset: updated };
    }

    const assetId = nextId(assetClass === 'TOOL' ? 'TOOL' : 'EQP', true);
    const rec = {
      asset_id: assetId,
      project_code: 'JTRWF',
      asset_class: assetClass,
      category: String(p.category).trim(),
      description: String(p.description).trim(),
      manufacturer: String(p.manufacturer || ''),
      model: String(p.model || ''),
      serial_number: serial,
      capacity: String(p.capacity || ''),
      location: String(p.location).trim(),
      current_custodian_emp_id: '',
      current_custody_id: '',
      condition: String(p.condition || 'GOOD').toUpperCase(),
      status: 'AVAILABLE',
      last_inspection_date: '',
      next_inspection_due: '',
      inspection_status: 'PENDING',
      certification_expiry: '',
      certification_status: 'NONE',
      maintenance_due_date: String(p.maintenance_due_date || ''),
      photo_attachment_id: String(p.photo_attachment_id || ''),
      created_by: user.email,
      created_at: now,
      updated_by: user.email,
      updated_at: now
    };
    insertTabObject_(tab, rec);
    logAudit_({
      actor: user, portal: 'EQUIPMENT',
      action: assetClass === 'TOOL' ? 'TOOL_CREATED' : 'EQUIPMENT_CREATED',
      entityType: tab, entityId: assetId,
      newSummary: { description: rec.description, serial_number: serial }, hasLock: true
    });
    return { asset: rec };
  } finally {
    lock.releaseLock();
  }
}

function createCustodyMovement_(user, payload) {
  assertAuthorized_(user, 'custody_movements', 'CREATE');
  const p = payload || {};
  const assetClass = String(p.asset_class || 'EQUIPMENT').toUpperCase();
  const tab = assetClass === 'TOOL' ? 'tools' : 'equipment';
  const assetId = String(p.asset_id || '').trim();
  const movType = String(p.movement_type || 'INTERNAL_ALLOCATION').toUpperCase();
  const toLocation = String(p.to_location || '').trim();
  const custodianName = String(p.custodian_name || '').trim();

  if (!assetId || !toLocation || !custodianName) {
    throw makeApiError_('VALIDATION_ERROR', 'Asset, destination location, and custodian/recipient are required.');
  }
  if (['INTERNAL_ALLOCATION', 'OUTWARD_TEMP', 'PERMANENT_TRANSFER', 'DISPOSAL', 'SCRAP'].indexOf(movType) === -1) {
    throw makeApiError_('VALIDATION_ERROR', 'Invalid movement type: ' + movType);
  }
  if (movType === 'OUTWARD_TEMP' && !String(p.expected_return_date || '').trim()) {
    throw makeApiError_('VALIDATION_ERROR', 'Expected return date is required for temporary outward movement.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy creating movement.');

  try {
    const asset = findTabObject_(tab, 'asset_id', assetId);
    if (!asset) throw makeApiError_('NOT_FOUND', 'Asset not found: ' + assetId);
    if (['DISPOSED', 'SCRAPPED', 'TRANSFERRED_OUT'].indexOf(asset.status) !== -1) {
      throw makeApiError_('ASSET_RETIRED', 'Retired/disposed assets cannot be moved.');
    }

    // Prevent conflicting active custody
    const activeMovs = readTabObjects_('custody_movements').filter(function (m) {
      return m.asset_id === assetId && ['PENDING_L1', 'PENDING_L2', 'APPROVED', 'ISSUED_OUT', 'OVERDUE'].indexOf(m.status) !== -1;
    });
    if (activeMovs.length > 0 || asset.status === 'ISSUED') {
      throw makeApiError_('CONFLICTING_CUSTODY', 'Asset ' + assetId + ' already has an active custody/movement.');
    }

    const certWarning = asset.certification_status === 'EXPIRED' || asset.inspection_status === 'FAILED' || asset.inspection_status === 'OVERDUE';
    if (certWarning && !p.warning_acknowledged) {
      throw makeApiError_('VALIDATION_ERROR', 'Asset has expired certification or overdue/failed inspection. Acknowledge warning to proceed.');
    }

    const now = nowIso_();
    const custodyId = nextId('MOV', true);

    if (movType === 'INTERNAL_ALLOCATION') {
      const cust = {
        custody_id: custodyId,
        project_code: 'JTRWF',
        asset_class: assetClass,
        asset_id: assetId,
        movement_type: movType,
        from_location: asset.location,
        to_location: toLocation,
        custodian_emp_id: String(p.custodian_emp_id || ''),
        custodian_name: custodianName,
        pass_id: '',
        issue_date: now,
        expected_return_date: String(p.expected_return_date || ''),
        actual_return_date: '',
        return_condition: '',
        status: 'ISSUED_OUT',
        warning_acknowledged: certWarning,
        remarks: String(p.remarks || ''),
        created_by: user.email,
        created_at: now,
        updated_by: user.email,
        updated_at: now
      };
      insertTabObject_('custody_movements', cust);
      updateTabObject_(tab, 'asset_id', assetId, {
        status: 'ISSUED',
        location: toLocation,
        current_custodian_emp_id: cust.custodian_emp_id,
        current_custody_id: custodyId,
        updated_by: user.email,
        updated_at: now
      });
      logAudit_({
        actor: user, portal: 'EQUIPMENT', action: 'CUSTODY_MOVEMENT_CREATED',
        entityType: 'custody_movements', entityId: custodyId,
        newSummary: { asset_id: assetId, movement_type: movType, custodian: custodianName }, hasLock: true
      });
      return { custody: cust, pass: null, approvals: [] };
    }

    // Outward movement -> creates Gate Pass + L1 (and L2 if Permanent/Disposal/Scrap)
    const passCategory = movType === 'OUTWARD_TEMP' ? 'ROUTINE_OUTWARD' : movType;
    const passRes = createOutwardPassCore_(user, {
      pass_type: 'TOOL_EQUIPMENT',
      pass_category: passCategory,
      source_ref_id: custodyId,
      item_summary: asset.asset_id + ' — ' + asset.description,
      destination: toLocation,
      carrier_or_custodian: custodianName,
      vehicle_number: p.vehicle_number || '',
      expected_return_date: p.expected_return_date || ''
    });

    const cust = {
      custody_id: custodyId,
      project_code: 'JTRWF',
      asset_class: assetClass,
      asset_id: assetId,
      movement_type: movType,
      from_location: asset.location,
      to_location: toLocation,
      custodian_emp_id: String(p.custodian_emp_id || ''),
      custodian_name: custodianName,
      pass_id: passRes.pass.pass_id,
      issue_date: now,
      expected_return_date: String(p.expected_return_date || ''),
      actual_return_date: '',
      return_condition: '',
      status: 'PENDING_L1',
      warning_acknowledged: certWarning,
      remarks: String(p.remarks || ''),
      created_by: user.email,
      created_at: now,
      updated_by: user.email,
      updated_at: now
    };
    insertTabObject_('custody_movements', cust);
    updateTabObject_(tab, 'asset_id', assetId, {
      status: 'PENDING_TRANSFER',
      current_custody_id: custodyId,
      updated_by: user.email,
      updated_at: now
    });
    logAudit_({
      actor: user, portal: 'EQUIPMENT', action: 'CUSTODY_MOVEMENT_CREATED',
      entityType: 'custody_movements', entityId: custodyId,
      newSummary: { asset_id: assetId, movement_type: movType, pass_id: passRes.pass.pass_id }, hasLock: true
    });
    return { custody: cust, pass: passRes.pass, approvals: passRes.approvals };
  } finally {
    lock.releaseLock();
  }
}

function listCustodyMovements_(user, payload) {
  assertAuthorized_(user, 'custody_movements', 'READ');
  const p = payload || {};
  return queryTab_('custody_movements', {
    page: p.page, pageSize: p.pageSize, search: p.search,
    filterFn: function (r) {
      if (p.status && r.status !== p.status) return false;
      if (p.assetId && r.asset_id !== p.assetId) return false;
      return true;
    }
  });
}

function returnAsset_(user, payload) {
  assertAuthorized_(user, 'custody_movements', 'UPDATE');
  const p = payload || {};
  const custodyId = String(p.custody_id || '').trim();
  const cond = String(p.return_condition || 'GOOD').toUpperCase();

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy returning asset.');

  try {
    const cust = findTabObject_('custody_movements', 'custody_id', custodyId);
    if (!cust) throw makeApiError_('NOT_FOUND', 'Custody record not found.');
    if (['ISSUED_OUT', 'OVERDUE'].indexOf(cust.status) === -1) {
      throw makeApiError_('NOT_ISSUED', 'Only ISSUED_OUT or OVERDUE custody can be returned.');
    }

    const now = nowIso_();
    const updatedCust = updateTabObject_('custody_movements', 'custody_id', custodyId, {
      actual_return_date: String(p.actual_return_date || now),
      return_condition: cond,
      status: 'RETURNED',
      remarks: p.remarks ? (cust.remarks ? cust.remarks + ' | Return: ' + p.remarks : String(p.remarks)) : cust.remarks,
      updated_by: user.email,
      updated_at: now
    });

    const tab = cust.asset_class === 'TOOL' ? 'tools' : 'equipment';
    const nextAssetStatus = cond === 'DAMAGED' || cond === 'OUT_OF_SERVICE' ? 'IN_MAINTENANCE' : 'AVAILABLE';
    const updatedAsset = updateTabObject_(tab, 'asset_id', cust.asset_id, {
      status: nextAssetStatus,
      condition: cond,
      location: String(p.return_location || cust.from_location || 'Main Store'),
      current_custodian_emp_id: '',
      current_custody_id: '',
      updated_by: user.email,
      updated_at: now
    });

    if (cust.pass_id) {
      updateTabObject_('gate_passes', 'pass_id', cust.pass_id, {
        status: 'RETURNED', updated_by: user.email, updated_at: now
      });
    }

    logAudit_({
      actor: user, portal: 'EQUIPMENT', action: 'CUSTODY_RETURNED',
      entityType: 'custody_movements', entityId: custodyId,
      newSummary: { asset_id: cust.asset_id, return_condition: cond }, hasLock: true
    });
    return { custody: updatedCust, asset: updatedAsset };
  } finally {
    lock.releaseLock();
  }
}

function logMaintenance_(user, payload) {
  const p = payload || {};
  const assetClass = String(p.asset_class || 'EQUIPMENT').toUpperCase();
  const tab = assetClass === 'TOOL' ? 'tools' : 'equipment';
  assertAuthorized_(user, tab, 'UPDATE');
  const prev = findTabObject_(tab, 'asset_id', p.asset_id);
  if (!prev) throw makeApiError_('NOT_FOUND', 'Asset not found.');
  const updated = updateTabObject_(tab, 'asset_id', p.asset_id, {
    maintenance_due_date: String(p.maintenance_due_date || ''),
    condition: String(p.condition || prev.condition),
    status: String(p.status || prev.status),
    updated_by: user.email,
    updated_at: nowIso_()
  });
  logAudit_({
    actor: user, portal: 'EQUIPMENT', action: 'MAINTENANCE_LOGGED',
    entityType: tab, entityId: p.asset_id,
    newSummary: { maintenance_due_date: updated.maintenance_due_date, status: updated.status }
  });
  return { asset: updated };
}
