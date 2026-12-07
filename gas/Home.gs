/**
 * Home.gs
 * Operations Home KPIs, My Workspace queues, and Global Search (role-scoped).
 */

function getOperationsHome_(user, payload) {
  const kpis = {};
  const attention = [];

  if (hasPermission_(user, 'employees', 'READ')) {
    const emps = readTabObjects_('employees');
    const activeEmps = emps.filter(function (e) { return e.status === 'ACTIVE'; });
    kpis.activeManpower = activeEmps.length;

    const expiringEmps = activeEmps.filter(function (e) {
      return e.induction_status === 'EXPIRING_SOON' || e.induction_status === 'EXPIRED' ||
        e.qualification_status === 'EXPIRING_SOON' || e.qualification_status === 'EXPIRED';
    });
    kpis.expiringCredentials = expiringEmps.length;
    expiringEmps.slice(0, 10).forEach(function (e) {
      attention.push({
        type: 'EXPIRING_CREDENTIAL',
        portal: 'HR',
        id: e.employee_id,
        title: e.full_name + ' (' + e.employee_code + ')',
        detail: 'Induction: ' + e.induction_status + ' | Qual: ' + e.qualification_status,
        status: e.induction_status === 'EXPIRED' ? 'EXPIRED' : 'WARNING'
      });
    });
  }

  if (hasPermission_(user, 'gate_movements', 'READ')) {
    const gateRows = readTabObjects_('gate_movements');
    const openMovs = gateRows.filter(function (g) { return g.exit_status === 'OPEN'; });
    kpis.openGateMovements = openMovs.length;
    kpis.insideSiteNow = openMovs.filter(function (g) { return g.movement_type === 'EMP_ENTRY' || g.movement_type === 'VISITOR_ENTRY'; }).length;
    kpis.receiptsAwaitingVerification = getAwaitingGateDeliveriesInternal_().length;
  }

  if (hasPermission_(user, 'store_items', 'READ')) {
    const items = readTabObjects_('store_items').filter(function (i) { return i.status === 'ACTIVE'; });
    const lowStock = items.filter(function (i) { return isTrue_(i.low_stock_flag) || Number(i.current_qty) <= Number(i.minimum_level); });
    kpis.lowStockItems = lowStock.length;
    lowStock.slice(0, 10).forEach(function (i) {
      attention.push({
        type: 'LOW_STOCK',
        portal: 'STORES',
        id: i.item_id,
        title: i.item_name + ' (' + i.item_code + ')',
        detail: 'Balance: ' + i.current_qty + ' ' + i.unit + ' (Min: ' + i.minimum_level + ')',
        status: 'WARNING'
      });
    });
  }

  if (hasPermission_(user, 'custody_movements', 'READ')) {
    const custodies = readTabObjects_('custody_movements');
    const today = todayIso_();
    const issued = custodies.filter(function (c) { return c.status === 'ISSUED_OUT' || c.status === 'OVERDUE'; });
    const overdue = issued.filter(function (c) {
      return c.status === 'OVERDUE' || (c.expected_return_date && String(c.expected_return_date).slice(0, 10) < today);
    });
    kpis.issuedEquipment = issued.length;
    kpis.overdueReturns = overdue.length;
    overdue.slice(0, 10).forEach(function (c) {
      attention.push({
        type: 'OVERDUE_RETURN',
        portal: 'EQUIPMENT',
        id: c.custody_id,
        title: c.asset_id + ' — ' + c.custodian_name,
        detail: 'Expected return: ' + c.expected_return_date,
        status: 'OVERDUE'
      });
    });
  }

  if (hasPermission_(user, 'client_permits', 'READ')) {
    const permits = readTabObjects_('client_permits');
    kpis.activeClientPermits = permits.filter(function (p) { return p.validity_status === 'VALID_REFERENCE' || p.validity_status === 'EXPIRING_SOON'; }).length;
    const hseAlerts = permits.filter(function (p) { return p.validity_status === 'EXPIRING_SOON' || p.validity_status === 'EXPIRED'; });
    kpis.hseAttention = hseAlerts.length;
    hseAlerts.slice(0, 10).forEach(function (p) {
      attention.push({
        type: 'PERMIT_VALIDITY',
        portal: 'HSE',
        id: p.permit_id,
        title: p.client_permit_no + ' (' + p.permit_type + ')',
        detail: 'Valid to: ' + p.valid_to,
        status: p.validity_status === 'EXPIRED' ? 'EXPIRED' : 'WARNING'
      });
    });
  }

  if (hasPermission_(user, 'sync_queue', 'READ')) {
    const syncConflicts = readTabObjects_('sync_queue').filter(function (s) { return s.status === 'CONFLICT' || s.status === 'FAILED'; });
    kpis.syncAlerts = syncConflicts.length;
  }

  if (user.role_code === 'MGMT') {
    logAudit_({
      actor: user,
      portal: 'HOME',
      action: 'MGMT_CROSS_PORTAL_VIEW',
      entityType: 'home',
      entityId: 'OPERATIONS_HOME'
    });
  }

  return { kpis: kpis, attentionQueue: attention };
}

