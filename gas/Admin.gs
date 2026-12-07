/**
 * Admin.gs
 * Portal 6: Individual user accounts, permissions, settings, controlled lists, sync conflicts, backups, system health.
 */

function listUsers_(user, payload) {
  assertAuthorized_(user, 'users', 'READ');
  return queryTab_('users', { page: (payload && payload.page) || 1, pageSize: (payload && payload.pageSize) || 50, search: payload && payload.search });
}

function saveUser_(user, payload) {
  const p = payload || {};
  const isUpdate = Boolean(p.user_id);
  assertAuthorized_(user, 'users', isUpdate ? 'UPDATE' : 'CREATE');

  const email = validateIndividualEmail_(p.email);
  const fullName = String(p.full_name || '').trim();
  const roleCode = String(p.role_code || '').toUpperCase();
  const deptCode = String(p.department_code || '').toUpperCase();
  const status = String(p.status || 'ACTIVE').toUpperCase();

  if (!fullName || !roleCode || !deptCode) {
    throw makeApiError_('VALIDATION_ERROR', 'Full name, role, and department are required.');
  }
  if (!findTabObject_('roles', 'role_code', roleCode)) {
    throw makeApiError_('INVALID_ROLE', 'Invalid role code: ' + roleCode);
  }
  if (['ACTIVE', 'SUSPENDED', 'DEACTIVATED'].indexOf(status) === -1) {
    throw makeApiError_('VALIDATION_ERROR', 'Invalid user status.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy saving user.');

  try {
    const allUsers = readTabObjects_('users');
    if (allUsers.some(function (u) { return String(u.email).toLowerCase() === email && u.user_id !== p.user_id; })) {
      throw makeApiError_('DUPLICATE_USER', 'Email already provisioned: ' + email, { email: 'Already exists' });
    }
    const now = nowIso_();

    if (isUpdate) {
      const prev = findTabObject_('users', 'user_id', p.user_id);
      if (!prev) throw makeApiError_('NOT_FOUND', 'User not found.');
      const updated = updateTabObject_('users', 'user_id', p.user_id, {
        email: email,
        full_name: fullName,
        role_code: roleCode,
        department_code: deptCode,
        designation: String(p.designation || ''),
        is_stores_lead: Boolean(p.is_stores_lead),
        is_stores_backup: Boolean(p.is_stores_backup),
        is_site_incharge: Boolean(p.is_site_incharge),
        status: status,
        updated_by: user.email,
        updated_at: now
      });
      if (p.initial_passcode && String(p.initial_passcode).length >= 8) {
        setUserPasscodeInternal_(p.user_id, String(p.initial_passcode), true);
      }
      logAudit_({
        actor: user, portal: 'ADMIN',
        action: prev.status !== status ? 'USER_STATUS_CHANGED' : 'USER_UPDATED',
        entityType: 'users', entityId: p.user_id,
        oldSummary: { role: prev.role_code, status: prev.status },
        newSummary: { role: roleCode, status: status, is_stores_lead: updated.is_stores_lead },
        hasLock: true
      });
      return { user: updated };
    }

    const userId = nextId('USR', true);
    const rec = {
      user_id: userId,
      email: email,
      full_name: fullName,
      role_code: roleCode,
      department_code: deptCode,
      designation: String(p.designation || ''),
      is_stores_lead: Boolean(p.is_stores_lead),
      is_stores_backup: Boolean(p.is_stores_backup),
      is_site_incharge: Boolean(p.is_site_incharge),
      status: status,
      last_login_at: '',
      created_by: user.email,
      created_at: now,
      updated_by: user.email,
      updated_at: now
    };
    insertTabObject_('users', rec);
    if (p.initial_passcode && String(p.initial_passcode).length >= 8) {
      setUserPasscodeInternal_(userId, String(p.initial_passcode), true);
    }
    logAudit_({
      actor: user, portal: 'ADMIN', action: 'USER_CREATED',
      entityType: 'users', entityId: userId,
      newSummary: { email: email, role: roleCode, department: deptCode }, hasLock: true
    });
    return { user: rec };
  } finally {
    lock.releaseLock();
  }
}

function adminSetUserPasscode_(user, payload) {
  assertAuthorized_(user, 'users', 'UPDATE');
  const p = payload || {};
  const target = findTabObject_('users', 'user_id', p.user_id);
  if (!target) throw makeApiError_('NOT_FOUND', 'User not found.');
  const pass = String(p.passcode || '');
  if (pass.length < 8) {
    throw makeApiError_('VALIDATION_ERROR', 'Initial personal passcode must be at least 8 characters.');
  }
  setUserPasscodeInternal_(target.user_id, pass, true);
  logAudit_({
    actor: user, portal: 'ADMIN', action: 'USER_PASSCODE_PROVISIONED',
    entityType: 'users', entityId: target.user_id, newSummary: { targetEmail: target.email }
  });
  return { provisioned: true };
}

function savePermission_(user, payload) {
  assertAuthorized_(user, 'permissions', 'UPDATE');
  const p = payload || {};
  const roleCode = String(p.role_code || '').toUpperCase();
  const resource = String(p.resource || '').trim();
  const action = String(p.action || '').toUpperCase();
  const allowed = Boolean(p.allowed);
  if (!roleCode || !resource || !action) throw makeApiError_('VALIDATION_ERROR', 'role_code, resource, and action are required.');

  const all = readTabObjects_('permissions');
  const match = all.find(function (row) {
    return row.role_code === roleCode && row.resource === resource && row.action === action;
  });
  const now = nowIso_();
  let saved;
  if (match) {
    saved = updateTabObject_('permissions', 'permission_id', match.permission_id, {
      allowed: allowed, updated_by: user.email, updated_at: now
    });
  } else {
    saved = {
      permission_id: 'PERM-' + String(all.length + 1).padStart(4, '0'),
      role_code: roleCode, resource: resource, action: action,
      allowed: allowed, updated_by: user.email, updated_at: now
    };
    insertTabObject_('permissions', saved);
  }
  logAudit_({
    actor: user, portal: 'ADMIN', action: 'PERMISSION_UPDATED',
    entityType: 'permissions', entityId: saved.permission_id, newSummary: saved
  });
  return { permission: saved };
}

function saveSetting_(user, payload) {
  assertAuthorized_(user, 'system_settings', 'UPDATE');
  const p = payload || {};
  const key = String(p.setting_key || '').trim();
  const val = String(p.setting_value || '').trim();
  if (!key || !val) throw makeApiError_('VALIDATION_ERROR', 'setting_key and setting_value are required.');

  if (key.indexOf('SEQ_') === 0) {
    const num = parseInt(val, 10);
    const cur = parseInt(PropertiesService.getScriptProperties().getProperty(key) || '0', 10);
    if (isNaN(num) || num < cur) {
      throw makeApiError_('SEQUENCE_CONFLICT', 'Sequence counter cannot be set below current value (' + cur + ').');
    }
    PropertiesService.getScriptProperties().setProperty(key, String(num));
    logAudit_({
      actor: user, portal: 'ADMIN', action: 'SEQUENCE_CONFIG_UPDATED',
      entityType: 'system_settings', entityId: key, oldSummary: { val: cur }, newSummary: { val: num }
    });
    return { setting_key: key, setting_value: String(num) };
  }

  const existing = findTabObject_('system_settings', 'setting_key', key);
  const now = nowIso_();
  let saved;
  if (existing) {
    saved = updateTabObject_('system_settings', 'setting_key', key, {
      setting_value: val, updated_by: user.email, updated_at: now
    });
  } else {
    saved = {
      setting_key: key, setting_value: val,
      category: String(p.category || 'GENERAL').toUpperCase(),
      description: String(p.description || ''),
      updated_by: user.email, updated_at: now
    };
    insertTabObject_('system_settings', saved);
  }
  if (['TIMEZONE', 'DATE_FORMAT', 'SESSION_TIMEOUT_MIN', 'GOOGLE_OAUTH_CLIENT_ID'].indexOf(key) !== -1) {
    PropertiesService.getScriptProperties().setProperty(key, val);
  }
  logAudit_({
    actor: user, portal: 'ADMIN', action: 'SETTINGS_UPDATED',
    entityType: 'system_settings', entityId: key, newSummary: { val: val }
  });
  return { setting: saved };
}

function saveControlledList_(user, payload) {
  assertAuthorized_(user, 'controlled_lists', 'CREATE');
  const p = payload || {};
  const listType = String(p.list_type || '').trim().toUpperCase();
  const itemCode = String(p.item_code || '').trim().toUpperCase();
  const itemLabel = String(p.item_label || '').trim();
  if (!listType || !itemCode || !itemLabel) {
    throw makeApiError_('VALIDATION_ERROR', 'list_type, item_code, and item_label are required.');
  }
  const all = readTabObjects_('controlled_lists');
  if (all.some(function (l) { return l.list_type === listType && l.item_code === itemCode && l.list_id !== p.list_id; })) {
    throw makeApiError_('DUPLICATE_LIST_ITEM', 'Item already exists in ' + listType + ': ' + itemCode);
  }
  const now = nowIso_();
  let saved;
  if (p.list_id) {
    saved = updateTabObject_('controlled_lists', 'list_id', p.list_id, {
      list_type: listType, item_code: itemCode, item_label: itemLabel,
      sort_order: Number(p.sort_order || 1), is_active: p.is_active !== false,
      updated_by: user.email, updated_at: now
    });
  } else {
    saved = {
      list_id: 'LST-' + String(all.length + 1).padStart(4, '0'),
      list_type: listType, item_code: itemCode, item_label: itemLabel,
      sort_order: Number(p.sort_order || all.length + 1), is_active: true,
      updated_by: user.email, updated_at: now
    };
    insertTabObject_('controlled_lists', saved);
  }
  logAudit_({
    actor: user, portal: 'ADMIN', action: 'CONTROLLED_LIST_UPDATED',
    entityType: 'controlled_lists', entityId: saved.list_id, newSummary: saved
  });
  return { item: saved };
}

function listSyncQueue_(user, payload) {
  assertAuthorized_(user, 'sync_queue', 'READ');
  const p = payload || {};
  return queryTab_('sync_queue', {
    page: p.page, pageSize: p.pageSize, search: p.search,
    filterFn: function (r) {
      if (p.status && r.status !== p.status) return false;
      if (user.role_code === 'GATE' && r.gate_user_email !== user.email) return false;
      return true;
    }
  });
}

function resolveSyncConflict_(user, payload) {
  assertAuthorized_(user, 'sync_queue', 'UPDATE');
  const p = payload || {};
  const syncId = String(p.sync_id || '').trim();
  const action = String(p.resolution_action || '').toUpperCase();
  const notes = String(p.resolution_notes || '').trim();
  if (['ACCEPT_SERVER', 'APPLY_CLIENT_OVERRIDE', 'MARK_VOID'].indexOf(action) === -1) {
    throw makeApiError_('VALIDATION_ERROR', 'Invalid resolution_action.');
  }
  if (!notes) {
    throw makeApiError_('REASON_REQUIRED', 'Resolution notes are mandatory.', { resolution_notes: 'Required' });
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy resolving conflict.');

  try {
    const syncRec = findTabObject_('sync_queue', 'sync_id', syncId);
    if (!syncRec) throw makeApiError_('NOT_FOUND', 'Sync record not found.');
    if (syncRec.status !== 'CONFLICT' && syncRec.status !== 'FAILED') {
      throw makeApiError_('ALREADY_RESOLVED', 'Sync record is already ' + syncRec.status + '.');
    }

    let gateMovement = null;
    if (action === 'APPLY_CLIENT_OVERRIDE') {
      const origItem = JSON.parse(syncRec.payload_json || '{}');
      const gateUser = findTabObject_('users', 'email', syncRec.gate_user_email) || user;
      const itemPayload = origItem.payload || {};
      itemPayload.confirmDuplicate = true;
      if (String(origItem.operation).toUpperCase() === 'ENTRY') {
        itemPayload.entry_time = syncRec.original_event_time;
        gateMovement = createGateEntryCore_(gateUser, itemPayload, {
          isOffline: true, localTxId: syncRec.local_tx_id, deviceId: syncRec.device_id
        }).movement;
      } else if (String(origItem.operation).toUpperCase() === 'EXIT' && origItem.target_gate_id) {
        const mov = findTabObject_('gate_movements', 'gate_id', origItem.target_gate_id);
        if (mov) {
          gateMovement = updateTabObject_('gate_movements', 'gate_id', mov.gate_id, {
            exit_time: syncRec.original_event_time,
            exit_status: 'CLOSED',
            updated_by: user.email,
            updated_at: nowIso_()
          });
        }
      }
    }

    const now = nowIso_();
    const updatedSync = updateTabObject_('sync_queue', 'sync_id', syncId, {
      status: 'RESOLVED',
      server_gate_id: gateMovement ? gateMovement.gate_id : syncRec.server_gate_id,
      resolution_action: action,
      resolution_notes: notes,
      resolved_by: user.email,
      resolved_at: now
    });

    logAudit_({
      actor: user, portal: 'ADMIN', action: 'SYNC_CONFLICT_RESOLVED',
      entityType: 'sync_queue', entityId: syncId,
      oldSummary: { status: syncRec.status, conflict: syncRec.conflict_reason },
      newSummary: { action: action, notes: notes, server_gate_id: updatedSync.server_gate_id },
      hasLock: true
    });
    return { syncRecord: updatedSync, gateMovement: gateMovement };
  } finally {
    lock.releaseLock();
  }
}

function listBackupRuns_(user, payload) {
  assertAuthorized_(user, 'backup_runs', 'READ');
  return queryTab_('backup_runs', { page: (payload && payload.page) || 1, pageSize: (payload && payload.pageSize) || 25 });
}

function runBackup_(user, payload) {
  if (user) assertAuthorized_(user, 'backup_runs', 'CREATE');
  const props = PropertiesService.getScriptProperties();
  const ssId = props.getProperty('PROD_SPREADSHEET_ID');
  const backupFolderId = props.getProperty('DRIVE_BACKUP_FOLDER_ID');
  const started = nowIso_();
  const stamp = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd_HHmm');
  const bkpId = nextId('BKP', false);
  const runType = user ? 'MANUAL' : 'SCHEDULED';
  const actorEmail = user ? user.email : 'SYSTEM_TRIGGER';

  try {
    const folder = DriveApp.getFolderById(backupFolderId);
    const copyFile = DriveApp.getFileById(ssId).makeCopy('JTRWF_BACKUP_' + stamp, folder);
    copyFile.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);

    const counts = {};
    Object.keys(SCHEMA_TABS).forEach(function (tab) {
      counts[tab] = Math.max(0, getTabSheet_(tab).getLastRow() - 1);
    });
    const manifestBlob = Utilities.newBlob(JSON.stringify({
      backup_id: bkpId, timestamp: started, source_spreadsheet_id: ssId, counts: counts
    }, null, 2), 'application/json', 'JTRWF_BACKUP_MANIFEST_' + stamp + '.json');
    folder.createFile(manifestBlob).setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);

    const rec = {
      backup_id: bkpId,
      run_type: runType,
      triggered_by: actorEmail,
      started_at: started,
      completed_at: nowIso_(),
      status: 'SUCCESS',
      backup_drive_file_id: copyFile.getId(),
      test_restore_sheet_id: '',
      record_counts_json: JSON.stringify(counts),
      notes: (payload && payload.notes) || 'Backup completed cleanly'
    };
    insertTabObject_('backup_runs', rec);
    logAudit_({
      actor: user || { email: 'SYSTEM_TRIGGER', role_code: 'SYSTEM' },
      portal: 'ADMIN', action: 'BACKUP_EXECUTED',
      entityType: 'backup_runs', entityId: bkpId, newSummary: { file_id: copyFile.getId() }
    });
    return { backupRun: rec };
  } catch (err) {
    const failRec = {
      backup_id: bkpId, run_type: runType, triggered_by: actorEmail,
      started_at: started, completed_at: nowIso_(), status: 'FAILED',
      backup_drive_file_id: '', test_restore_sheet_id: '', record_counts_json: '', notes: String(err.message || err)
    };
    insertTabObject_('backup_runs', failRec);
    logHealthError_('QUOTA', 'Admin.runBackup', err.message, { backup_id: bkpId });
    logAudit_({
      actor: user || { email: 'SYSTEM_TRIGGER', role_code: 'SYSTEM' },
      portal: 'ADMIN', action: 'BACKUP_FAILED', entityType: 'backup_runs', entityId: bkpId, newSummary: { error: err.message }
    });
    throw makeApiError_('QUOTA_ERROR', 'Backup failed: ' + err.message);
  }
}

