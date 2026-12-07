/**
 * IdGen.gs
 * Atomic, LockService-guarded sequence ID generator backed by PropertiesService.
 */

const ID_CONFIG = {
  USR:    { propKey: 'SEQ_USR',    prefixSetting: null,            defaultPrefix: 'USR-JTRWF-',    tab: 'users',                     col: 'user_id' },
  EMP:    { propKey: 'SEQ_EMP',    prefixSetting: 'PREFIX_EMP',    defaultPrefix: 'EMP-JTRWF-',    tab: 'employees',                 col: 'employee_id' },
  RC:     { propKey: 'SEQ_RC',     prefixSetting: null,            defaultPrefix: 'RC-JTRWF-',     tab: 'roll_call_records',         col: 'roll_call_id' },
  ATT:    { propKey: 'SEQ_ATT',    prefixSetting: null,            defaultPrefix: 'ATT-JTRWF-',    tab: 'attendance_reconciliation', col: 'recon_id' },
  GATE:   { propKey: 'SEQ_GATE',   prefixSetting: 'PREFIX_GATE',   defaultPrefix: 'GATE-JTRWF-',   tab: 'gate_movements',            col: 'gate_id' },
  VEH:    { propKey: 'SEQ_VEH',    prefixSetting: null,            defaultPrefix: 'VEH-JTRWF-',    tab: 'vehicles',                  col: 'vehicle_id' },
  PASS:   { propKey: 'SEQ_PASS',   prefixSetting: 'PREFIX_PASS',   defaultPrefix: 'PASS-JTRWF-',   tab: 'gate_passes',               col: 'pass_id' },
  STK:    { propKey: 'SEQ_STK',    prefixSetting: 'PREFIX_STK',    defaultPrefix: 'STK-JTRWF-',    tab: 'store_items',               col: 'item_id' },
  TX:     { propKey: 'SEQ_TX',     prefixSetting: null,            defaultPrefix: 'TX-JTRWF-',     tab: 'stock_transactions',        col: 'tx_id' },
  DISC:   { propKey: 'SEQ_DISC',   prefixSetting: null,            defaultPrefix: 'DISC-JTRWF-',   tab: 'delivery_discrepancies',    col: 'discrepancy_id' },
  TOOL:   { propKey: 'SEQ_TOOL',   prefixSetting: 'PREFIX_TOOL',   defaultPrefix: 'TOOL-JTRWF-',   tab: 'tools',                     col: 'asset_id' },
  EQP:    { propKey: 'SEQ_EQP',    prefixSetting: 'PREFIX_EQP',    defaultPrefix: 'EQP-JTRWF-',    tab: 'equipment',                 col: 'asset_id' },
  MOV:    { propKey: 'SEQ_MOV',    prefixSetting: null,            defaultPrefix: 'MOV-JTRWF-',    tab: 'custody_movements',         col: 'custody_id' },
  INSP:   { propKey: 'SEQ_INSP',   prefixSetting: null,            defaultPrefix: 'INSP-JTRWF-',   tab: 'inspections',               col: 'inspection_id' },
  CERT:   { propKey: 'SEQ_CERT',   prefixSetting: null,            defaultPrefix: 'CERT-JTRWF-',   tab: 'certifications',            col: 'cert_id' },
  HSE:    { propKey: 'SEQ_HSE',    prefixSetting: 'PREFIX_HSE',    defaultPrefix: 'HSE-JTRWF-',    tab: 'hse_records',               col: 'hse_id' },
  PERMIT: { propKey: 'SEQ_PERMIT', prefixSetting: 'PREFIX_PERMIT', defaultPrefix: 'PERMIT-JTRWF-', tab: 'client_permits',            col: 'permit_id' },
  APR:    { propKey: 'SEQ_APR',    prefixSetting: null,            defaultPrefix: 'APR-JTRWF-',    tab: 'approvals',                 col: 'approval_id' },
  ATTCH:  { propKey: 'SEQ_ATTCH',  prefixSetting: null,            defaultPrefix: 'ATTCH-JTRWF-',  tab: 'attachments',               col: 'attachment_id' },
  AUD:    { propKey: 'SEQ_AUD',    prefixSetting: null,            defaultPrefix: 'AUD-JTRWF-',    tab: 'audit_events',              col: 'audit_id' },
  SYNC:   { propKey: 'SEQ_SYNC',   prefixSetting: null,            defaultPrefix: 'SYNC-JTRWF-',   tab: 'sync_queue',                col: 'sync_id' },
  BKP:    { propKey: 'SEQ_BKP',    prefixSetting: null,            defaultPrefix: 'BKP-JTRWF-',    tab: 'backup_runs',               col: 'backup_id' },
  HLTH:   { propKey: 'SEQ_HLTH',   prefixSetting: null,            defaultPrefix: 'HLTH-JTRWF-',   tab: 'system_health',             col: 'health_id' }
};

/**
 * Generates next unique immutable ID. Must be called inside an active ScriptLock or acquires one.
 */
function nextId(entityKey, hasLock) {
  const cfg = ID_CONFIG[entityKey];
  if (!cfg) throw makeApiError_('VALIDATION_ERROR', 'Unknown ID entity: ' + entityKey);

  let localLock = null;
  if (!hasLock) {
    localLock = LockService.getScriptLock();
    if (!localLock.tryLock(10000)) {
      throw makeApiError_('LOCK_TIMEOUT', 'System busy allocating ID. Please retry.');
    }
  }

  try {
    const props = PropertiesService.getScriptProperties();
    const prefix = resolvePrefix_(cfg);
    let seq = parseInt(props.getProperty(cfg.propKey) || '0', 10);
    if (isNaN(seq) || seq < 0) seq = 0;

    // Floor check against existing IDs in target tab so duplicates never happen
    const existingIds = getColumnSet_(cfg.tab, cfg.col);
    let candidate;
    do {
      seq += 1;
      candidate = prefix + String(seq).padStart(4, '0');
    } while (existingIds[candidate]);

    props.setProperty(cfg.propKey, String(seq));
    return candidate;
  } finally {
    if (localLock) localLock.releaseLock();
  }
}

function resolvePrefix_(cfg) {
  if (!cfg.prefixSetting) return cfg.defaultPrefix;
  const rows = readTabObjects_('system_settings');
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].setting_key === cfg.prefixSetting && rows[i].setting_value) {
      return String(rows[i].setting_value);
    }
  }
  return cfg.defaultPrefix;
}

function getColumnSet_(tabName, colName) {
  const rows = readTabObjects_(tabName);
  const set = {};
  for (let i = 0; i < rows.length; i++) {
    const val = rows[i][colName];
    if (val) set[String(val)] = true;
  }
  return set;
}