function getMyWorkspace_(user, payload) {
  const pendingApprovals = listPendingApprovals_(user, {}).rows || [];
  const overdueItems = [];
  const syncAlerts = [];

  if (hasPermission_(user, 'custody_movements', 'READ')) {
    const today = todayIso_();
    readTabObjects_('custody_movements').forEach(function (c) {
      if ((c.status === 'ISSUED_OUT' || c.status === 'OVERDUE') && c.expected_return_date && String(c.expected_return_date).slice(0, 10) < today) {
        overdueItems.push(stripInternalRowMeta_(c));
      }
    });
  }

  if (hasPermission_(user, 'sync_queue', 'READ')) {
    readTabObjects_('sync_queue').forEach(function (s) {
      if ((s.status === 'CONFLICT' || s.status === 'FAILED') && (user.role_code === 'ADMIN' || user.role_code === 'MGMT' || s.gate_user_email === user.email)) {
        syncAlerts.push(stripInternalRowMeta_(s));
      }
    });
  }

  return {
    pendingApprovals: pendingApprovals,
    overdueItems: overdueItems,
    syncAlerts: syncAlerts
  };
}

function globalSearch_(user, payload) {
  const q = String((payload && payload.query) || '').trim().toLowerCase();
  if (q.length < 2) {
    throw makeApiError_('VALIDATION_ERROR', 'Search query must be at least 2 characters.');
  }
  const results = [];
  const addMatches = function (tab, resource, portal, idCol, labelFn) {
    if (!hasPermission_(user, resource, 'READ') && !(resource === 'employees' && hasPermission_(user, 'employees', 'READ_CLEARANCE'))) return;
    readTabObjects_(tab).forEach(function (row) {
      if (results.length >= 30) return;
      const hay = JSON.stringify(row).toLowerCase();
      if (hay.indexOf(q) !== -1) {
        results.push({ portal: portal, entityType: tab, id: row[idCol], label: labelFn(row) });
      }
    });
  };

  addMatches('employees', 'employees', 'HR', 'employee_id', function (r) { return r.employee_id + ' — ' + r.full_name + ' (' + r.employee_code + ')'; });
  addMatches('gate_movements', 'gate_movements', 'GATE', 'gate_id', function (r) { return r.gate_id + ' — ' + r.person_name + ' [' + r.movement_type + ']'; });
  addMatches('gate_passes', 'gate_passes', 'STORES', 'pass_id', function (r) { return r.pass_id + ' — ' + r.item_summary + ' (' + r.status + ')'; });
  addMatches('store_items', 'store_items', 'STORES', 'item_id', function (r) { return r.item_id + ' — ' + r.item_name + ' [' + r.item_code + ']'; });
  addMatches('tools', 'tools', 'EQUIPMENT', 'asset_id', function (r) { return r.asset_id + ' — ' + r.description; });
  addMatches('equipment', 'equipment', 'EQUIPMENT', 'asset_id', function (r) { return r.asset_id + ' — ' + r.description; });
  addMatches('client_permits', 'client_permits', 'HSE', 'permit_id', function (r) { return r.permit_id + ' — ' + r.client_permit_no + ' (' + r.permit_type + ')'; });

  return { results: results };
}

function todayIso_() {
  return Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
}
