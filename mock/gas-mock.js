/**
 * mock/gas-mock.js
 * Complete local/test simulation of all 29 Google Sheets tabs and apiDispatch(action, payload).
 * Starts empty for all operational registers (matching locked BALSONS JTRWF rule),
 * with synthetic local test user accounts for local development & automated acceptance tests.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'balsons_jtrwf_mock_db_v1';
  const GENERIC_ALIASES = ['admin', 'gate', 'stores', 'hr', 'hse', 'shared', 'info', 'office', 'site', 'team', 'portal', 'portals', 'support'];

  function nowIso() {
    return new Date().toISOString();
  }

  function todayIso() {
    return nowIso().slice(0, 10);
  }

  function createEmptyDb() {
    const now = nowIso();
    const owner = 'balsonsportals@gmail.com';
    const db = {
      sequences: {
        USR: 1, EMP: 0, RC: 0, ATT: 0, GATE: 0, VEH: 0, PASS: 0,
        STK: 0, TX: 0, DISC: 0, TOOL: 0, EQP: 0, MOV: 0, INSP: 0,
        CERT: 0, HSE: 0, PERMIT: 0, APR: 0, ATTCH: 0, AUD: 0,
        SYNC: 0, BKP: 0, HLTH: 0
      },
      passcodes: {
        'USR-JTRWF-0001': 'Balsons@2026'
      },
      tabs: {
        users: [{
          user_id: 'USR-JTRWF-0001',
          email: owner,
          full_name: 'BALSONS System Owner',
          role_code: 'ADMIN',
          department_code: 'ADMIN',
          designation: 'System Administrator',
          is_stores_lead: true,
          is_stores_backup: false,
          is_site_incharge: true,
          status: 'ACTIVE',
          last_login_at: now,
          created_by: owner,
          created_at: now,
          updated_by: owner,
          updated_at: now
        }],
        roles: [
          { role_code: 'ADMIN', role_name: 'Administrator', portal_scope: 'HOME,MY_WORKSPACE,HR,GATE,STORES,EQUIPMENT,HSE,ADMIN', is_active: true },
          { role_code: 'MGMT', role_name: 'Authorized Management', portal_scope: 'HOME,MY_WORKSPACE,HR,GATE,STORES,EQUIPMENT,HSE,ADMIN', is_active: true },
          { role_code: 'HR', role_name: 'HR & Manpower', portal_scope: 'HOME,MY_WORKSPACE,HR', is_active: true },
          { role_code: 'SUPERVISOR', role_name: 'Site Supervisor', portal_scope: 'HOME,MY_WORKSPACE,HR', is_active: true },
          { role_code: 'GATE', role_name: 'Gate Security', portal_scope: 'HOME,MY_WORKSPACE,GATE', is_active: true },
          { role_code: 'STORES', role_name: 'Stores Staff', portal_scope: 'HOME,MY_WORKSPACE,STORES,EQUIPMENT', is_active: true },
          { role_code: 'STORES_LEAD', role_name: 'Stores Lead', portal_scope: 'HOME,MY_WORKSPACE,STORES,EQUIPMENT', is_active: true },
          { role_code: 'SITE_INCHARGE', role_name: 'BALSONS Site In-charge', portal_scope: 'HOME,MY_WORKSPACE,STORES,EQUIPMENT', is_active: true },
          { role_code: 'HSE', role_name: 'HSE Officer', portal_scope: 'HOME,MY_WORKSPACE,HSE,EQUIPMENT', is_active: true }
        ],
        permissions: buildDefaultPermissions(owner, now),
        system_settings: [
          { setting_key: 'PROJECT_CODE', setting_value: 'JTRWF', category: 'GENERAL', description: 'Project code' },
          { setting_key: 'TIMEZONE', setting_value: 'Asia/Kolkata', category: 'GENERAL', description: 'Timezone' },
          { setting_key: 'DATE_FORMAT', setting_value: 'dd-MMM-yyyy HH:mm', category: 'GENERAL', description: 'Date format' },
          { setting_key: 'SESSION_TIMEOUT_MIN', setting_value: '30', category: 'GENERAL', description: 'Timeout' }
        ],
        controlled_lists: [
          { list_id: 'LST-0001', list_type: 'GATE_LOCATION', item_code: 'MAIN_GATE_1', item_label: 'Main Gate 1', sort_order: 1, is_active: true },
          { list_id: 'LST-0002', list_type: 'GATE_LOCATION', item_code: 'MATERIAL_GATE', item_label: 'Material Gate', sort_order: 2, is_active: true },
          { list_id: 'LST-0003', list_type: 'UNIT', item_code: 'NOS', item_label: 'Numbers (NOS)', sort_order: 1, is_active: true },
          { list_id: 'LST-0004', list_type: 'UNIT', item_code: 'KG', item_label: 'Kilograms (KG)', sort_order: 2, is_active: true },
          { list_id: 'LST-0005', list_type: 'UNIT', item_code: 'MTR', item_label: 'Meters (MTR)', sort_order: 3, is_active: true },
          { list_id: 'LST-0006', list_type: 'STORE_CATEGORY', item_code: 'PPE', item_label: 'PPE & Safety Gear', sort_order: 1, is_active: true },
          { list_id: 'LST-0007', list_type: 'STORE_CATEGORY', item_code: 'CONSUMABLE', item_label: 'Site Consumables', sort_order: 2, is_active: true },
          { list_id: 'LST-0008', list_type: 'STORE_LOCATION', item_code: 'MAIN_STORE', item_label: 'Main Site Store', sort_order: 1, is_active: true },
          { list_id: 'LST-0009', list_type: 'ASSET_CATEGORY', item_code: 'POWER_TOOL', item_label: 'Power Tools', sort_order: 1, is_active: true },
          { list_id: 'LST-0010', list_type: 'ASSET_CATEGORY', item_code: 'HEAVY_EQUIP', item_label: 'Heavy Equipment', sort_order: 2, is_active: true },
          { list_id: 'LST-0011', list_type: 'PERMIT_TYPE', item_code: 'HOT_WORK', item_label: 'Hot Work Permit', sort_order: 1, is_active: true },
          { list_id: 'LST-0012', list_type: 'PERMIT_TYPE', item_code: 'WORK_AT_HEIGHT', item_label: 'Work at Height Permit', sort_order: 2, is_active: true },
          { list_id: 'LST-0013', list_type: 'INDUCTION_TYPE', item_code: 'SITE_SAFETY_INDUCTION', item_label: 'JTRWF Site Safety Induction', sort_order: 1, is_active: true },
          { list_id: 'LST-0014', list_type: 'INSPECTION_TYPE', item_code: 'QUARTERLY_FITNESS', item_label: 'Quarterly Equipment Fitness', sort_order: 1, is_active: true },
          { list_id: 'LST-0015', list_type: 'DESIGNATION', item_code: 'SITE_ENGINEER', item_label: 'Site Engineer', sort_order: 1, is_active: true },
          { list_id: 'LST-0016', list_type: 'DESIGNATION', item_code: 'TECHNICIAN', item_label: 'Technician', sort_order: 2, is_active: true },
          { list_id: 'LST-0017', list_type: 'TRADE', item_code: 'CIVIL', item_label: 'Civil', sort_order: 1, is_active: true },
          { list_id: 'LST-0018', list_type: 'TRADE', item_code: 'MECHANICAL', item_label: 'Mechanical', sort_order: 2, is_active: true }
        ],
        departments: [
          { department_id: 'DEPT-0001', department_code: 'ADMIN', department_name: 'Administration', is_active: true },
          { department_id: 'DEPT-0002', department_code: 'MGMT', department_name: 'Management', is_active: true },
          { department_id: 'DEPT-0003', department_code: 'HR', department_name: 'HR & Manpower', is_active: true },
          { department_id: 'DEPT-0004', department_code: 'GATE', department_name: 'Gate Security', is_active: true },
          { department_id: 'DEPT-0005', department_code: 'STORES', department_name: 'Stores & Equipment', is_active: true },
          { department_id: 'DEPT-0006', department_code: 'HSE', department_name: 'Health, Safety & Environment', is_active: true }
        ],
        shifts: [],
        employees: [],
        roll_call_records: [],
        attendance_reconciliation: [],
        gate_movements: [],
        vehicles: [],
        gate_passes: [],
        store_items: [],
        stock_transactions: [],
        delivery_discrepancies: [],
        tools: [],
        equipment: [],
        custody_movements: [],
        inspections: [],
        certifications: [],
        hse_records: [],
        client_permits: [],
        approvals: [],
        attachments: [],
        audit_events: [],
        sync_queue: [],
        backup_runs: [],
        system_health: []
      }
    };
    return db;
  }

  function buildDefaultPermissions(actor, now) {
    const grants = {
      ADMIN: ['*:*'],
      MGMT: ['*:*'],
      HR: [
        'employees:READ', 'employees:CREATE', 'employees:UPDATE', 'employees:ARCHIVE', 'employees:EXPORT',
        'shifts:READ', 'shifts:CREATE', 'shifts:UPDATE',
        'roll_call_records:READ', 'roll_call_records:CREATE', 'roll_call_records:UPDATE', 'roll_call_records:EXPORT',
        'attendance_reconciliation:READ', 'attendance_reconciliation:CREATE', 'attendance_reconciliation:UPDATE', 'attendance_reconciliation:EXPORT',
        'certifications:READ', 'certifications:CREATE', 'certifications:UPDATE',
        'gate_movements:READ', 'hse_records:READ', 'attachments:READ', 'attachments:CREATE'
      ],
      SUPERVISOR: ['employees:READ', 'shifts:READ', 'roll_call_records:READ', 'roll_call_records:CREATE', 'roll_call_records:UPDATE'],
      GATE: [
        'employees:READ_CLEARANCE', 'gate_movements:READ', 'gate_movements:CREATE', 'gate_movements:UPDATE', 'gate_movements:EXPORT',
        'vehicles:READ', 'vehicles:CREATE', 'vehicles:UPDATE', 'gate_passes:READ', 'gate_passes:VERIFY_EXIT',
        'custody_movements:READ', 'tools:READ', 'equipment:READ', 'client_permits:READ',
        'sync_queue:READ', 'sync_queue:CREATE', 'attachments:READ', 'attachments:CREATE'
      ],
      STORES: [
        'store_items:READ', 'store_items:CREATE', 'store_items:UPDATE', 'store_items:EXPORT',
        'stock_transactions:READ', 'stock_transactions:CREATE', 'stock_transactions:EXPORT',
        'delivery_discrepancies:READ', 'delivery_discrepancies:CREATE', 'delivery_discrepancies:UPDATE',
        'gate_movements:READ', 'gate_passes:READ', 'gate_passes:CREATE',
        'tools:READ', 'tools:CREATE', 'tools:UPDATE', 'tools:EXPORT',
        'equipment:READ', 'equipment:CREATE', 'equipment:UPDATE', 'equipment:EXPORT',
        'custody_movements:READ', 'custody_movements:CREATE', 'custody_movements:UPDATE', 'custody_movements:EXPORT',
        'inspections:READ', 'certifications:READ', 'client_permits:READ', 'attachments:READ', 'attachments:CREATE'
      ],
      STORES_LEAD: [
        'store_items:READ', 'store_items:CREATE', 'store_items:UPDATE', 'store_items:EXPORT',
        'stock_transactions:READ', 'stock_transactions:CREATE', 'stock_transactions:ADJUST_CONTROLLED', 'stock_transactions:EXPORT',
        'delivery_discrepancies:READ', 'delivery_discrepancies:CREATE', 'delivery_discrepancies:UPDATE',
        'gate_movements:READ', 'gate_passes:READ', 'gate_passes:CREATE',
        'tools:READ', 'tools:CREATE', 'tools:UPDATE', 'tools:EXPORT',
        'equipment:READ', 'equipment:CREATE', 'equipment:UPDATE', 'equipment:EXPORT',
        'custody_movements:READ', 'custody_movements:CREATE', 'custody_movements:UPDATE', 'custody_movements:EXPORT',
        'approvals:READ', 'approvals:APPROVE_L1', 'inspections:READ', 'certifications:READ', 'client_permits:READ',
        'attachments:READ', 'attachments:CREATE'
      ],
      SITE_INCHARGE: ['gate_passes:READ', 'custody_movements:READ', 'tools:READ', 'equipment:READ', 'approvals:READ', 'approvals:APPROVE_L2', 'store_items:READ'],
      HSE: [
        'employees:READ', 'tools:READ', 'equipment:READ',
        'inspections:READ', 'inspections:CREATE', 'inspections:UPDATE', 'inspections:EXPORT',
        'certifications:READ', 'certifications:CREATE', 'certifications:UPDATE', 'certifications:EXPORT',
        'hse_records:READ', 'hse_records:CREATE', 'hse_records:UPDATE', 'hse_records:EXPORT',
        'client_permits:READ', 'client_permits:CREATE', 'client_permits:UPDATE', 'client_permits:EXPORT',
        'attachments:READ', 'attachments:CREATE'
      ]
    };
    const rows = [];
    let i = 1;
    Object.keys(grants).forEach(function (role) {
      grants[role].forEach(function (g) {
        const parts = g.split(':');
        rows.push({
          permission_id: 'PERM-' + String(i++).padStart(4, '0'),
          role_code: role,
          resource: parts[0],
          action: parts[1],
          allowed: true,
          updated_by: actor,
          updated_at: now
        });
      });
    });
    return rows;
  }

  let _memoryDb = null;

  function loadDb() {
    if (_memoryDb) return _memoryDb;
    try {
      if (global.localStorage) {
        const raw = global.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          _memoryDb = JSON.parse(raw);
          return _memoryDb;
        }
      }
    } catch (e) {}
    _memoryDb = createEmptyDb();
    saveDb(_memoryDb);
    return _memoryDb;
  }

  function saveDb(db) {
    _memoryDb = db;
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
      }
    } catch (e) {}
  }

  const MAX_FAILED_LOGINS = 5;
  const LOCKOUT_MS = 15 * 60 * 1000;
  let _failedLogins = {};

  function resetDb() {
    _memoryDb = createEmptyDb();
    _failedLogins = {};
    saveDb(_memoryDb);
    return _memoryDb;
  }

  function nextSeqId(db, key, prefix) {
    db.sequences[key] = (db.sequences[key] || 0) + 1;
    return prefix + String(db.sequences[key]).padStart(4, '0');
  }

  function makeErr(code, message, fieldErrors) {
    return { ok: false, code: code, message: message, fieldErrors: fieldErrors || null };
  }

  function ok(data, user) {
    return {
      ok: true,
      code: 'OK',
      message: 'Success',
      data: data,
      meta: { serverTime: nowIso(), actor: user ? user.email : null, role: user ? user.role_code : null }
    };
  }

  function hasPermission(db, user, resource, action) {
    if (!user || user.status !== 'ACTIVE') return false;
    if (user.role_code === 'ADMIN' || user.role_code === 'MGMT') return true;
    if (resource === 'approvals' && action === 'APPROVE_L1' && (user.is_stores_lead || user.is_stores_backup)) return true;
    if (resource === 'approvals' && action === 'APPROVE_L2' && user.is_site_incharge) return true;
    return db.tabs.permissions.some(function (p) {
      return p.role_code === user.role_code && p.allowed &&
        (p.resource === '*' || p.resource === resource) &&
        (p.action === '*' || p.action === action);
    });
  }

  function audit(db, user, portal, action, entityType, entityId, oldS, newS, deviceCtx) {
    db.tabs.audit_events.push({
      audit_id: nextSeqId(db, 'AUD', 'AUD-JTRWF-'),
      project_code: 'JTRWF',
      timestamp: nowIso(),
      actor_email: user ? user.email : 'SYSTEM',
      actor_role: user ? user.role_code : 'SYSTEM',
      portal: portal,
      action: action,
      entity_type: entityType,
      entity_id: entityId,
      old_summary: oldS ? JSON.stringify(oldS) : '',
      new_summary: newS ? JSON.stringify(newS) : '',
      device_context: deviceCtx || 'ONLINE'
    });
  }

  function assertAuth(db, user, resource, action) {
    if (!hasPermission(db, user, resource, action)) {
      audit(db, user, resource, 'AUTH_DENIED', resource, action, null, { role: user.role_code });
      saveDb(db);
      throw makeErr('FORBIDDEN', 'Access denied: role ' + user.role_code + ' cannot perform ' + action + ' on ' + resource + '.');
    }
  }

  function paginate(rows, p) {
    const o = p || {};
    let list = rows.slice();
    if (o.search) {
      const q = String(o.search).toLowerCase();
      list = list.filter(function (r) { return JSON.stringify(r).toLowerCase().indexOf(q) !== -1; });
    }
    list.reverse();
    const page = Math.max(1, parseInt(o.page || '1', 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(o.pageSize || '25', 10) || 25));
    const start = (page - 1) * pageSize;
    return { rows: list.slice(start, start + pageSize), total: list.length, page: page, pageSize: pageSize };
  }

  function computeValidity(expiryStr) {
    if (!expiryStr) return 'VALID';
    const exp = String(expiryStr).slice(0, 10);
    const t = todayIso();
    if (exp < t) return 'EXPIRED';
    const warn = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    if (exp <= warn) return 'EXPIRING_SOON';
    return 'VALID';
  }

  function projectClearance(e) {
    const warn = ['EXPIRED', 'EXPIRING_SOON'].indexOf(e.induction_status) !== -1 ||
      ['EXPIRED', 'EXPIRING_SOON'].indexOf(e.qualification_status) !== -1;
    return {
      employee_id: e.employee_id, employee_code: e.employee_code, full_name: e.full_name,
      department_code: e.department_code, status: e.status,
      induction_status: e.induction_status, induction_expiry: e.induction_expiry,
      qualification_status: e.qualification_status, qualification_expiry: e.qualification_expiry,
      warning_flag: warn
    };
  }

  function resolveUser(db, p) {
    const token = p && p.__authToken ? String(p.__authToken) : '';
    if (!token) throw makeErr('AUTH_REQUIRED', 'Individual sign-in required.');
    const parts = token.split(':');
    if (parts[0] !== 'MOCKTOK' || !parts[1]) throw makeErr('SESSION_EXPIRED', 'Session invalid or expired.');
    const u = db.tabs.users.find(function (x) { return x.email === parts[1]; });
    if (!u) throw makeErr('ACCOUNT_NOT_PROVISIONED', 'Account not provisioned.');
    if (u.status !== 'ACTIVE') throw makeErr('ACCOUNT_INACTIVE', 'Account is ' + u.status + '.');
    return u;
  }

  function buildContext(db, user) {
    const settings = {};
    db.tabs.system_settings.forEach(function (s) { settings[s.setting_key] = s.setting_value; });
    return {
      user: user,
      role: db.tabs.roles.find(function (r) { return r.role_code === user.role_code; }) || null,
      permissions: db.tabs.permissions.filter(function (p) { return p.role_code === user.role_code && p.allowed; }),
      settings: settings,
      controlledLists: db.tabs.controlled_lists.filter(function (l) { return l.is_active; }),
      departments: db.tabs.departments,
      shifts: db.tabs.shifts,
      envMode: 'MOCK'
    };
  }

  function recordEntryCore(db, user, p, opts) {
    const movType = String(p.movement_type || 'EMP_ENTRY').toUpperCase();
    if (['EMP_ENTRY', 'VISITOR_ENTRY', 'VEHICLE_ENTRY', 'MATERIAL_INWARD'].indexOf(movType) === -1) {
      throw makeErr('VALIDATION_ERROR', 'Use outward pass verification for outward movements.');
    }
    if (!String(p.gate_location || '').trim() || !String(p.person_name || '').trim() || !String(p.purpose || '').trim()) {
      throw makeErr('VALIDATION_ERROR', 'Gate location, person/driver name, and purpose are required.');
    }
    if ((movType === 'VEHICLE_ENTRY' || movType === 'MATERIAL_INWARD') && !String(p.vehicle_number || '').trim()) {
      throw makeErr('VALIDATION_ERROR', 'Vehicle number is required.');
    }
    let warnFlag = Boolean(p.warning_flag);
    const warnings = p.warning_details ? [String(p.warning_details)] : [];
    let dept = String(p.company_or_dept || '');
    if (p.employee_id) {
      const emp = db.tabs.employees.find(function (e) { return e.employee_id === p.employee_id; });
      if (!emp) throw makeErr('NOT_FOUND', 'Employee not found.');
      if (emp.status !== 'ACTIVE') { warnFlag = true; warnings.push('Employee ' + emp.status); }
      if (emp.induction_status !== 'VALID') { warnFlag = true; warnings.push('Induction ' + emp.induction_status); }
      if (emp.qualification_status === 'EXPIRED' || emp.qualification_status === 'EXPIRING_SOON') { warnFlag = true; warnings.push('Credential ' + emp.qualification_status); }
      if (!dept) dept = emp.department_code;
      const dup = db.tabs.gate_movements.find(function (g) { return g.employee_id === emp.employee_id && g.exit_status === 'OPEN'; });
      if (dup) {
        if (!opts.isOffline && !p.confirmDuplicate) {
          throw makeErr('DUPLICATE_OPEN_WARNING', 'Employee already has an OPEN entry (' + dup.gate_id + ').');
        }
        warnFlag = true;
        warnings.push('Duplicate open entry: ' + dup.gate_id);
      }
    }
    const vehNo = String(p.vehicle_number || '').trim().toUpperCase();
    let vehId = '';
    if (vehNo) {
      let veh = db.tabs.vehicles.find(function (v) { return v.vehicle_number === vehNo; });
      if (!veh) {
        veh = { vehicle_id: nextSeqId(db, 'VEH', 'VEH-JTRWF-'), vehicle_number: vehNo, vehicle_type: p.vehicle_type || '', transporter_name: p.transporter_name || '', default_driver: p.person_name, status: 'ACTIVE', created_by: user.email, created_at: nowIso() };
        db.tabs.vehicles.push(veh);
      }
      vehId = veh.vehicle_id;
    }
    const now = nowIso();
    const rec = {
      gate_id: nextSeqId(db, 'GATE', 'GATE-JTRWF-'), project_code: 'JTRWF', movement_type: movType, direction: 'IN',
      gate_location: p.gate_location, employee_id: p.employee_id || '', person_name: p.person_name, company_or_dept: dept,
      vehicle_id: vehId, vehicle_number: vehNo, driver_name: p.driver_name || (movType === 'VEHICLE_ENTRY' ? p.person_name : ''),
      purpose: p.purpose, pass_id: '', delivery_ref: p.delivery_ref || '', entry_time: p.entry_time || now, exit_time: '',
      exit_status: 'OPEN', warning_flag: warnFlag, warning_details: warnings.join('; '), gate_user_email: user.email,
      is_offline_captured: Boolean(opts.isOffline), local_tx_id: opts.localTxId || '', device_id: opts.deviceId || '',
      synced_at: opts.isOffline ? now : '', sync_status: opts.isOffline ? 'SYNCED' : 'ONLINE',
      remarks: p.remarks || '', created_at: now, updated_by: user.email, updated_at: now
    };
    db.tabs.gate_movements.push(rec);
    audit(db, user, 'GATE', warnFlag ? 'GATE_ENTRY_WITH_WARNING' : 'GATE_ENTRY_RECORDED', 'gate_movements', rec.gate_id, null, rec, opts.isOffline ? 'OFFLINE:' + opts.deviceId : 'ONLINE');
    return { movement: rec, warningShown: warnFlag };
  }

  function closeExitCore(db, user, p, opts) {
    const mov = db.tabs.gate_movements.find(function (g) { return g.gate_id === p.gate_id; });
    if (!mov) throw makeErr('NO_OPEN_MOVEMENT', 'Gate movement not found: ' + p.gate_id);
    if (mov.exit_status !== 'OPEN') throw makeErr('ALREADY_CLOSED', 'Movement already ' + mov.exit_status);
    const exitTime = p.exit_time || nowIso();
    if (exitTime < mov.entry_time) throw makeErr('VALIDATION_ERROR', 'Exit time cannot be before entry time.');
    mov.exit_time = exitTime;
    mov.exit_status = 'CLOSED';
    mov.updated_by = user.email;
    mov.updated_at = nowIso();
    audit(db, user, 'GATE', 'GATE_EXIT_RECORDED', 'gate_movements', mov.gate_id, { exit_status: 'OPEN' }, { exit_status: 'CLOSED', exit_time: exitTime }, opts.isOffline ? 'OFFLINE:' + opts.deviceId : 'ONLINE');
    return { movement: mov };
  }

  function verifyOutwardCore(db, user, p, opts) {
    const pass = db.tabs.gate_passes.find(function (gp) { return gp.pass_id === p.pass_id; });
    if (!pass) throw makeErr('NOT_FOUND', 'Gate pass not found: ' + p.pass_id);
    if (pass.status === 'EXITED' || pass.status === 'RETURNED') throw makeErr('PASS_ALREADY_EXITED', 'Pass already exited.');
    if (pass.status !== 'APPROVED') {
      audit(db, user, 'GATE', 'OUTWARD_EXIT_BLOCKED', 'gate_passes', pass.pass_id, null, { status: pass.status });
      throw makeErr('PASS_NOT_APPROVED', 'Outward pass ' + pass.pass_id + ' is ' + pass.status + '. Approval required before exit.');
    }
    const now = nowIso();
    const exitTime = p.exit_time || now;
    const mov = {
      gate_id: nextSeqId(db, 'GATE', 'GATE-JTRWF-'), project_code: 'JTRWF',
      movement_type: pass.pass_type === 'TOOL_EQUIPMENT' ? 'EQUIPMENT_OUTWARD' : 'MATERIAL_OUTWARD',
      direction: 'OUT', gate_location: p.gate_location || 'Main Gate 1', employee_id: '',
      person_name: pass.carrier_or_custodian, company_or_dept: pass.destination,
      vehicle_id: '', vehicle_number: (p.vehicle_number || pass.vehicle_number || '').toUpperCase(),
      driver_name: p.driver_name || pass.carrier_or_custodian, purpose: 'Outward: ' + pass.item_summary,
      pass_id: pass.pass_id, delivery_ref: pass.source_ref_id, entry_time: exitTime, exit_time: exitTime,
      exit_status: 'CLOSED', warning_flag: false, warning_details: '', gate_user_email: user.email,
      is_offline_captured: Boolean(opts.isOffline), local_tx_id: opts.localTxId || '', device_id: opts.deviceId || '',
      synced_at: opts.isOffline ? now : '', sync_status: opts.isOffline ? 'SYNCED' : 'ONLINE',
      remarks: p.remarks || '', created_at: now, updated_by: user.email, updated_at: now
    };
    db.tabs.gate_movements.push(mov);
    pass.status = 'EXITED';
    pass.gate_exit_id = mov.gate_id;
    pass.exited_at = exitTime;
    pass.exited_by = user.email;
    if (pass.pass_type === 'TOOL_EQUIPMENT' && pass.source_ref_id) {
      const cust = db.tabs.custody_movements.find(function (c) { return c.custody_id === pass.source_ref_id; });
      if (cust) {
        const perm = ['PERMANENT_TRANSFER', 'DISPOSAL', 'SCRAP'].indexOf(cust.movement_type) !== -1;
        cust.status = perm ? 'COMPLETED_DISPOSED' : 'ISSUED_OUT';
        const assetTab = cust.asset_class === 'TOOL' ? 'tools' : 'equipment';
        const asset = db.tabs[assetTab].find(function (a) { return a.asset_id === cust.asset_id; });
        if (asset) {
          asset.status = cust.movement_type === 'PERMANENT_TRANSFER' ? 'TRANSFERRED_OUT' : (cust.movement_type === 'DISPOSAL' ? 'DISPOSED' : (cust.movement_type === 'SCRAP' ? 'SCRAPPED' : 'ISSUED'));
          asset.location = pass.destination;
        }
      }
    }
    audit(db, user, 'GATE', 'OUTWARD_EXIT_RECORDED', 'gate_passes', pass.pass_id, null, { gate_id: mov.gate_id });
    return { pass: pass, movement: mov };
  }

  function createOutwardPassCore(db, user, p) {
    const cat = String(p.pass_category || 'ROUTINE_OUTWARD').toUpperCase();
    const req = cat === 'ROUTINE_OUTWARD' ? 1 : 2;
    const now = nowIso();
    const pass = {
      pass_id: nextSeqId(db, 'PASS', 'PASS-JTRWF-'), project_code: 'JTRWF',
      pass_type: String(p.pass_type || 'MATERIAL').toUpperCase(), pass_category: cat,
      source_ref_id: p.source_ref_id || '', item_summary: p.item_summary, destination: p.destination,
      carrier_or_custodian: p.carrier_or_custodian, vehicle_number: (p.vehicle_number || '').toUpperCase(),
      required_approvals: req, approval_count: 0, status: 'PENDING_L1',
      expected_return_date: p.expected_return_date || '', gate_exit_id: '', exited_at: '', exited_by: '',
      created_by: user.email, created_at: now, updated_by: user.email, updated_at: now
    };
    db.tabs.gate_passes.push(pass);
    const aprs = [{
      approval_id: nextSeqId(db, 'APR', 'APR-JTRWF-'), target_type: 'GATE_PASS', target_id: pass.pass_id,
      tier: 'L1_STORES_LEAD', decision: 'PENDING', approver_email: '', decided_at: '', comments: '', created_at: now
    }];
    if (req === 2) {
      aprs.push({
        approval_id: nextSeqId(db, 'APR', 'APR-JTRWF-'), target_type: 'GATE_PASS', target_id: pass.pass_id,
        tier: 'L2_SITE_INCHARGE', decision: 'PENDING', approver_email: '', decided_at: '', comments: '', created_at: now
      });
    }
    aprs.forEach(function (a) { db.tabs.approvals.push(a); });
    audit(db, user, 'STORES', 'OUTWARD_PASS_CREATED', 'gate_passes', pass.pass_id, null, { category: cat, required: req });
    return { pass: pass, approvals: aprs };
  }

  function dispatch(action, payload) {
    try {
      const db = loadDb();
      const p = payload || {};

      if (action === 'auth.probeIdentity') {
        return ok({ envMode: 'MOCK', activeUserPresent: false, oauthClientConfigured: false, timestamp: nowIso() });
      }
      if (action === 'auth.signInWithPasscode') {
        const email = String(p.email || '').trim().toLowerCase();
        const pass = String(p.passcode || '');
        const failInfo = _failedLogins[email];
        if (failInfo && failInfo.count >= MAX_FAILED_LOGINS && (Date.now() - failInfo.ts) < LOCKOUT_MS) {
          return makeErr('RATE_LIMITED', 'Too many failed sign-in attempts. Please wait 15 minutes before retrying.');
        }
        const u = db.tabs.users.find(function (x) { return x.email === email; });
        if (!u || db.passcodes[u.user_id] !== pass) {
          const next = (failInfo ? failInfo.count : 0) + 1;
          _failedLogins[email] = { count: next, ts: Date.now() };
          if (u) audit(db, u, 'ADMIN', next >= MAX_FAILED_LOGINS ? 'LOGIN_RATE_LIMITED' : 'LOGIN_FAILED', 'users', u.user_id, null, { attempts: next });
          saveDb(db);
          return makeErr('AUTH_INVALID', 'Invalid email or passcode.');
        }
        if (u.status !== 'ACTIVE') return makeErr('ACCOUNT_INACTIVE', 'Account is ' + u.status + '.');
        delete _failedLogins[email];
        u.last_login_at = nowIso();
        audit(db, u, 'ADMIN', 'USER_SESSION_OPENED', 'users', u.user_id, null, { authMethod: 'MOCK_PASSCODE' });
        saveDb(db);
        return ok({ token: 'MOCKTOK:' + u.email, expiresAt: new Date(Date.now() + 1800000).toISOString(), mustChangePasscode: false, context: buildContext(db, u) }, u);
      }

      const user = resolveUser(db, p);
      let out;

      switch (action) {
        case 'auth.getSessionContext': out = buildContext(db, user); break;
        case 'auth.changePasscode':
          if (!p.newPasscode || p.newPasscode.length < 8) throw makeErr('VALIDATION_ERROR', 'Minimum 8 characters.');
          db.passcodes[user.user_id] = p.newPasscode;
          out = { updated: true }; break;

        case 'home.getOperationsHome': {
          const kpis = {};
          const att = [];
          if (hasPermission(db, user, 'employees', 'READ')) {
            const act = db.tabs.employees.filter(function (e) { return e.status === 'ACTIVE'; });
            kpis.activeManpower = act.length;
            const exp = act.filter(function (e) { return ['EXPIRED', 'EXPIRING_SOON'].indexOf(e.induction_status) !== -1 || ['EXPIRED', 'EXPIRING_SOON'].indexOf(e.qualification_status) !== -1; });
            kpis.expiringCredentials = exp.length;
            exp.forEach(function (e) { att.push({ type: 'EXPIRING_CREDENTIAL', portal: 'HR', id: e.employee_id, title: e.full_name, detail: 'Induction: ' + e.induction_status, status: 'WARNING' }); });
          }
          if (hasPermission(db, user, 'gate_movements', 'READ')) {
            const open = db.tabs.gate_movements.filter(function (g) { return g.exit_status === 'OPEN'; });
            kpis.openGateMovements = open.length;
            kpis.insideSiteNow = open.filter(function (g) { return g.movement_type === 'EMP_ENTRY' || g.movement_type === 'VISITOR_ENTRY'; }).length;
            const posted = {};
            db.tabs.stock_transactions.forEach(function (t) { if (t.tx_type === 'RECEIPT' && t.gate_id) posted[t.gate_id] = true; });
            kpis.receiptsAwaitingVerification = db.tabs.gate_movements.filter(function (g) { return g.movement_type === 'MATERIAL_INWARD' && !posted[g.gate_id]; }).length;
          }
          if (hasPermission(db, user, 'store_items', 'READ')) {
            const low = db.tabs.store_items.filter(function (i) { return i.status === 'ACTIVE' && Number(i.current_qty) <= Number(i.minimum_level); });
            kpis.lowStockItems = low.length;
            low.forEach(function (i) { att.push({ type: 'LOW_STOCK', portal: 'STORES', id: i.item_id, title: i.item_name, detail: i.current_qty + ' ' + i.unit, status: 'WARNING' }); });
          }
          if (hasPermission(db, user, 'custody_movements', 'READ')) {
            const issued = db.tabs.custody_movements.filter(function (c) { return c.status === 'ISSUED_OUT' || c.status === 'OVERDUE'; });
            const overdue = issued.filter(function (c) { return c.status === 'OVERDUE' || (c.expected_return_date && c.expected_return_date < todayIso()); });
            kpis.issuedEquipment = issued.length;
            kpis.overdueReturns = overdue.length;
          }
          if (hasPermission(db, user, 'client_permits', 'READ')) {
            kpis.activeClientPermits = db.tabs.client_permits.filter(function (cp) { return cp.validity_status === 'VALID_REFERENCE' || cp.validity_status === 'EXPIRING_SOON'; }).length;
            kpis.hseAttention = db.tabs.client_permits.filter(function (cp) { return cp.validity_status === 'EXPIRED' || cp.validity_status === 'EXPIRING_SOON'; }).length;
          }
          if (hasPermission(db, user, 'sync_queue', 'READ')) {
            kpis.syncAlerts = db.tabs.sync_queue.filter(function (s) { return s.status === 'CONFLICT' || s.status === 'FAILED'; }).length;
          }
          out = { kpis: kpis, attentionQueue: att };
          break;
        }

        case 'home.getMyWorkspace': {
          const canL1 = hasPermission(db, user, 'approvals', 'APPROVE_L1');
          const canL2 = hasPermission(db, user, 'approvals', 'APPROVE_L2');
          const pendingApprovals = db.tabs.approvals.filter(function (a) {
            if (a.decision !== 'PENDING') return false;
            const pass = db.tabs.gate_passes.find(function (gp) { return gp.pass_id === a.target_id; });
            if (!pass) return false;
            if (a.tier === 'L1_STORES_LEAD') return pass.status === 'PENDING_L1' && canL1;
            if (a.tier === 'L2_SITE_INCHARGE') return pass.status === 'PENDING_L2' && canL2;
            return false;
          }).map(function (a) {
            return Object.assign({}, a, { pass: db.tabs.gate_passes.find(function (gp) { return gp.pass_id === a.target_id; }) });
          });
          out = {
            pendingApprovals: pendingApprovals,
            overdueItems: hasPermission(db, user, 'custody_movements', 'READ') ? db.tabs.custody_movements.filter(function (c) { return c.status === 'OVERDUE' || (c.status === 'ISSUED_OUT' && c.expected_return_date && c.expected_return_date < todayIso()); }) : [],
            syncAlerts: hasPermission(db, user, 'sync_queue', 'READ') ? db.tabs.sync_queue.filter(function (s) { return s.status === 'CONFLICT' || s.status === 'FAILED'; }) : []
          };
          break;
        }

        case 'home.globalSearch': {
          const q = String(p.query || '').trim().toLowerCase();
          if (q.length < 2) throw makeErr('VALIDATION_ERROR', 'Search query must be at least 2 characters.');
          const results = [];
          if (hasPermission(db, user, 'employees', 'READ') || hasPermission(db, user, 'employees', 'READ_CLEARANCE')) {
            db.tabs.employees.forEach(function (e) { if (JSON.stringify(e).toLowerCase().indexOf(q) !== -1) results.push({ portal: 'HR', entityType: 'employees', id: e.employee_id, label: e.employee_id + ' — ' + e.full_name }); });
          }
          if (hasPermission(db, user, 'gate_movements', 'READ')) {
            db.tabs.gate_movements.forEach(function (g) { if (JSON.stringify(g).toLowerCase().indexOf(q) !== -1) results.push({ portal: 'GATE', entityType: 'gate_movements', id: g.gate_id, label: g.gate_id + ' — ' + g.person_name }); });
          }
          if (hasPermission(db, user, 'store_items', 'READ')) {
            db.tabs.store_items.forEach(function (i) { if (JSON.stringify(i).toLowerCase().indexOf(q) !== -1) results.push({ portal: 'STORES', entityType: 'store_items', id: i.item_id, label: i.item_id + ' — ' + i.item_name }); });
          }
          if (hasPermission(db, user, 'equipment', 'READ')) {
            db.tabs.tools.concat(db.tabs.equipment).forEach(function (a) { if (JSON.stringify(a).toLowerCase().indexOf(q) !== -1) results.push({ portal: 'EQUIPMENT', entityType: a.asset_class === 'TOOL' ? 'tools' : 'equipment', id: a.asset_id, label: a.asset_id + ' — ' + a.description }); });
          }
          if (hasPermission(db, user, 'client_permits', 'READ')) {
            db.tabs.client_permits.forEach(function (c) { if (JSON.stringify(c).toLowerCase().indexOf(q) !== -1) results.push({ portal: 'HSE', entityType: 'client_permits', id: c.permit_id, label: c.permit_id + ' — ' + c.client_permit_no }); });
          }
          out = { results: results.slice(0, 30) };
          break;
        }

        case 'export.generate': {
          const reg = String(p.register || '');
          const fmt = String(p.format || 'CSV').toUpperCase();
          assertAuth(db, user, reg, 'READ');
          assertAuth(db, user, reg, 'EXPORT');
          const rows = db.tabs[reg] || [];
          const headers = rows[0] ? Object.keys(rows[0]) : ['empty'];
          const csv = [headers.join(',')].concat(rows.map(function (r) { return headers.map(function (h) { return '"' + String(r[h] || '').replace(/"/g, '""') + '"'; }).join(','); })).join('\r\n');
          audit(db, user, reg, 'REGISTER_EXPORTED', reg, fmt, null, { rowCount: rows.length });
          out = { fileName: 'JTRWF_' + reg + '.' + fmt.toLowerCase(), mimeType: 'text/csv', base64: typeof btoa !== 'undefined' ? btoa(unescape(encodeURIComponent(csv))) : Buffer.from(csv).toString('base64'), rowCount: rows.length };
          break;
        }

        // HR
        case 'hr.listEmployees': {
          const full = hasPermission(db, user, 'employees', 'READ');
          const clr = hasPermission(db, user, 'employees', 'READ_CLEARANCE');
          if (!full && !clr) assertAuth(db, user, 'employees', 'READ');
          const res = paginate(db.tabs.employees.filter(function (r) { return !p.status || r.status === p.status; }), p);
          if (!full && clr) res.rows = res.rows.map(projectClearance);
          out = res; break;
        }
        case 'hr.saveEmployee': {
          assertAuth(db, user, 'employees', p.employee_id ? 'UPDATE' : 'CREATE');
          const reqFields = ['employee_code', 'full_name', 'mobile', 'department_code', 'designation', 'trade', 'joining_date'];
          reqFields.forEach(function (f) { if (!String(p[f] || '').trim()) throw makeErr('VALIDATION_ERROR', 'Missing required field: ' + f); });
          const code = String(p.employee_code).trim().toUpperCase();
          if (db.tabs.employees.some(function (e) { return e.employee_code === code && e.employee_id !== p.employee_id; })) {
            throw makeErr('DUPLICATE_CODE', 'Employee code already exists: ' + code);
          }
          const now = nowIso();
          if (p.employee_id) {
            const emp = db.tabs.employees.find(function (e) { return e.employee_id === p.employee_id; });
            if (!emp) throw makeErr('NOT_FOUND', 'Employee not found.');
            if (p.shift_id && emp.status !== 'ACTIVE') throw makeErr('EMPLOYEE_INACTIVE', 'Inactive employee cannot get shift.');
            Object.assign(emp, { employee_code: code, full_name: p.full_name, mobile: p.mobile, department_code: p.department_code, designation: p.designation, trade: p.trade, supervisor_name: p.supervisor_name || '', deployment_area: p.deployment_area || '', shift_id: p.shift_id || '', joining_date: p.joining_date, emergency_contact: p.emergency_contact || '', updated_by: user.email, updated_at: now });
            audit(db, user, 'HR', 'EMPLOYEE_UPDATED', 'employees', emp.employee_id, null, emp);
            out = { employee: emp };
          } else {
            const emp = {
              employee_id: nextSeqId(db, 'EMP', 'EMP-JTRWF-'), project_code: 'JTRWF', employee_code: code,
              full_name: p.full_name, mobile: p.mobile, department_code: p.department_code, designation: p.designation, trade: p.trade,
              supervisor_name: p.supervisor_name || '', deployment_area: p.deployment_area || '', shift_id: p.shift_id || '',
              joining_date: p.joining_date, status: 'ACTIVE', induction_status: 'PENDING', induction_expiry: '',
              qualification_status: 'NONE', qualification_expiry: '', emergency_contact: p.emergency_contact || '',
              photo_attachment_id: p.photo_attachment_id || '', next_action: 'Record Safety Induction', next_action_due: '',
              created_by: user.email, created_at: now, updated_by: user.email, updated_at: now
            };
            db.tabs.employees.push(emp);
            audit(db, user, 'HR', 'EMPLOYEE_CREATED', 'employees', emp.employee_id, null, { employee_code: code, full_name: emp.full_name });
            out = { employee: emp };
          }
          break;
        }
        case 'hr.setEmployeeStatus': {
          assertAuth(db, user, 'employees', 'UPDATE');
          if (p.status !== 'ACTIVE' && !String(p.reason || '').trim()) throw makeErr('REASON_REQUIRED', 'Reason required.');
          const emp = db.tabs.employees.find(function (e) { return e.employee_id === p.employee_id; });
          if (!emp) throw makeErr('NOT_FOUND', 'Employee not found.');
          const prev = emp.status;
          emp.status = p.status;
          if (p.status !== 'ACTIVE') emp.shift_id = '';
          audit(db, user, 'HR', 'EMPLOYEE_STATUS_CHANGED', 'employees', emp.employee_id, { status: prev }, { status: p.status, reason: p.reason });
          out = { employee: emp }; break;
        }
        case 'hr.saveShift': {
          assertAuth(db, user, 'shifts', 'CREATE');
          const sc = String(p.shift_code || '').trim().toUpperCase();
          if (!sc || !p.shift_name || !p.start_time || !p.end_time) throw makeErr('VALIDATION_ERROR', 'All shift fields required.');
          if (db.tabs.shifts.some(function (s) { return s.shift_code === sc && s.shift_id !== p.shift_id; })) throw makeErr('DUPLICATE_CODE', 'Duplicate shift code.');
          const sh = { shift_id: 'SHF-' + String(db.tabs.shifts.length + 1).padStart(4, '0'), shift_code: sc, shift_name: p.shift_name, start_time: p.start_time, end_time: p.end_time, is_active: true };
          db.tabs.shifts.push(sh);
          audit(db, user, 'HR', 'SHIFT_SAVED', 'shifts', sh.shift_id, null, sh);
          out = { shift: sh }; break;
        }
        case 'hr.assignDeploymentShift': {
          assertAuth(db, user, 'employees', 'UPDATE');
          const emp = db.tabs.employees.find(function (e) { return e.employee_id === p.employee_id; });
          if (!emp) throw makeErr('NOT_FOUND', 'Employee not found.');
          if (emp.status !== 'ACTIVE') throw makeErr('EMPLOYEE_INACTIVE', 'Inactive employee cannot be assigned shift.');
          emp.shift_id = p.shift_id;
          emp.deployment_area = p.deployment_area || emp.deployment_area;
          audit(db, user, 'HR', 'DEPLOYMENT_UPDATED', 'employees', emp.employee_id, null, { shift_id: p.shift_id });
          out = { employee: emp }; break;
        }
        case 'hr.saveRollCall': {
          assertAuth(db, user, 'roll_call_records', 'CREATE');
          let saved = 0, skipped = 0;
          (p.entries || []).forEach(function (it) {
            const emp = db.tabs.employees.find(function (e) { return e.employee_id === it.employee_id; });
            if (!emp) throw makeErr('NOT_FOUND', 'Employee not found.');
            if (emp.status !== 'ACTIVE') throw makeErr('EMPLOYEE_INACTIVE', 'Inactive employee cannot be marked in roll call.');
            if (db.tabs.roll_call_records.some(function (r) { return r.employee_id === emp.employee_id && r.work_date === p.work_date && r.shift_id === p.shift_id; })) {
              skipped += 1; return;
            }
            db.tabs.roll_call_records.push({
              roll_call_id: nextSeqId(db, 'RC', 'RC-JTRWF-'), work_date: p.work_date, shift_id: p.shift_id,
              employee_id: emp.employee_id, deployment_area: it.deployment_area || emp.deployment_area || 'Site',
              supervisor_email: user.email, roll_status: it.roll_status || 'PRESENT', remarks: it.remarks || '',
              created_by: user.email, created_at: nowIso()
            });
            saved += 1;
          });
          audit(db, user, 'HR', 'ROLL_CALL_RECORDED', 'roll_call_records', p.work_date, null, { saved: saved });
          out = { savedCount: saved, skippedDuplicates: skipped }; break;
        }
        case 'hr.listRollCalls': assertAuth(db, user, 'roll_call_records', 'READ'); out = paginate(db.tabs.roll_call_records, p); break;
        case 'hr.reconcileAttendance': {
          assertAuth(db, user, 'attendance_reconciliation', 'CREATE');
          const wd = String(p.work_date || todayIso()).slice(0, 10);
          const rows = [];
          db.tabs.employees.filter(function (e) { return e.status === 'ACTIVE'; }).forEach(function (emp) {
            const gates = db.tabs.gate_movements.filter(function (g) { return g.movement_type === 'EMP_ENTRY' && g.employee_id === emp.employee_id && String(g.entry_time).slice(0, 10) === wd; });
            const rcs = db.tabs.roll_call_records.filter(function (r) { return r.employee_id === emp.employee_id && r.work_date === wd; });
            if (gates.length === 0 && rcs.length === 0) return;
            const rcStat = rcs.length ? rcs[rcs.length - 1].roll_status : 'MISSING';
            let status = 'MATCHED', disc = '';
            if (gates.length > 0 && (rcStat === 'MISSING' || rcStat === 'ABSENT')) { status = 'DISCREPANCY'; disc = 'GATE_ONLY'; }
            else if (gates.length === 0 && rcStat === 'PRESENT') { status = 'DISCREPANCY'; disc = 'ROLLCALL_ONLY'; }
            let rec = db.tabs.attendance_reconciliation.find(function (x) { return x.employee_id === emp.employee_id && x.work_date === wd; });
            if (!rec) {
              rec = { recon_id: nextSeqId(db, 'ATT', 'ATT-JTRWF-'), work_date: wd, employee_id: emp.employee_id, shift_id: emp.shift_id || '', gate_first_in: gates[0] ? gates[0].entry_time : '', gate_last_out: gates[0] ? gates[0].exit_time : '', gate_status: gates.length ? (gates.some(function (g) { return g.exit_status === 'OPEN'; }) ? 'OPEN_ENTRY' : 'IN_OUT_COMPLETE') : 'NO_GATE_RECORD', roll_call_status: rcStat, reconciliation_status: status, discrepancy_type: disc, correction_reason: '', verified_by: '', verified_at: '', updated_at: nowIso() };
              db.tabs.attendance_reconciliation.push(rec);
            } else if (rec.reconciliation_status !== 'VERIFIED_CORRECTED') {
              rec.reconciliation_status = status; rec.discrepancy_type = disc; rec.roll_call_status = rcStat;
            }
            rows.push(rec);
          });
          audit(db, user, 'HR', 'ATTENDANCE_RECONCILED', 'attendance_reconciliation', wd, null, { count: rows.length });
          out = { work_date: wd, rows: rows }; break;
        }
        case 'hr.listAttendanceRecon': assertAuth(db, user, 'attendance_reconciliation', 'READ'); out = paginate(db.tabs.attendance_reconciliation, p); break;
        case 'hr.resolveAttendanceException': {
          assertAuth(db, user, 'attendance_reconciliation', 'UPDATE');
          if (!String(p.correction_reason || '').trim()) throw makeErr('REASON_REQUIRED', 'Correction reason is mandatory.');
          const rec = db.tabs.attendance_reconciliation.find(function (x) { return x.recon_id === p.recon_id; });
          if (!rec) throw makeErr('NOT_FOUND', 'Record not found.');
          rec.reconciliation_status = 'VERIFIED_CORRECTED';
          rec.correction_reason = p.correction_reason;
          rec.verified_by = user.email;
          rec.verified_at = nowIso();
          audit(db, user, 'HR', 'ATTENDANCE_CORRECTED', 'attendance_reconciliation', rec.recon_id, null, { reason: p.correction_reason });
          out = { record: rec }; break;
        }

        // GATE & SYNC
        case 'gate.getOfflineRefSnapshot': {
          assertAuth(db, user, 'gate_movements', 'READ');
          out = {
            syncedAt: nowIso(),
            employees: db.tabs.employees.filter(function (e) { return e.status === 'ACTIVE'; }).map(projectClearance),
            approvedPasses: db.tabs.gate_passes.filter(function (gp) { return gp.status === 'APPROVED'; }),
            openMovements: db.tabs.gate_movements.filter(function (g) { return g.exit_status === 'OPEN'; })
          };
          break;
        }
        case 'gate.listMovements': assertAuth(db, user, 'gate_movements', 'READ'); out = paginate(db.tabs.gate_movements.filter(function (g) { return !p.exitStatus || g.exit_status === p.exitStatus; }), p); break;
        case 'gate.searchReference': {
          assertAuth(db, user, 'gate_movements', 'READ');
          const q = String(p.query || '').toLowerCase();
          out = {
            employees: db.tabs.employees.filter(function (e) { return (e.employee_id + e.employee_code + e.full_name).toLowerCase().indexOf(q) !== -1; }).map(projectClearance),
            passes: db.tabs.gate_passes.filter(function (gp) { return (gp.pass_id + gp.item_summary).toLowerCase().indexOf(q) !== -1; }),
            vehicles: db.tabs.vehicles.filter(function (v) { return v.vehicle_number.toLowerCase().indexOf(q) !== -1; })
          };
          break;
        }
        case 'gate.recordEntry': assertAuth(db, user, 'gate_movements', 'CREATE'); out = recordEntryCore(db, user, p, { isOffline: false }); break;
        case 'gate.recordExit': assertAuth(db, user, 'gate_movements', 'UPDATE'); out = closeExitCore(db, user, p, { isOffline: false }); break;
        case 'gate.verifyAndExitOutwardPass': assertAuth(db, user, 'gate_passes', 'VERIFY_EXIT'); out = verifyOutwardCore(db, user, p, { isOffline: false }); break;
        case 'sync.syncOfflineBatch': {
          assertAuth(db, user, 'sync_queue', 'CREATE');
          const devId = String(p.device_id || '');
          const items = (p.items || []).slice().sort(function (a, b) { return String(a.original_event_time).localeCompare(String(b.original_event_time)); });
          const localMap = {};
          const results = [];
          items.forEach(function (it) {
            const prior = db.tabs.sync_queue.find(function (s) { return s.local_tx_id === it.local_tx_id; });
            if (prior) {
              audit(db, user, 'GATE', 'OFFLINE_SYNC_DUPLICATE_IGNORED', 'sync_queue', prior.sync_id, null, { local_tx_id: it.local_tx_id }, 'OFFLINE:' + devId);
              results.push({ local_tx_id: it.local_tx_id, status: 'DUPLICATE_IGNORED', server_gate_id: prior.server_gate_id, synced_at: prior.received_at });
              return;
            }
            const syncId = nextSeqId(db, 'SYNC', 'SYNC-JTRWF-');
            const op = String(it.operation || 'ENTRY').toUpperCase();
            const ip = Object.assign({}, it.payload || {});
            try {
              let srvId = '';
              if (op === 'ENTRY') {
                ip.entry_time = it.original_event_time;
                srvId = recordEntryCore(db, user, ip, { isOffline: true, localTxId: it.local_tx_id, deviceId: devId }).movement.gate_id;
                localMap[it.local_tx_id] = srvId;
              } else if (op === 'EXIT') {
                const targetId = it.target_gate_id || localMap[it.target_local_tx_id] || '';
                srvId = closeExitCore(db, user, { gate_id: targetId, exit_time: it.original_event_time, remarks: ip.remarks }, { isOffline: true, localTxId: it.local_tx_id, deviceId: devId }).movement.gate_id;
              } else if (op === 'OUTWARD_EXIT') {
                srvId = verifyOutwardCore(db, user, Object.assign({}, ip, { pass_id: it.pass_id || ip.pass_id, exit_time: it.original_event_time }), { isOffline: true, localTxId: it.local_tx_id, deviceId: devId }).movement.gate_id;
              }
              const sRec = { sync_id: syncId, local_tx_id: it.local_tx_id, device_id: devId, gate_user_email: user.email, movement_type: ip.movement_type || op, original_event_time: it.original_event_time, received_at: nowIso(), payload_json: JSON.stringify(it), status: 'SYNCED', server_gate_id: srvId, conflict_reason: '', resolution_action: '', resolution_notes: '', resolved_by: '', resolved_at: '' };
              db.tabs.sync_queue.push(sRec);
              audit(db, user, 'GATE', 'OFFLINE_SYNC_ACCEPTED', 'sync_queue', syncId, null, { local_tx_id: it.local_tx_id, server_gate_id: srvId }, 'OFFLINE:' + devId);
              results.push({ local_tx_id: it.local_tx_id, status: 'SYNCED', server_gate_id: srvId, synced_at: sRec.received_at });
            } catch (e) {
              const cRec = { sync_id: syncId, local_tx_id: it.local_tx_id, device_id: devId, gate_user_email: user.email, movement_type: ip.movement_type || op, original_event_time: it.original_event_time, received_at: nowIso(), payload_json: JSON.stringify(it), status: 'CONFLICT', server_gate_id: '', conflict_reason: (e.code || 'ERROR') + ': ' + e.message, resolution_action: '', resolution_notes: '', resolved_by: '', resolved_at: '' };
              db.tabs.sync_queue.push(cRec);
              audit(db, user, 'GATE', 'OFFLINE_SYNC_CONFLICT', 'sync_queue', syncId, null, { reason: cRec.conflict_reason }, 'OFFLINE:' + devId);
              results.push({ local_tx_id: it.local_tx_id, status: 'CONFLICT', conflict_reason: cRec.conflict_reason, sync_id: syncId });
            }
          });
          out = { results: results }; break;
        }

        // STORES
        case 'stores.listItems': assertAuth(db, user, 'store_items', 'READ'); out = paginate(db.tabs.store_items.filter(function (i) { return !p.lowStockOnly || Number(i.current_qty) <= Number(i.minimum_level); }), p); break;
        case 'stores.saveItemMaster': {
          assertAuth(db, user, 'store_items', p.item_id ? 'UPDATE' : 'CREATE');
          const code = String(p.item_code || '').trim().toUpperCase();
          if (!code || !p.item_name || !p.category || !p.unit || !p.location) throw makeErr('VALIDATION_ERROR', 'All required item fields must be filled.');
          if (db.tabs.store_items.some(function (i) { return i.item_code === code && i.item_id !== p.item_id; })) throw makeErr('DUPLICATE_ITEM_CODE', 'Duplicate item code.');
          const minL = Number(p.minimum_level || 0);
          const item = { item_id: nextSeqId(db, 'STK', 'STK-JTRWF-'), project_code: 'JTRWF', item_code: code, item_name: p.item_name, category: p.category, description: p.description || '', unit: p.unit, current_qty: 0, minimum_level: minL, low_stock_flag: 0 <= minL, location: p.location, status: 'ACTIVE', created_by: user.email, created_at: nowIso(), updated_by: user.email, updated_at: nowIso() };
          db.tabs.store_items.push(item);
          audit(db, user, 'STORES', 'STORE_ITEM_CREATED', 'store_items', item.item_id, null, item);
          out = { item: item }; break;
        }
        case 'stores.listAwaitingGateDeliveries': {
          assertAuth(db, user, 'stock_transactions', 'READ');
          const posted = {};
          db.tabs.stock_transactions.forEach(function (t) { if (t.tx_type === 'RECEIPT' && t.gate_id) posted[t.gate_id] = true; });
          out = { rows: db.tabs.gate_movements.filter(function (g) { return g.movement_type === 'MATERIAL_INWARD' && !posted[g.gate_id]; }) }; break;
        }
        case 'stores.postReceipt': {
          assertAuth(db, user, 'stock_transactions', 'CREATE');
          const gm = db.tabs.gate_movements.find(function (g) { return g.gate_id === p.gate_id && g.movement_type === 'MATERIAL_INWARD'; });
          if (!gm) throw makeErr('GATE_REF_NOT_FOUND', 'Valid MATERIAL_INWARD Gate record not found.');
          const item = db.tabs.store_items.find(function (i) { return i.item_id === p.item_id; });
          if (!item) throw makeErr('NOT_FOUND', 'Store item not found.');
          const acc = Number(p.accepted_qty || 0), rej = Number(p.rejected_qty || 0), ch = Number(p.challan_qty !== undefined ? p.challan_qty : acc + rej);
          if (acc < 0 || rej < 0 || acc + rej <= 0) throw makeErr('VALIDATION_ERROR', 'Invalid quantities.');
          item.current_qty = Number(item.current_qty) + acc;
          item.low_stock_flag = item.current_qty <= Number(item.minimum_level);
          const tx = { tx_id: nextSeqId(db, 'TX', 'TX-JTRWF-'), project_code: 'JTRWF', tx_type: 'RECEIPT', item_id: item.item_id, item_code: item.item_code, gate_id: gm.gate_id, delivery_ref: p.delivery_ref || gm.delivery_ref, supplier: p.supplier || gm.company_or_dept, tx_date: nowIso(), ordered_or_challan_qty: ch, accepted_qty: acc, rejected_qty: rej, qty_delta: acc, balance_after: item.current_qty, reason_or_remarks: p.remarks || '', status: 'POSTED', created_by: user.email, created_at: nowIso() };
          db.tabs.stock_transactions.push(tx);
          let disc = null;
          if (rej > 0 || acc < ch) {
            disc = { discrepancy_id: nextSeqId(db, 'DISC', 'DISC-JTRWF-'), tx_id: tx.tx_id, gate_id: gm.gate_id, item_id: item.item_id, supplier: tx.supplier, challan_qty: ch, accepted_qty: acc, rejected_qty: rej, discrepancy_type: p.discrepancy_type || (rej > 0 ? 'DAMAGED' : 'SHORTAGE'), status: 'OPEN', resolution_notes: '', created_by: user.email, created_at: nowIso() };
            db.tabs.delivery_discrepancies.push(disc);
            audit(db, user, 'STORES', 'DELIVERY_DISCREPANCY_LOGGED', 'delivery_discrepancies', disc.discrepancy_id, null, disc);
          }
          audit(db, user, 'STORES', 'STOCK_RECEIPT_POSTED', 'stock_transactions', tx.tx_id, null, { acc: acc, rej: rej, balance: item.current_qty });
          out = { tx: tx, item: item, discrepancy: disc }; break;
        }
        case 'stores.postStockTransaction': {
          const tt = String(p.tx_type || '').toUpperCase();
          if (tt === 'ADJUSTMENT_NEG') assertAuth(db, user, 'stock_transactions', 'ADJUST_CONTROLLED');
          else assertAuth(db, user, 'stock_transactions', 'CREATE');
          if ((tt === 'ADJUSTMENT_POS' || tt === 'ADJUSTMENT_NEG') && !String(p.reason_or_remarks || '').trim()) throw makeErr('REASON_REQUIRED', 'Adjustment reason required.');
          const item = db.tabs.store_items.find(function (i) { return i.item_id === p.item_id; });
          if (!item) throw makeErr('NOT_FOUND', 'Store item not found.');
          const qty = Number(p.qty || 0);
          if (qty <= 0) throw makeErr('VALIDATION_ERROR', 'Positive qty required.');
          const delta = (tt === 'ISSUE' || tt === 'ADJUSTMENT_NEG') ? -qty : qty;
          if (Number(item.current_qty) + delta < 0) throw makeErr('INSUFFICIENT_STOCK', 'Insufficient stock.');
          item.current_qty = Number(item.current_qty) + delta;
          item.low_stock_flag = item.current_qty <= Number(item.minimum_level);
          const tx = { tx_id: nextSeqId(db, 'TX', 'TX-JTRWF-'), project_code: 'JTRWF', tx_type: tt, item_id: item.item_id, item_code: item.item_code, tx_date: nowIso(), qty_delta: delta, balance_after: item.current_qty, issued_to_employee_id: p.issued_to_employee_id || '', reason_or_remarks: p.reason_or_remarks || '', status: 'POSTED', created_by: user.email, created_at: nowIso() };
          db.tabs.stock_transactions.push(tx);
          audit(db, user, 'STORES', tt === 'ISSUE' ? 'STOCK_ISSUED' : (tt === 'RETURN' ? 'STOCK_RETURNED' : 'STOCK_ADJUSTED'), 'stock_transactions', tx.tx_id, null, tx);
          out = { tx: tx, item: item }; break;
        }
        case 'stores.listTransactions': assertAuth(db, user, 'stock_transactions', 'READ'); out = paginate(db.tabs.stock_transactions, p); break;
        case 'stores.listDiscrepancies': assertAuth(db, user, 'delivery_discrepancies', 'READ'); out = paginate(db.tabs.delivery_discrepancies, p); break;
        case 'stores.resolveDiscrepancy': {
          assertAuth(db, user, 'delivery_discrepancies', 'UPDATE');
          if (!String(p.resolution_notes || '').trim()) throw makeErr('REASON_REQUIRED', 'Resolution notes required.');
          const d = db.tabs.delivery_discrepancies.find(function (x) { return x.discrepancy_id === p.discrepancy_id; });
          if (!d) throw makeErr('NOT_FOUND', 'Not found.');
          d.status = 'RESOLVED'; d.resolution_notes = p.resolution_notes;
          out = { discrepancy: d }; break;
        }
        case 'stores.createOutwardPass': assertAuth(db, user, 'gate_passes', 'CREATE'); out = createOutwardPassCore(db, user, Object.assign({}, p, { pass_type: 'MATERIAL' })); break;
        case 'stores.listGatePasses': assertAuth(db, user, 'gate_passes', 'READ'); out = paginate(db.tabs.gate_passes, p); break;

        // EQUIPMENT & APPROVALS
        case 'equipment.listAssets': {
          const ac = String(p.asset_class || 'ALL').toUpperCase();
          let rows = [];
          if (ac === 'ALL' || ac === 'TOOL') { assertAuth(db, user, 'tools', 'READ'); rows = rows.concat(db.tabs.tools); }
          if (ac === 'ALL' || ac === 'EQUIPMENT') { assertAuth(db, user, 'equipment', 'READ'); rows = rows.concat(db.tabs.equipment); }
          out = paginate(rows, p); break;
        }
        case 'equipment.saveAsset': {
          const ac = String(p.asset_class || 'EQUIPMENT').toUpperCase();
          const tab = ac === 'TOOL' ? 'tools' : 'equipment';
          assertAuth(db, user, tab, p.asset_id ? 'UPDATE' : 'CREATE');
          const ser = String(p.serial_number || '').trim();
          if (ser && db.tabs.tools.concat(db.tabs.equipment).some(function (a) { return a.serial_number === ser && a.asset_id !== p.asset_id; })) {
            throw makeErr('DUPLICATE_SERIAL', 'Serial number already registered: ' + ser);
          }
          const asset = {
            asset_id: nextSeqId(db, ac === 'TOOL' ? 'TOOL' : 'EQP', ac === 'TOOL' ? 'TOOL-JTRWF-' : 'EQP-JTRWF-'),
            project_code: 'JTRWF', asset_class: ac, category: p.category, description: p.description,
            manufacturer: p.manufacturer || '', model: p.model || '', serial_number: ser, capacity: p.capacity || '',
            location: p.location, current_custodian_emp_id: '', current_custody_id: '', condition: p.condition || 'GOOD',
            status: 'AVAILABLE', last_inspection_date: '', next_inspection_due: '', inspection_status: 'PENDING',
            certification_expiry: '', certification_status: 'NONE', maintenance_due_date: p.maintenance_due_date || '',
            created_by: user.email, created_at: nowIso()
          };
          db.tabs[tab].push(asset);
          audit(db, user, 'EQUIPMENT', ac === 'TOOL' ? 'TOOL_CREATED' : 'EQUIPMENT_CREATED', tab, asset.asset_id, null, asset);
          out = { asset: asset }; break;
        }
        case 'equipment.createMovement': {
          assertAuth(db, user, 'custody_movements', 'CREATE');
          const ac = String(p.asset_class || 'EQUIPMENT').toUpperCase();
          const tab = ac === 'TOOL' ? 'tools' : 'equipment';
          const asset = db.tabs[tab].find(function (a) { return a.asset_id === p.asset_id; });
          if (!asset) throw makeErr('NOT_FOUND', 'Asset not found.');
          if (['DISPOSED', 'SCRAPPED', 'TRANSFERRED_OUT'].indexOf(asset.status) !== -1) throw makeErr('ASSET_RETIRED', 'Asset retired.');
          if (asset.status === 'ISSUED' || db.tabs.custody_movements.some(function (m) { return m.asset_id === asset.asset_id && ['PENDING_L1', 'PENDING_L2', 'APPROVED', 'ISSUED_OUT', 'OVERDUE'].indexOf(m.status) !== -1; })) {
            throw makeErr('CONFLICTING_CUSTODY', 'Asset already has an active custody/movement.');
          }
          const mt = String(p.movement_type || 'INTERNAL_ALLOCATION').toUpperCase();
          if (mt === 'OUTWARD_TEMP' && !p.expected_return_date) throw makeErr('VALIDATION_ERROR', 'Expected return date required.');
          const custId = nextSeqId(db, 'MOV', 'MOV-JTRWF-');
          let passRes = { pass: null, approvals: [] };
          if (mt !== 'INTERNAL_ALLOCATION') {
            passRes = createOutwardPassCore(db, user, {
              pass_type: 'TOOL_EQUIPMENT', pass_category: mt === 'OUTWARD_TEMP' ? 'ROUTINE_OUTWARD' : mt,
              source_ref_id: custId, item_summary: asset.asset_id + ' — ' + asset.description,
              destination: p.to_location, carrier_or_custodian: p.custodian_name,
              vehicle_number: p.vehicle_number, expected_return_date: p.expected_return_date
            });
          }
          const cust = {
            custody_id: custId, project_code: 'JTRWF', asset_class: ac, asset_id: asset.asset_id, movement_type: mt,
            from_location: asset.location, to_location: p.to_location, custodian_emp_id: p.custodian_emp_id || '',
            custodian_name: p.custodian_name, pass_id: passRes.pass ? passRes.pass.pass_id : '',
            issue_date: nowIso(), expected_return_date: p.expected_return_date || '', actual_return_date: '',
            status: mt === 'INTERNAL_ALLOCATION' ? 'ISSUED_OUT' : 'PENDING_L1', created_by: user.email, created_at: nowIso()
          };
          db.tabs.custody_movements.push(cust);
          asset.status = mt === 'INTERNAL_ALLOCATION' ? 'ISSUED' : 'PENDING_TRANSFER';
          asset.current_custody_id = custId;
          audit(db, user, 'EQUIPMENT', 'CUSTODY_MOVEMENT_CREATED', 'custody_movements', custId, null, cust);
          out = { custody: cust, pass: passRes.pass, approvals: passRes.approvals }; break;
        }
        case 'equipment.listMovements': assertAuth(db, user, 'custody_movements', 'READ'); out = paginate(db.tabs.custody_movements, p); break;
        case 'equipment.returnAsset': {
          assertAuth(db, user, 'custody_movements', 'UPDATE');
          const cust = db.tabs.custody_movements.find(function (c) { return c.custody_id === p.custody_id; });
          if (!cust || ['ISSUED_OUT', 'OVERDUE'].indexOf(cust.status) === -1) throw makeErr('NOT_ISSUED', 'Custody not issued.');
          cust.status = 'RETURNED';
          cust.actual_return_date = nowIso();
          cust.return_condition = p.return_condition || 'GOOD';
          const asset = db.tabs[cust.asset_class === 'TOOL' ? 'tools' : 'equipment'].find(function (a) { return a.asset_id === cust.asset_id; });
          if (asset) { asset.status = cust.return_condition === 'DAMAGED' ? 'IN_MAINTENANCE' : 'AVAILABLE'; asset.current_custody_id = ''; asset.location = cust.from_location; }
          if (cust.pass_id) { const gp = db.tabs.gate_passes.find(function (g) { return g.pass_id === cust.pass_id; }); if (gp) gp.status = 'RETURNED'; }
          audit(db, user, 'EQUIPMENT', 'CUSTODY_RETURNED', 'custody_movements', cust.custody_id, null, { condition: cust.return_condition });
          out = { custody: cust, asset: asset }; break;
        }
        case 'approvals.listPending': {
          out = dispatch('home.getMyWorkspace', p).data;
          out = { rows: out.pendingApprovals }; break;
        }
        case 'approvals.decide': {
          const apr = db.tabs.approvals.find(function (a) { return a.approval_id === p.approval_id; });
          if (!apr || apr.decision !== 'PENDING') throw makeErr('INVALID_APPROVAL_STATE', 'Approval not pending.');
          if (apr.tier === 'L1_STORES_LEAD') assertAuth(db, user, 'approvals', 'APPROVE_L1');
          else assertAuth(db, user, 'approvals', 'APPROVE_L2');
          if (p.decision === 'REJECTED' && !String(p.comments || '').trim()) throw makeErr('REASON_REQUIRED', 'Comments required on rejection.');
          const pass = db.tabs.gate_passes.find(function (gp) { return gp.pass_id === apr.target_id; });
          if (apr.tier === 'L2_SITE_INCHARGE' && pass.status !== 'PENDING_L2') throw makeErr('INVALID_APPROVAL_STATE', 'L1 approval required first.');
          apr.decision = p.decision; apr.approver_email = user.email; apr.decided_at = nowIso(); apr.comments = p.comments || '';
          if (p.decision === 'REJECTED') pass.status = 'REJECTED';
          else { pass.approval_count += 1; pass.status = pass.approval_count >= pass.required_approvals ? 'APPROVED' : 'PENDING_L2'; }
          const cust = db.tabs.custody_movements.find(function (c) { return c.custody_id === pass.source_ref_id; });
          if (cust) {
            cust.status = pass.status;
            if (p.decision === 'REJECTED') {
              const asset = db.tabs[cust.asset_class === 'TOOL' ? 'tools' : 'equipment'].find(function (a) { return a.asset_id === cust.asset_id; });
              if (asset) { asset.status = 'AVAILABLE'; asset.current_custody_id = ''; }
            }
          }
          audit(db, user, 'STORES', p.decision === 'APPROVED' ? 'APPROVAL_GRANTED' : 'APPROVAL_REJECTED', 'gate_passes', pass.pass_id, null, { tier: apr.tier, nextStatus: pass.status });
          out = { approval: apr, targetStatus: pass.status }; break;
        }

        // HSE
        case 'hse.listRecords': assertAuth(db, user, 'hse_records', 'READ'); out = paginate(db.tabs.hse_records, p); break;
        case 'hse.saveEmployeeRecord': {
          assertAuth(db, user, 'hse_records', 'CREATE');
          const emp = db.tabs.employees.find(function (e) { return e.employee_id === p.employee_id; });
          if (!emp) throw makeErr('EMPLOYEE_NOT_FOUND', 'Employee not found.');
          if (p.valid_until && p.valid_until < p.record_date) throw makeErr('INVALID_DATE_RANGE', 'Expiry before record date.');
          const st = p.valid_until ? computeValidity(p.valid_until) : 'VALID';
          const hse = { hse_id: nextSeqId(db, 'HSE', 'HSE-JTRWF-'), project_code: 'JTRWF', record_type: p.record_type || 'INDUCTION', linked_type: 'EMPLOYEE', linked_id: emp.employee_id, record_date: p.record_date || todayIso(), valid_until: p.valid_until || '', status: st, is_sensitive: Boolean(p.is_sensitive), responsible_email: user.email, observations: p.observations || '', created_by: user.email, created_at: nowIso() };
          db.tabs.hse_records.push(hse);
          if (hse.record_type === 'INDUCTION') { emp.induction_status = st; emp.induction_expiry = hse.valid_until; }
          audit(db, user, 'HSE', 'HSE_EMPLOYEE_RECORD_SAVED', 'hse_records', hse.hse_id, null, hse);
          out = { hseRecord: hse }; break;
        }
        case 'hse.listInspections': assertAuth(db, user, 'inspections', 'READ'); out = paginate(db.tabs.inspections, p); break;
        case 'hse.saveAssetInspection': {
          assertAuth(db, user, 'inspections', 'CREATE');
          const tab = p.asset_class === 'TOOL' ? 'tools' : 'equipment';
          const asset = db.tabs[tab].find(function (a) { return a.asset_id === p.asset_id; });
          if (!asset) throw makeErr('ASSET_NOT_FOUND', 'Asset not found.');
          if (!p.next_due_date || p.next_due_date < p.inspection_date) throw makeErr('INVALID_DATE_RANGE', 'Next due date invalid.');
          const insp = { inspection_id: nextSeqId(db, 'INSP', 'INSP-JTRWF-'), project_code: 'JTRWF', asset_class: p.asset_class, asset_id: asset.asset_id, inspection_type: p.inspection_type || 'QUARTERLY_FITNESS', inspection_date: p.inspection_date, next_due_date: p.next_due_date, result: p.result || 'PASS', inspector_email: user.email, observations: p.observations || '', status: p.result === 'FAIL' ? 'FAILED' : 'VALID', created_by: user.email, created_at: nowIso() };
          db.tabs.inspections.push(insp);
          asset.last_inspection_date = insp.inspection_date;
          asset.next_inspection_due = insp.next_due_date;
          asset.inspection_status = insp.status;
          if (p.cert_expiry) { asset.certification_expiry = p.cert_expiry; asset.certification_status = computeValidity(p.cert_expiry); }
          audit(db, user, 'HSE', 'ASSET_INSPECTION_RECORDED', 'inspections', insp.inspection_id, null, insp);
          out = { inspection: insp, asset: asset }; break;
        }
        case 'hse.listCertifications': assertAuth(db, user, 'certifications', 'READ'); out = paginate(db.tabs.certifications, p); break;
        case 'hse.listClientPermits': assertAuth(db, user, 'client_permits', 'READ'); out = paginate(db.tabs.client_permits, p); break;
        case 'hse.saveClientPermit': {
          assertAuth(db, user, 'client_permits', p.permit_id ? 'UPDATE' : 'CREATE');
          if (!p.client_permit_no || !p.issuing_client_name || !p.permit_type || !p.work_location || !p.valid_from || !p.valid_to) throw makeErr('VALIDATION_ERROR', 'All client permit fields required.');
          if (p.valid_to < p.valid_from) throw makeErr('INVALID_DATE_RANGE', 'Valid To cannot precede Valid From.');
          const st = computeValidity(p.valid_to);
          const permit = { permit_id: nextSeqId(db, 'PERMIT', 'PERMIT-JTRWF-'), project_code: 'JTRWF', client_permit_no: p.client_permit_no, issuing_client_name: p.issuing_client_name, permit_type: p.permit_type, work_location: p.work_location, description: p.description || '', valid_from: p.valid_from, valid_to: p.valid_to, validity_status: st === 'VALID' ? 'VALID_REFERENCE' : st, responsible_hse_email: user.email, remarks: p.remarks || '', created_by: user.email, created_at: nowIso() };
          db.tabs.client_permits.push(permit);
          audit(db, user, 'HSE', 'CLIENT_PERMIT_REF_CREATED', 'client_permits', permit.permit_id, null, permit);
          out = { permit: permit }; break;
        }

        // ATTACHMENTS
        case 'files.uploadAttachment': {
          const att = { attachment_id: nextSeqId(db, 'ATTCH', 'ATTCH-JTRWF-'), project_code: 'JTRWF', linked_type: p.linked_type, linked_id: p.linked_id, file_name: p.file_name, mime_type: p.mime_type, file_size_bytes: (p.base64Data || '').length, drive_file_id: 'MOCK_DRIVE_' + Date.now(), visibility: p.visibility || 'INTERNAL_PORTAL', uploaded_by: user.email, uploaded_at: nowIso(), status: 'ACTIVE', _mockDataUrl: 'data:' + p.mime_type + ';base64,' + String(p.base64Data || '').replace(/^data:[^;]+;base64,/, '') };
          db.tabs.attachments.push(att);
          audit(db, user, 'FILES', 'ATTACHMENT_UPLOADED', p.linked_type, p.linked_id, null, { attachment_id: att.attachment_id, file_name: p.file_name });
          out = { attachment: att }; break;
        }
        case 'files.listAttachments': out = db.tabs.attachments.filter(function (a) { return (!p.linked_type || a.linked_type === p.linked_type) && (!p.linked_id || a.linked_id === p.linked_id); }); break;
        case 'files.getAttachmentPreview': {
          const att = db.tabs.attachments.find(function (a) { return a.attachment_id === p.attachment_id; });
          if (!att) throw makeErr('NOT_FOUND', 'Attachment not found.');
          out = { attachment_id: att.attachment_id, file_name: att.file_name, mime_type: att.mime_type, dataUrl: att._mockDataUrl || '' }; break;
        }

        // ADMIN
        case 'admin.listUsers': assertAuth(db, user, 'users', 'READ'); out = paginate(db.tabs.users, p); break;
        case 'admin.saveUser': {
          assertAuth(db, user, 'users', p.user_id ? 'UPDATE' : 'CREATE');
          const em = String(p.email || '').trim().toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) throw makeErr('VALIDATION_ERROR', 'Valid individual email required.');
          if (GENERIC_ALIASES.indexOf(em.split('@')[0]) !== -1) throw makeErr('VALIDATION_ERROR', 'Shared generic email aliases are not permitted.');
          if (db.tabs.users.some(function (u) { return u.email === em && u.user_id !== p.user_id; })) throw makeErr('DUPLICATE_USER', 'Email already exists.');
          if (p.user_id) {
            const u = db.tabs.users.find(function (x) { return x.user_id === p.user_id; });
            if (!u) throw makeErr('NOT_FOUND', 'User not found.');
            Object.assign(u, { email: em, full_name: p.full_name, role_code: p.role_code, department_code: p.department_code, is_stores_lead: Boolean(p.is_stores_lead), is_stores_backup: Boolean(p.is_stores_backup), is_site_incharge: Boolean(p.is_site_incharge), status: p.status || 'ACTIVE', updated_by: user.email, updated_at: nowIso() });
            if (p.initial_passcode) db.passcodes[u.user_id] = p.initial_passcode;
            audit(db, user, 'ADMIN', 'USER_UPDATED', 'users', u.user_id, null, u);
            out = { user: u };
          } else {
            const u = { user_id: nextSeqId(db, 'USR', 'USR-JTRWF-'), email: em, full_name: p.full_name, role_code: p.role_code, department_code: p.department_code, designation: p.designation || '', is_stores_lead: Boolean(p.is_stores_lead), is_stores_backup: Boolean(p.is_stores_backup), is_site_incharge: Boolean(p.is_site_incharge), status: p.status || 'ACTIVE', last_login_at: '', created_by: user.email, created_at: nowIso(), updated_by: user.email, updated_at: nowIso() };
            db.tabs.users.push(u);
            if (p.initial_passcode) db.passcodes[u.user_id] = p.initial_passcode;
            audit(db, user, 'ADMIN', 'USER_CREATED', 'users', u.user_id, null, u);
            out = { user: u };
          }
          break;
        }
        case 'admin.listAuditEvents': assertAuth(db, user, 'audit_events', 'READ'); out = paginate(db.tabs.audit_events, p); break;
        case 'admin.listSyncQueue': assertAuth(db, user, 'sync_queue', 'READ'); out = paginate(db.tabs.sync_queue.filter(function (s) { return !p.status || s.status === p.status; }), p); break;
        case 'admin.resolveSyncConflict': {
          assertAuth(db, user, 'sync_queue', 'UPDATE');
          if (!String(p.resolution_notes || '').trim()) throw makeErr('REASON_REQUIRED', 'Resolution notes required.');
          const s = db.tabs.sync_queue.find(function (x) { return x.sync_id === p.sync_id; });
          if (!s || (s.status !== 'CONFLICT' && s.status !== 'FAILED')) throw makeErr('ALREADY_RESOLVED', 'Sync conflict not open.');
          s.status = 'RESOLVED'; s.resolution_action = p.resolution_action; s.resolution_notes = p.resolution_notes; s.resolved_by = user.email; s.resolved_at = nowIso();
          audit(db, user, 'ADMIN', 'SYNC_CONFLICT_RESOLVED', 'sync_queue', s.sync_id, null, { action: p.resolution_action, notes: p.resolution_notes });
          out = { syncRecord: s }; break;
        }
        case 'admin.listBackupRuns': assertAuth(db, user, 'backup_runs', 'READ'); out = paginate(db.tabs.backup_runs, p); break;
        case 'admin.runBackup': {
          assertAuth(db, user, 'backup_runs', 'CREATE');
          const b = { backup_id: nextSeqId(db, 'BKP', 'BKP-JTRWF-'), run_type: 'MANUAL', triggered_by: user.email, started_at: nowIso(), completed_at: nowIso(), status: 'SUCCESS', backup_drive_file_id: 'MOCK_BKP_' + Date.now(), test_restore_sheet_id: '', record_counts_json: '{}', notes: (p && p.notes) || 'Mock backup' };
          db.tabs.backup_runs.push(b);
          audit(db, user, 'ADMIN', 'BACKUP_EXECUTED', 'backup_runs', b.backup_id, null, b);
          out = { backupRun: b }; break;
        }
        case 'admin.recordRestoreTest': {
          assertAuth(db, user, 'backup_runs', 'CREATE');
          if (!p.test_restore_sheet_id || p.test_restore_sheet_id === 'PROD_SHEET') throw makeErr('CANNOT_RESTORE_OVER_PROD', 'Separate test copy ID required.');
          const b = { backup_id: nextSeqId(db, 'BKP', 'BKP-JTRWF-'), run_type: 'RESTORE_TEST', triggered_by: user.email, started_at: nowIso(), completed_at: nowIso(), status: 'VERIFIED', backup_drive_file_id: p.backup_drive_file_id || '', test_restore_sheet_id: p.test_restore_sheet_id, record_counts_json: '{}', notes: p.notes || 'Verified' };
          db.tabs.backup_runs.push(b);
          audit(db, user, 'ADMIN', 'RESTORE_TEST_LOGGED', 'backup_runs', b.backup_id, null, b);
          out = { backupRun: b }; break;
        }
        case 'admin.getSystemHealth': {
          assertAuth(db, user, 'system_health', 'READ');
          const counts = {};
          Object.keys(db.tabs).forEach(function (t) { counts[t] = db.tabs[t].length; });
          out = { alerts: paginate(db.tabs.system_health, p), recordCounts: counts, envMode: 'MOCK' }; break;
        }
        default: throw makeErr('NOT_FOUND', 'Unknown API action: ' + action);
      }

      saveDb(db);
      return ok(out, user);
    } catch (err) {
      if (err && err.ok === false) return err;
      return makeErr('INTERNAL_ERROR', (err && err.message) || 'Unexpected error');
    }
  }

  global.BalsonsGasMock = {
    dispatch: dispatch,
    resetDb: resetDb,
    loadDb: loadDb
  };
})(typeof window !== 'undefined' ? window : globalThis);
