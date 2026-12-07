/**
 * SchemaSetup.gs
 * One-time and idempotent Google Sheets (29 tabs) + restricted Drive folder initializer
 * matching Step 1 Deliverable 02_GOOGLE_SHEETS_SCHEMA.md.
 */

const SCHEMA_TABS = {
  users: ['user_id', 'email', 'full_name', 'role_code', 'department_code', 'designation', 'is_stores_lead', 'is_stores_backup', 'is_site_incharge', 'status', 'last_login_at', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  roles: ['role_code', 'role_name', 'portal_scope', 'description', 'is_active'],
  permissions: ['permission_id', 'role_code', 'resource', 'action', 'allowed', 'updated_by', 'updated_at'],
  system_settings: ['setting_key', 'setting_value', 'category', 'description', 'updated_by', 'updated_at'],
  controlled_lists: ['list_id', 'list_type', 'item_code', 'item_label', 'sort_order', 'is_active', 'updated_by', 'updated_at'],
  departments: ['department_id', 'department_code', 'department_name', 'owner_email', 'is_active', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  shifts: ['shift_id', 'shift_code', 'shift_name', 'start_time', 'end_time', 'is_active', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  employees: ['employee_id', 'project_code', 'employee_code', 'full_name', 'mobile', 'department_code', 'designation', 'trade', 'supervisor_name', 'deployment_area', 'shift_id', 'joining_date', 'status', 'induction_status', 'induction_expiry', 'qualification_status', 'qualification_expiry', 'emergency_contact', 'photo_attachment_id', 'next_action', 'next_action_due', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  roll_call_records: ['roll_call_id', 'work_date', 'shift_id', 'employee_id', 'deployment_area', 'supervisor_email', 'roll_status', 'remarks', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  attendance_reconciliation: ['recon_id', 'work_date', 'employee_id', 'shift_id', 'gate_first_in', 'gate_last_out', 'gate_status', 'roll_call_status', 'reconciliation_status', 'discrepancy_type', 'correction_reason', 'verified_by', 'verified_at', 'updated_at'],
  gate_movements: ['gate_id', 'project_code', 'movement_type', 'direction', 'gate_location', 'employee_id', 'person_name', 'company_or_dept', 'vehicle_id', 'vehicle_number', 'driver_name', 'purpose', 'pass_id', 'delivery_ref', 'entry_time', 'exit_time', 'exit_status', 'warning_flag', 'warning_details', 'gate_user_email', 'is_offline_captured', 'local_tx_id', 'device_id', 'synced_at', 'sync_status', 'remarks', 'created_at', 'updated_by', 'updated_at'],
  vehicles: ['vehicle_id', 'vehicle_number', 'vehicle_type', 'transporter_name', 'default_driver', 'status', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  gate_passes: ['pass_id', 'project_code', 'pass_type', 'pass_category', 'source_ref_id', 'item_summary', 'destination', 'carrier_or_custodian', 'vehicle_number', 'required_approvals', 'approval_count', 'status', 'expected_return_date', 'gate_exit_id', 'exited_at', 'exited_by', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  store_items: ['item_id', 'project_code', 'item_code', 'item_name', 'category', 'description', 'unit', 'current_qty', 'minimum_level', 'low_stock_flag', 'location', 'status', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  stock_transactions: ['tx_id', 'project_code', 'tx_type', 'item_id', 'item_code', 'gate_id', 'delivery_ref', 'supplier', 'tx_date', 'ordered_or_challan_qty', 'accepted_qty', 'rejected_qty', 'qty_delta', 'balance_after', 'issued_to_employee_id', 'reason_or_remarks', 'pass_id', 'status', 'created_by', 'created_at'],
  delivery_discrepancies: ['discrepancy_id', 'tx_id', 'gate_id', 'item_id', 'supplier', 'challan_qty', 'accepted_qty', 'rejected_qty', 'discrepancy_type', 'status', 'resolution_notes', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  tools: ['asset_id', 'project_code', 'asset_class', 'category', 'description', 'manufacturer', 'model', 'serial_number', 'capacity', 'location', 'current_custodian_emp_id', 'current_custody_id', 'condition', 'status', 'last_inspection_date', 'next_inspection_due', 'inspection_status', 'certification_expiry', 'certification_status', 'maintenance_due_date', 'photo_attachment_id', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  equipment: ['asset_id', 'project_code', 'asset_class', 'category', 'description', 'manufacturer', 'model', 'serial_number', 'capacity', 'location', 'current_custodian_emp_id', 'current_custody_id', 'condition', 'status', 'last_inspection_date', 'next_inspection_due', 'inspection_status', 'certification_expiry', 'certification_status', 'maintenance_due_date', 'photo_attachment_id', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  custody_movements: ['custody_id', 'project_code', 'asset_class', 'asset_id', 'movement_type', 'from_location', 'to_location', 'custodian_emp_id', 'custodian_name', 'pass_id', 'issue_date', 'expected_return_date', 'actual_return_date', 'return_condition', 'status', 'warning_acknowledged', 'remarks', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  inspections: ['inspection_id', 'project_code', 'asset_class', 'asset_id', 'inspection_type', 'inspection_date', 'next_due_date', 'result', 'inspector_email', 'observations', 'status', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  certifications: ['cert_id', 'project_code', 'target_type', 'target_id', 'cert_category', 'cert_name', 'cert_number', 'issuing_authority', 'issue_date', 'expiry_date', 'status', 'is_sensitive', 'remarks', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  hse_records: ['hse_id', 'project_code', 'record_type', 'linked_type', 'linked_id', 'record_date', 'location', 'valid_until', 'status', 'is_sensitive', 'responsible_email', 'observations', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  client_permits: ['permit_id', 'project_code', 'client_permit_no', 'issuing_client_name', 'permit_type', 'work_location', 'description', 'valid_from', 'valid_to', 'validity_status', 'responsible_hse_email', 'remarks', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  approvals: ['approval_id', 'target_type', 'target_id', 'tier', 'decision', 'approver_email', 'decided_at', 'comments', 'created_at'],
  attachments: ['attachment_id', 'project_code', 'linked_type', 'linked_id', 'file_name', 'mime_type', 'file_size_bytes', 'sha256_or_checksum', 'drive_file_id', 'drive_folder_id', 'visibility', 'uploaded_by', 'uploaded_at', 'status'],
  audit_events: ['audit_id', 'project_code', 'timestamp', 'actor_email', 'actor_role', 'portal', 'action', 'entity_type', 'entity_id', 'old_summary', 'new_summary', 'device_context'],
  sync_queue: ['sync_id', 'local_tx_id', 'device_id', 'gate_user_email', 'movement_type', 'original_event_time', 'received_at', 'payload_json', 'status', 'server_gate_id', 'conflict_reason', 'resolution_action', 'resolution_notes', 'resolved_by', 'resolved_at'],
  backup_runs: ['backup_id', 'run_type', 'triggered_by', 'started_at', 'completed_at', 'status', 'backup_drive_file_id', 'test_restore_sheet_id', 'record_counts_json', 'notes'],
  system_health: ['health_id', 'timestamp', 'severity', 'module', 'message', 'context_json', 'acknowledged_by', 'acknowledged_at']
};

const DRIVE_SUBFOLDERS = {
  HR: '01_HR_EMPLOYEE_DOCS',
  GATE: '02_GATE_MOVEMENT_PHOTOS',
  STORES: '03_STORES_DELIVERY_DOCS',
  EQUIPMENT: '04_EQUIPMENT_AND_TOOLS',
  HSE: '05_HSE_EVIDENCE_AND_PERMITS',
  BACKUP: '99_AUTOMATED_BACKUPS'
};

/**
 * Initialize or verify the 29-tab Google Sheet, restricted Drive folders, and ScriptProperties.
 * Safe to re-run (idempotent; preserves any existing rows).
 */
function setupEnvironment(options) {
  const opts = options || {};
  const props = PropertiesService.getScriptProperties();
  const envMode = String(opts.envMode || props.getProperty('ENV_MODE') || 'TEST').toUpperCase();
  const priorEnv = String(props.getProperty('ENV_MODE') || '').toUpperCase();
  if (priorEnv && priorEnv !== envMode && !opts.spreadsheetId) {
    throw new Error('Environment mismatch: this script is bound to ' + priorEnv + '. Create a separate Apps Script project for ' + envMode + ' so TEST and PROD Databases/Drive folders remain strictly separated.');
  }
  const ownerEmail = String(Session.getEffectiveUser().getEmail() || Session.getActiveUser().getEmail() || 'balsonsportals@gmail.com').toLowerCase();
  const now = new Date().toISOString();

  // 1. Create or open Spreadsheet (TEST and PROD use strictly distinct workbooks)
  let ssId = opts.spreadsheetId || props.getProperty('PROD_SPREADSHEET_ID');
  let ss;
  if (ssId) {
    ss = SpreadsheetApp.openById(ssId);
  } else {
    const dbName = envMode === 'PROD' ? 'BALSONS_JTRWF_PROD_DB' : 'BALSONS_JTRWF_TEST_DB';
    ss = SpreadsheetApp.create(dbName);
    ssId = ss.getId();
  }

  // 2. Ensure all 29 tabs exist with exact headers
  const tabNames = Object.keys(SCHEMA_TABS);
  tabNames.forEach(function (tabName) {
    const headers = SCHEMA_TABS[tabName];
    let sheet = ss.getSheetByName(tabName);
    if (!sheet) {
      sheet = ss.insertSheet(tabName);
    }
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, headers.length)
        .setBackground('#006B7F')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold');
    } else {
      const existingHeaders = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
      if (existingHeaders.join('|') !== headers.join('|')) {
        throw new Error('Header mismatch on existing tab ' + tabName);
      }
    }
  });

  // Remove default Sheet1 if all 29 tabs exist and Sheet1 is empty
  const defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    ss.deleteSheet(defaultSheet);
  }

  // 3. Create restricted Drive storage folders
  const folderMap = ensureDriveFolders_(props, envMode, opts.driveRootFolderId);

  // 4. Configure ScriptProperties & sequence counters
  const propPatch = {
    ENV_MODE: envMode,
    PROJECT_CODE: 'JTRWF',
    PROD_SPREADSHEET_ID: ssId,
    DRIVE_ROOT_FOLDER_ID: folderMap.ROOT,
    DRIVE_BACKUP_FOLDER_ID: folderMap.BACKUP,
    DRIVE_FOLDER_HR: folderMap.HR,
    DRIVE_FOLDER_GATE: folderMap.GATE,
    DRIVE_FOLDER_STORES: folderMap.STORES,
    DRIVE_FOLDER_EQUIPMENT: folderMap.EQUIPMENT,
    DRIVE_FOLDER_HSE: folderMap.HSE,
    TIMEZONE: 'Asia/Kolkata',
    DATE_FORMAT: 'dd-MMM-yyyy HH:mm',
    SESSION_TIMEOUT_MIN: '30'
  };
  if (!props.getProperty('SESSION_HMAC_SECRET')) {
    propPatch.SESSION_HMAC_SECRET = Utilities.getUuid() + '-' + Utilities.getUuid();
  }
  const seqKeys = [
    'SEQ_USR', 'SEQ_EMP', 'SEQ_RC', 'SEQ_ATT', 'SEQ_GATE', 'SEQ_VEH', 'SEQ_PASS',
    'SEQ_STK', 'SEQ_TX', 'SEQ_DISC', 'SEQ_TOOL', 'SEQ_EQP', 'SEQ_MOV', 'SEQ_INSP',
    'SEQ_CERT', 'SEQ_HSE', 'SEQ_PERMIT', 'SEQ_APR', 'SEQ_ATTCH', 'SEQ_AUD',
    'SEQ_SYNC', 'SEQ_BKP', 'SEQ_HLTH'
  ];
  seqKeys.forEach(function (k) {
    if (!props.getProperty(k)) propPatch[k] = '0';
  });
  props.setProperties(propPatch, false);

  // 5. Seed approved configuration tabs ONLY (all operational tabs remain empty)
  seedApprovedConfig_(ss, props, ownerEmail, now, opts);

  return {
    ok: true,
    envMode: envMode,
    spreadsheetId: ssId,
    spreadsheetUrl: ss.getUrl(),
    tabCount: tabNames.length,
    driveRootFolderId: folderMap.ROOT,
    ownerEmail: ownerEmail
  };
}

function ensureDriveFolders_(props, envMode, explicitRootId) {
  let rootId = explicitRootId || props.getProperty('DRIVE_ROOT_FOLDER_ID');
  let rootFolder;
  if (rootId) {
    rootFolder = DriveApp.getFolderById(rootId);
  } else {
    const rootName = envMode === 'PROD' ? 'BALSONS_JTRWF_INTERNAL_STORAGE' : 'BALSONS_JTRWF_TEST_STORAGE';
    rootFolder = DriveApp.createFolder(rootName);
    rootFolder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    rootId = rootFolder.getId();
  }

  const result = { ROOT: rootId };
  Object.keys(DRIVE_SUBFOLDERS).forEach(function (key) {
    const subName = DRIVE_SUBFOLDERS[key];
    const existing = rootFolder.getFoldersByName(subName);
    let subFolder = existing.hasNext() ? existing.next() : rootFolder.createFolder(subName);
    subFolder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    result[key] = subFolder.getId();
  });
  return result;
}

function seedApprovedConfig_(ss, props, actorEmail, now, opts) {
  const rolesSheet = ss.getSheetByName('roles');
  if (rolesSheet.getLastRow() <= 1) {
    const rolesData = [
      ['ADMIN', 'Administrator', 'HOME,MY_WORKSPACE,HR,GATE,STORES,EQUIPMENT,HSE,ADMIN', 'System configuration, users, audit, backups, sync review', true],
      ['MGMT', 'Authorized Management', 'HOME,MY_WORKSPACE,HR,GATE,STORES,EQUIPMENT,HSE,ADMIN', 'Full administrator-level oversight and approvals across all portals', true],
      ['HR', 'HR & Manpower', 'HOME,MY_WORKSPACE,HR', 'Employee master, deployments, shifts, roll call, attendance reconciliation', true],
      ['SUPERVISOR', 'Site Supervisor', 'HOME,MY_WORKSPACE,HR', 'Supervisor shift roll call submission', true],
      ['GATE', 'Gate Security', 'HOME,MY_WORKSPACE,GATE', 'Gate entry/exit, offline capture, approved outward pass verification', true],
      ['STORES', 'Stores Staff', 'HOME,MY_WORKSPACE,STORES,EQUIPMENT', 'Consumables, Gate delivery receipts, tools & equipment custody', true],
      ['STORES_LEAD', 'Stores Lead', 'HOME,MY_WORKSPACE,STORES,EQUIPMENT', 'Stores operations + Level 1 outward movement approvals & controlled adjustments', true],
      ['SITE_INCHARGE', 'BALSONS Site In-charge', 'HOME,MY_WORKSPACE,STORES,EQUIPMENT', 'Level 2 approval for permanent transfer, disposal, and scrap', true],
      ['HSE', 'HSE Officer', 'HOME,MY_WORKSPACE,HSE,EQUIPMENT', 'Employee induction, asset inspections/certifications, client permit references', true]
    ];
    rolesSheet.getRange(2, 1, rolesData.length, 5).setValues(rolesData);
  }

  const permSheet = ss.getSheetByName('permissions');
  if (permSheet.getLastRow() <= 1) {
    const matrix = buildDefaultPermissionRows_(actorEmail, now);
    permSheet.getRange(2, 1, matrix.length, 7).setValues(matrix);
  }

  const settingsSheet = ss.getSheetByName('system_settings');
  if (settingsSheet.getLastRow() <= 1) {
    const settingsData = [
      ['PROJECT_CODE', 'JTRWF', 'GENERAL', 'Fixed BALSONS project code', actorEmail, now],
      ['TIMEZONE', 'Asia/Kolkata', 'GENERAL', 'Operational timezone', actorEmail, now],
      ['DATE_FORMAT', 'dd-MMM-yyyy HH:mm', 'GENERAL', 'Display date/time format', actorEmail, now],
      ['SESSION_TIMEOUT_MIN', '30', 'GENERAL', 'Inactivity session timeout in minutes', actorEmail, now],
      ['EXPIRY_WARNING_DAYS', '14', 'GENERAL', 'Days before expiry to flag EXPIRING_SOON', actorEmail, now],
      ['MAX_ATTACHMENT_BYTES', '5242880', 'ATTACHMENT', '5 MB max attachment size after compression', actorEmail, now],
      ['OFFLINE_BATCH_SIZE', '10', 'OFFLINE', 'Max offline transactions per sync request', actorEmail, now],
      ['BACKUP_RETENTION_DAILY', '30', 'BACKUP', 'Daily backup snapshots retained', actorEmail, now],
      ['PREFIX_EMP', 'EMP-JTRWF-', 'NUMBERING', 'Employee ID prefix', actorEmail, now],
      ['PREFIX_GATE', 'GATE-JTRWF-', 'NUMBERING', 'Gate movement ID prefix', actorEmail, now],
      ['PREFIX_PASS', 'PASS-JTRWF-', 'NUMBERING', 'Gate pass ID prefix', actorEmail, now],
      ['PREFIX_STK', 'STK-JTRWF-', 'NUMBERING', 'Store item ID prefix', actorEmail, now],
      ['PREFIX_TOOL', 'TOOL-JTRWF-', 'NUMBERING', 'Tool ID prefix', actorEmail, now],
      ['PREFIX_EQP', 'EQP-JTRWF-', 'NUMBERING', 'Equipment ID prefix', actorEmail, now],
      ['PREFIX_HSE', 'HSE-JTRWF-', 'NUMBERING', 'HSE record ID prefix', actorEmail, now],
      ['PREFIX_PERMIT', 'PERMIT-JTRWF-', 'NUMBERING', 'Client permit reference prefix', actorEmail, now]
    ];
    settingsSheet.getRange(2, 1, settingsData.length, 6).setValues(settingsData);
  }

  const listsSheet = ss.getSheetByName('controlled_lists');
  if (listsSheet.getLastRow() <= 1) {
    const listRows = [
      ['LST-0001', 'GATE_LOCATION', 'MAIN_GATE_1', 'Main Gate 1', 1, true, actorEmail, now],
      ['LST-0002', 'GATE_LOCATION', 'MATERIAL_GATE', 'Material Gate', 2, true, actorEmail, now],
      ['LST-0003', 'UNIT', 'NOS', 'Numbers (NOS)', 1, true, actorEmail, now],
      ['LST-0004', 'UNIT', 'KG', 'Kilograms (KG)', 2, true, actorEmail, now],
      ['LST-0005', 'UNIT', 'MTR', 'Meters (MTR)', 3, true, actorEmail, now],
      ['LST-0006', 'UNIT', 'BOX', 'Box (BOX)', 4, true, actorEmail, now],
      ['LST-0007', 'STORE_CATEGORY', 'PPE', 'PPE & Safety Gear', 1, true, actorEmail, now],
      ['LST-0008', 'STORE_CATEGORY', 'CONSUMABLE', 'Site Consumables', 2, true, actorEmail, now],
      ['LST-0009', 'STORE_LOCATION', 'MAIN_STORE', 'Main Site Store', 1, true, actorEmail, now],
      ['LST-0010', 'ASSET_CATEGORY', 'POWER_TOOL', 'Power Tools', 1, true, actorEmail, now],
      ['LST-0011', 'ASSET_CATEGORY', 'HEAVY_EQUIP', 'Heavy Equipment', 2, true, actorEmail, now],
      ['LST-0012', 'ASSET_CATEGORY', 'LIFTING_GEAR', 'Lifting & Rigging', 3, true, actorEmail, now],
      ['LST-0013', 'PERMIT_TYPE', 'HOT_WORK', 'Hot Work Permit', 1, true, actorEmail, now],
      ['LST-0014', 'PERMIT_TYPE', 'WORK_AT_HEIGHT', 'Work at Height Permit', 2, true, actorEmail, now],
      ['LST-0015', 'PERMIT_TYPE', 'CONFINED_SPACE', 'Confined Space Permit', 3, true, actorEmail, now],
      ['LST-0016', 'PERMIT_TYPE', 'EXCAVATION', 'Excavation Permit', 4, true, actorEmail, now],
      ['LST-0017', 'INDUCTION_TYPE', 'SITE_SAFETY_INDUCTION', 'JTRWF Site Safety Induction', 1, true, actorEmail, now],
      ['LST-0018', 'INSPECTION_TYPE', 'QUARTERLY_FITNESS', 'Quarterly Equipment Fitness', 1, true, actorEmail, now],
      ['LST-0019', 'DESIGNATION', 'SITE_ENGINEER', 'Site Engineer', 1, true, actorEmail, now],
      ['LST-0020', 'DESIGNATION', 'TECHNICIAN', 'Technician / Tradesman', 2, true, actorEmail, now],
      ['LST-0021', 'TRADE', 'CIVIL', 'Civil', 1, true, actorEmail, now],
      ['LST-0022', 'TRADE', 'MECHANICAL', 'Mechanical', 2, true, actorEmail, now],
      ['LST-0023', 'TRADE', 'ELECTRICAL', 'Electrical', 3, true, actorEmail, now]
    ];
    listsSheet.getRange(2, 1, listRows.length, 8).setValues(listRows);
  }

  const deptSheet = ss.getSheetByName('departments');
  if (deptSheet.getLastRow() <= 1) {
    const depts = [
      ['DEPT-0001', 'ADMIN', 'Administration', actorEmail, true, actorEmail, now, actorEmail, now],
      ['DEPT-0002', 'MGMT', 'Management', actorEmail, true, actorEmail, now, actorEmail, now],
      ['DEPT-0003', 'HR', 'HR & Manpower', actorEmail, true, actorEmail, now, actorEmail, now],
      ['DEPT-0004', 'GATE', 'Gate Security', actorEmail, true, actorEmail, now, actorEmail, now],
      ['DEPT-0005', 'STORES', 'Stores & Equipment', actorEmail, true, actorEmail, now, actorEmail, now],
      ['DEPT-0006', 'HSE', 'Health, Safety & Environment', actorEmail, true, actorEmail, now, actorEmail, now]
    ];
    deptSheet.getRange(2, 1, depts.length, 9).setValues(depts);
  }

  const usersSheet = ss.getSheetByName('users');
  if (usersSheet.getLastRow() <= 1 && actorEmail) {
    const initUserId = 'USR-JTRWF-0001';
    usersSheet.getRange(2, 1, 1, 15).setValues([[
      initUserId, actorEmail, 'BALSONS System Owner', 'ADMIN', 'ADMIN',
      'System Administrator', true, false, true, 'ACTIVE', now,
      actorEmail, now, actorEmail, now
    ]]);
    props.setProperty('SEQ_USR', '1');
    if (opts && opts.ownerPasscode && String(opts.ownerPasscode).length >= 8) {
      setUserPasscodeInternal_(initUserId, String(opts.ownerPasscode), false);
    }
  }
}

/**
 * Convenience helper for Apps Script Editor one-step TEST/PROD bootstrap.
 */
function initializeTestDatabase() {
  return setupEnvironment({ envMode: 'TEST' });
}

function initializeProdDatabase() {
  return setupEnvironment({ envMode: 'PROD' });
}

function setOwnerPasscodeFromEditor(rawPasscode) {
  if (!rawPasscode || String(rawPasscode).length < 8) {
    throw new Error('Passcode must be at least 8 characters. Or run generateInitialOwnerPasscode() from the editor Run button.');
  }
  setUserPasscodeInternal_('USR-JTRWF-0001', String(rawPasscode), false);
  return { ok: true, userId: 'USR-JTRWF-0001' };
}

/**
 * Parameterless helper for the Apps Script Editor Run button:
 * Generates a one-time 12-char temporary passcode, stores only its salted SHA-256 hash,
 * and logs the temporary passcode once in the Apps Script Execution Log.
 */
function generateInitialOwnerPasscode() {
  const tempPass = 'Bls-' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);
  setUserPasscodeInternal_('USR-JTRWF-0001', tempPass, true);
  Logger.log('ONE-TIME TEMPORARY PASSCODE for USR-JTRWF-0001 (change on first sign-in): ' + tempPass);
  return { ok: true, userId: 'USR-JTRWF-0001', message: 'Check Execution Log for your one-time temporary passcode.' };
}

function buildDefaultPermissionRows_(actorEmail, now) {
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
    SUPERVISOR: [
      'employees:READ', 'shifts:READ',
      'roll_call_records:READ', 'roll_call_records:CREATE', 'roll_call_records:UPDATE'
    ],
    GATE: [
      'employees:READ_CLEARANCE',
      'gate_movements:READ', 'gate_movements:CREATE', 'gate_movements:UPDATE', 'gate_movements:EXPORT',
      'vehicles:READ', 'vehicles:CREATE', 'vehicles:UPDATE',
      'gate_passes:READ', 'gate_passes:VERIFY_EXIT',
      'custody_movements:READ', 'tools:READ', 'equipment:READ', 'client_permits:READ',
      'sync_queue:READ', 'sync_queue:CREATE',
      'attachments:READ', 'attachments:CREATE'
    ],
    STORES: [
      'store_items:READ', 'store_items:CREATE', 'store_items:UPDATE', 'store_items:EXPORT',
      'stock_transactions:READ', 'stock_transactions:CREATE', 'stock_transactions:EXPORT',
      'delivery_discrepancies:READ', 'delivery_discrepancies:CREATE', 'delivery_discrepancies:UPDATE',
      'gate_movements:READ', 'gate_passes:READ', 'gate_passes:CREATE',
      'tools:READ', 'tools:CREATE', 'tools:UPDATE', 'tools:EXPORT',
      'equipment:READ', 'equipment:CREATE', 'equipment:UPDATE', 'equipment:EXPORT',
      'custody_movements:READ', 'custody_movements:CREATE', 'custody_movements:UPDATE', 'custody_movements:EXPORT',
      'inspections:READ', 'certifications:READ', 'client_permits:READ',
      'attachments:READ', 'attachments:CREATE'
    ],
    STORES_LEAD: [
      'store_items:READ', 'store_items:CREATE', 'store_items:UPDATE', 'store_items:EXPORT',
      'stock_transactions:READ', 'stock_transactions:CREATE', 'stock_transactions:ADJUST_CONTROLLED', 'stock_transactions:EXPORT',
      'delivery_discrepancies:READ', 'delivery_discrepancies:CREATE', 'delivery_discrepancies:UPDATE',
      'gate_movements:READ', 'gate_passes:READ', 'gate_passes:CREATE',
      'tools:READ', 'tools:CREATE', 'tools:UPDATE', 'tools:EXPORT',
      'equipment:READ', 'equipment:CREATE', 'equipment:UPDATE', 'equipment:EXPORT',
      'custody_movements:READ', 'custody_movements:CREATE', 'custody_movements:UPDATE', 'custody_movements:EXPORT',
      'approvals:READ', 'approvals:APPROVE_L1',
      'inspections:READ', 'certifications:READ', 'client_permits:READ',
      'attachments:READ', 'attachments:CREATE'
    ],
    SITE_INCHARGE: [
      'gate_passes:READ', 'custody_movements:READ', 'tools:READ', 'equipment:READ',
      'approvals:READ', 'approvals:APPROVE_L2', 'store_items:READ'
    ],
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
  let idx = 1;
  Object.keys(grants).forEach(function (roleCode) {
    grants[roleCode].forEach(function (entry) {
      const parts = entry.split(':');
      const permId = 'PERM-' + String(idx++).padStart(4, '0');
      rows.push([permId, roleCode, parts[0], parts[1], true, actorEmail, now]);
    });
  });
  return rows;
}
