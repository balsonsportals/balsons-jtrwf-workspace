/**
 * Stores.gs
 * Portal 3: Consumable item master, Gate delivery receipts, atomic stock transactions, discrepancies, outward passes.
 */

function listStoreItems_(user, payload) {
  assertAuthorized_(user, 'store_items', 'READ');
  const p = payload || {};
  return queryTab_('store_items', {
    page: p.page, pageSize: p.pageSize, search: p.search,
    filterFn: function (r) {
      if (p.lowStockOnly && !isTrue_(r.low_stock_flag)) return false;
      if (p.category && r.category !== p.category) return false;
      return r.status !== 'ARCHIVED';
    }
  });
}

function saveItemMaster_(user, payload) {
  const p = payload || {};
  const isUpdate = Boolean(p.item_id);
  assertAuthorized_(user, 'store_items', isUpdate ? 'UPDATE' : 'CREATE');

  const code = String(p.item_code || '').trim().toUpperCase();
  const name = String(p.item_name || '').trim();
  const cat = String(p.category || '').trim();
  const unit = String(p.unit || '').trim();
  const loc = String(p.location || '').trim();
  const minLevel = Number(p.minimum_level !== undefined ? p.minimum_level : 0);

  if (!code || !name || !cat || !unit || !loc || isNaN(minLevel) || minLevel < 0) {
    throw makeApiError_('VALIDATION_ERROR', 'Item code, name, category, unit, location, and non-negative minimum level are required.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy saving store item.');

  try {
    const existing = readTabObjects_('store_items');
    if (existing.some(function (it) { return String(it.item_code).toUpperCase() === code && it.item_id !== p.item_id; })) {
      throw makeApiError_('DUPLICATE_ITEM_CODE', 'Item code already exists: ' + code, { item_code: 'Duplicate code' });
    }
    const now = nowIso_();

    if (isUpdate) {
      const prev = findTabObject_('store_items', 'item_id', p.item_id);
      if (!prev) throw makeApiError_('NOT_FOUND', 'Store item not found.');
      const curQty = Number(prev.current_qty || 0);
      const updated = updateTabObject_('store_items', 'item_id', p.item_id, {
        item_code: code,
        item_name: name,
        category: cat,
        description: String(p.description || ''),
        unit: unit,
        minimum_level: minLevel,
        low_stock_flag: curQty <= minLevel,
        location: loc,
        updated_by: user.email,
        updated_at: now
      });
      logAudit_({
        actor: user, portal: 'STORES', action: 'STORE_ITEM_UPDATED',
        entityType: 'store_items', entityId: p.item_id,
        oldSummary: { item_code: prev.item_code, min: prev.minimum_level },
        newSummary: { item_code: code, min: minLevel }, hasLock: true
      });
      return { item: updated };
    }

    const itemId = nextId('STK', true);
    const rec = {
      item_id: itemId,
      project_code: 'JTRWF',
      item_code: code,
      item_name: name,
      category: cat,
      description: String(p.description || ''),
      unit: unit,
      current_qty: 0,
      minimum_level: minLevel,
      low_stock_flag: minLevel >= 0 ? (0 <= minLevel) : false,
      location: loc,
      status: 'ACTIVE',
      created_by: user.email,
      created_at: now,
      updated_by: user.email,
      updated_at: now
    };
    insertTabObject_('store_items', rec);
    logAudit_({
      actor: user, portal: 'STORES', action: 'STORE_ITEM_CREATED',
      entityType: 'store_items', entityId: itemId,
      newSummary: { item_code: code, item_name: name }, hasLock: true
    });
    return { item: rec };
  } finally {
    lock.releaseLock();
  }
}

function getAwaitingGateDeliveriesInternal_() {
  const gateDeliveries = readTabObjects_('gate_movements').filter(function (g) {
    return g.movement_type === 'MATERIAL_INWARD';
  });
  const postedGateIds = {};
  readTabObjects_('stock_transactions').forEach(function (tx) {
    if (tx.tx_type === 'RECEIPT' && tx.gate_id && tx.status === 'POSTED') {
      postedGateIds[tx.gate_id] = true;
    }
  });
  return gateDeliveries.filter(function (g) { return !postedGateIds[g.gate_id]; }).map(stripInternalRowMeta_);
}

function listAwaitingGateDeliveries_(user, payload) {
  assertAuthorized_(user, 'stock_transactions', 'READ');
  return { rows: getAwaitingGateDeliveriesInternal_() };
}

function postReceipt_(user, payload) {
  assertAuthorized_(user, 'stock_transactions', 'CREATE');
  const p = payload || {};
  const gateId = String(p.gate_id || '').trim();
  const itemId = String(p.item_id || '').trim();
  const challanQty = Number(p.challan_qty !== undefined ? p.challan_qty : p.ordered_or_challan_qty);
  const acceptedQty = Number(p.accepted_qty || 0);
  const rejectedQty = Number(p.rejected_qty || 0);

  if (!gateId || !itemId || isNaN(acceptedQty) || isNaN(rejectedQty) || acceptedQty < 0 || rejectedQty < 0 || (acceptedQty + rejectedQty) <= 0) {
    throw makeApiError_('VALIDATION_ERROR', 'Valid Gate reference, item, and non-negative accepted/rejected quantities (>0 total) are required.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy posting receipt.');

  try {
    const gateMov = findTabObject_('gate_movements', 'gate_id', gateId);
    if (!gateMov || gateMov.movement_type !== 'MATERIAL_INWARD') {
      throw makeApiError_('GATE_REF_NOT_FOUND', 'Valid MATERIAL_INWARD Gate record not found: ' + gateId);
    }
    const item = findTabObject_('store_items', 'item_id', itemId);
    if (!item) throw makeApiError_('NOT_FOUND', 'Store item not found: ' + itemId);

    const prevBalance = Number(item.current_qty || 0);
    const newBalance = prevBalance + acceptedQty;
    const now = nowIso_();
    const txId = nextId('TX', true);

    const tx = {
      tx_id: txId,
      project_code: 'JTRWF',
      tx_type: 'RECEIPT',
      item_id: item.item_id,
      item_code: item.item_code,
      gate_id: gateId,
      delivery_ref: String(p.delivery_ref || gateMov.delivery_ref || ''),
      supplier: String(p.supplier || gateMov.company_or_dept || ''),
      tx_date: now,
      ordered_or_challan_qty: isNaN(challanQty) ? (acceptedQty + rejectedQty) : challanQty,
      accepted_qty: acceptedQty,
      rejected_qty: rejectedQty,
      qty_delta: acceptedQty,
      balance_after: newBalance,
      issued_to_employee_id: '',
      reason_or_remarks: String(p.remarks || ''),
      pass_id: '',
      status: 'POSTED',
      created_by: user.email,
      created_at: now
    };
    insertTabObject_('stock_transactions', tx);

    const updatedItem = updateTabObject_('store_items', 'item_id', item.item_id, {
      current_qty: newBalance,
      low_stock_flag: newBalance <= Number(item.minimum_level || 0),
      updated_by: user.email,
      updated_at: now
    });

    let discrepancy = null;
    const expected = tx.ordered_or_challan_qty;
    if (rejectedQty > 0 || acceptedQty < expected) {
      if (!String(p.remarks || '').trim()) {
        // Still record discrepancy using default note or require reason when rejected
      }
      const discId = nextId('DISC', true);
      discrepancy = {
        discrepancy_id: discId,
        tx_id: txId,
        gate_id: gateId,
        item_id: item.item_id,
        supplier: tx.supplier,
        challan_qty: expected,
        accepted_qty: acceptedQty,
        rejected_qty: rejectedQty,
        discrepancy_type: String(p.discrepancy_type || (rejectedQty > 0 ? 'DAMAGED' : 'SHORTAGE')).toUpperCase(),
        status: 'OPEN',
        resolution_notes: '',
        created_by: user.email,
        created_at: now,
        updated_by: user.email,
        updated_at: now
      };
      insertTabObject_('delivery_discrepancies', discrepancy);
      logAudit_({
        actor: user, portal: 'STORES', action: 'DELIVERY_DISCREPANCY_LOGGED',
        entityType: 'delivery_discrepancies', entityId: discId,
        newSummary: { tx_id: txId, gate_id: gateId, rejected_qty: rejectedQty }, hasLock: true
      });
    }

    logAudit_({
      actor: user, portal: 'STORES', action: 'STOCK_RECEIPT_POSTED',
      entityType: 'stock_transactions', entityId: txId,
      oldSummary: { balance: prevBalance },
      newSummary: { accepted_qty: acceptedQty, rejected_qty: rejectedQty, balance_after: newBalance, gate_id: gateId },
      hasLock: true
    });

    return { tx: tx, item: updatedItem, discrepancy: discrepancy };
  } finally {
    lock.releaseLock();
  }
}

function postStockTransaction_(user, payload) {
  const p = payload || {};
  const txType = String(p.tx_type || '').toUpperCase();
  const itemId = String(p.item_id || '').trim();
  const qty = Number(p.qty || 0);
  const reason = String(p.reason_or_remarks || '').trim();

  if (['OPENING', 'ISSUE', 'RETURN', 'ADJUSTMENT_POS', 'ADJUSTMENT_NEG'].indexOf(txType) === -1) {
    throw makeApiError_('VALIDATION_ERROR', 'Unsupported stock transaction type: ' + txType);
  }
  if (!itemId || isNaN(qty) || qty <= 0) {
    throw makeApiError_('VALIDATION_ERROR', 'Valid item and positive quantity are required.');
  }
  if ((txType === 'ADJUSTMENT_POS' || txType === 'ADJUSTMENT_NEG') && !reason) {
    throw makeApiError_('REASON_REQUIRED', 'Adjustment reason is mandatory.', { reason_or_remarks: 'Mandatory reason' });
  }
  if (txType === 'ADJUSTMENT_NEG') {
    assertAuthorized_(user, 'stock_transactions', 'ADJUST_CONTROLLED');
  } else {
    assertAuthorized_(user, 'stock_transactions', 'CREATE');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy updating stock.');

  try {
    const item = findTabObject_('store_items', 'item_id', itemId);
    if (!item) throw makeApiError_('NOT_FOUND', 'Store item not found.');

    const prevBalance = Number(item.current_qty || 0);
    const isDebit = txType === 'ISSUE' || txType === 'ADJUSTMENT_NEG';
    const delta = isDebit ? -qty : qty;
    const newBalance = prevBalance + delta;

    if (newBalance < 0) {
      throw makeApiError_('INSUFFICIENT_STOCK', 'Insufficient stock for ' + item.item_code + ' (available: ' + prevBalance + ', requested: ' + qty + ').');
    }

    const now = nowIso_();
    const txId = nextId('TX', true);
    const tx = {
      tx_id: txId,
      project_code: 'JTRWF',
      tx_type: txType,
      item_id: item.item_id,
      item_code: item.item_code,
      gate_id: '',
      delivery_ref: '',
      supplier: '',
      tx_date: now,
      ordered_or_challan_qty: qty,
      accepted_qty: isDebit ? 0 : qty,
      rejected_qty: 0,
      qty_delta: delta,
      balance_after: newBalance,
      issued_to_employee_id: String(p.issued_to_employee_id || ''),
      reason_or_remarks: reason,
      pass_id: '',
      status: 'POSTED',
      created_by: user.email,
      created_at: now
    };
    insertTabObject_('stock_transactions', tx);

    const updatedItem = updateTabObject_('store_items', 'item_id', item.item_id, {
      current_qty: newBalance,
      low_stock_flag: newBalance <= Number(item.minimum_level || 0),
      updated_by: user.email,
      updated_at: now
    });

    const auditMap = {
      OPENING: 'STOCK_OPENING_POSTED',
      ISSUE: 'STOCK_ISSUED',
      RETURN: 'STOCK_RETURNED',
      ADJUSTMENT_POS: 'STOCK_ADJUSTED',
      ADJUSTMENT_NEG: 'STOCK_ADJUSTED'
    };
    logAudit_({
      actor: user, portal: 'STORES', action: auditMap[txType],
      entityType: 'stock_transactions', entityId: txId,
      oldSummary: { balance: prevBalance },
      newSummary: { tx_type: txType, qty_delta: delta, balance_after: newBalance, reason: reason },
      hasLock: true
    });
    return { tx: tx, item: updatedItem };
  } finally {
    lock.releaseLock();
  }
}

function listStockTransactions_(user, payload) {
  assertAuthorized_(user, 'stock_transactions', 'READ');
  const p = payload || {};
  return queryTab_('stock_transactions', {
    page: p.page, pageSize: p.pageSize, search: p.search,
    dateCol: 'tx_date', dateFrom: p.dateFrom, dateTo: p.dateTo,
    filterFn: function (r) {
      if (p.txType && r.tx_type !== p.txType) return false;
      if (p.itemId && r.item_id !== p.itemId) return false;
      return true;
    }
  });
}

function listDiscrepancies_(user, payload) {
  assertAuthorized_(user, 'delivery_discrepancies', 'READ');
  const p = payload || {};
  return queryTab_('delivery_discrepancies', {
    page: p.page, pageSize: p.pageSize, search: p.search,
    filterFn: function (r) { return !p.status || r.status === p.status; }
  });
}

function resolveDiscrepancy_(user, payload) {
  assertAuthorized_(user, 'delivery_discrepancies', 'UPDATE');
  const p = payload || {};
  const notes = String(p.resolution_notes || '').trim();
  if (!notes) throw makeApiError_('REASON_REQUIRED', 'Resolution notes are required.');
  const updated = updateTabObject_('delivery_discrepancies', 'discrepancy_id', p.discrepancy_id, {
    status: 'RESOLVED', resolution_notes: notes, updated_by: user.email, updated_at: nowIso_()
  });
  logAudit_({
    actor: user, portal: 'STORES', action: 'DELIVERY_DISCREPANCY_RESOLVED',
    entityType: 'delivery_discrepancies', entityId: p.discrepancy_id, newSummary: { notes: notes }
  });
  return { discrepancy: updated };
}

function createStoresOutwardPass_(user, payload) {
  assertAuthorized_(user, 'gate_passes', 'CREATE');
  const p = payload || {};
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy creating outward pass.');

  try {
    return createOutwardPassCore_(user, {
      pass_type: 'MATERIAL',
      pass_category: p.pass_category || 'ROUTINE_OUTWARD',
      source_ref_id: p.source_ref_id || 'STORES_OUTWARD',
      item_summary: p.item_summary,
      destination: p.destination,
      carrier_or_custodian: p.carrier_or_custodian,
      vehicle_number: p.vehicle_number,
      expected_return_date: p.expected_return_date
    });
  } finally {
    lock.releaseLock();
  }
}

function listGatePasses_(user, payload) {
  assertAuthorized_(user, 'gate_passes', 'READ');
  const p = payload || {};
  return queryTab_('gate_passes', {
    page: p.page, pageSize: p.pageSize, search: p.search,
    filterFn: function (r) {
      if (p.status && r.status !== p.status) return false;
      if (p.passType && r.pass_type !== p.passType) return false;
      return true;
    }
  });
}