function recordRestoreTest_(user, payload) {
  assertAuthorized_(user, 'backup_runs', 'CREATE');
  const p = payload || {};
  const prodId = PropertiesService.getScriptProperties().getProperty('PROD_SPREADSHEET_ID');
  const testSheetId = String(p.test_restore_sheet_id || '').trim();
  const status = String(p.status || 'VERIFIED').toUpperCase();
  if (!testSheetId) throw makeApiError_('VALIDATION_ERROR', 'test_restore_sheet_id is required.');
  if (testSheetId === prodId) {
    throw makeApiError_('CANNOT_RESTORE_OVER_PROD', 'Restore verification must target a separate test Spreadsheet copy, never Production.');
  }

  const testSs = SpreadsheetApp.openById(testSheetId);
  const counts = {};
  Object.keys(SCHEMA_TABS).forEach(function (tab) {
    const sh = testSs.getSheetByName(tab);
    counts[tab] = sh ? Math.max(0, sh.getLastRow() - 1) : -1;
  });

  const rec = {
    backup_id: nextId('BKP', false),
    run_type: 'RESTORE_TEST',
    triggered_by: user.email,
    started_at: nowIso_(),
    completed_at: nowIso_(),
    status: status === 'FAILED' ? 'FAILED' : 'VERIFIED',
    backup_drive_file_id: String(p.backup_drive_file_id || ''),
    test_restore_sheet_id: testSheetId,
    record_counts_json: JSON.stringify(counts),
    notes: String(p.notes || 'Test restore verified')
  };
  insertTabObject_('backup_runs', rec);
  logAudit_({
    actor: user, portal: 'ADMIN', action: 'RESTORE_TEST_LOGGED',
    entityType: 'backup_runs', entityId: rec.backup_id, newSummary: { test_restore_sheet_id: testSheetId, status: rec.status }
  });
  return { backupRun: rec };
}

function getSystemHealth_(user, payload) {
  assertAuthorized_(user, 'system_health', 'READ');
  const alerts = queryTab_('system_health', { page: (payload && payload.page) || 1, pageSize: (payload && payload.pageSize) || 50 });
  const counts = {};
  Object.keys(SCHEMA_TABS).forEach(function (tab) {
    counts[tab] = Math.max(0, getTabSheet_(tab).getLastRow() - 1);
  });
  return { alerts: alerts, recordCounts: counts, envMode: PropertiesService.getScriptProperties().getProperty('ENV_MODE') || 'TEST' };
}

function acknowledgeHealthAlert_(user, payload) {
  assertAuthorized_(user, 'system_health', 'UPDATE');
  const healthId = String((payload && payload.health_id) || '').trim();
  const updated = updateTabObject_('system_health', 'health_id', healthId, {
    acknowledged_by: user.email, acknowledged_at: nowIso_()
  });
  logAudit_({ actor: user, portal: 'ADMIN', action: 'SYSTEM_HEALTH_ACK', entityType: 'system_health', entityId: healthId });
  return { alert: updated };
}
