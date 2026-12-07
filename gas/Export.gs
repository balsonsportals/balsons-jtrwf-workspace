/**
 * Export.gs
 * Role-scoped CSV / XLSX / PDF export generator with mandatory audit logging.
 */

const EXPORT_RESOURCES = {
  employees: { tab: 'employees', portal: 'HR' },
  roll_call_records: { tab: 'roll_call_records', portal: 'HR' },
  attendance_reconciliation: { tab: 'attendance_reconciliation', portal: 'HR' },
  gate_movements: { tab: 'gate_movements', portal: 'GATE' },
  store_items: { tab: 'store_items', portal: 'STORES' },
  stock_transactions: { tab: 'stock_transactions', portal: 'STORES' },
  delivery_discrepancies: { tab: 'delivery_discrepancies', portal: 'STORES' },
  gate_passes: { tab: 'gate_passes', portal: 'STORES' },
  tools: { tab: 'tools', portal: 'EQUIPMENT' },
  equipment: { tab: 'equipment', portal: 'EQUIPMENT' },
  custody_movements: { tab: 'custody_movements', portal: 'EQUIPMENT' },
  inspections: { tab: 'inspections', portal: 'HSE' },
  certifications: { tab: 'certifications', portal: 'HSE' },
  hse_records: { tab: 'hse_records', portal: 'HSE' },
  client_permits: { tab: 'client_permits', portal: 'HSE' },
  audit_events: { tab: 'audit_events', portal: 'ADMIN' }
};

function exportRegister_(user, payload) {
  const p = payload || {};
  const register = String(p.register || '').trim();
  const format = String(p.format || 'CSV').toUpperCase();
  const cfg = EXPORT_RESOURCES[register];
  if (!cfg) throw makeApiError_('VALIDATION_ERROR', 'Unsupported export register: ' + register);
  if (['CSV', 'XLSX', 'PDF'].indexOf(format) === -1) {
    throw makeApiError_('VALIDATION_ERROR', 'Export format must be CSV, XLSX, or PDF.');
  }

  assertAuthorized_(user, register, 'READ');
  assertAuthorized_(user, register, 'EXPORT');

  const queryRes = queryTab_(cfg.tab, {
    page: 1,
    pageSize: 5000,
    search: p.search || '',
    dateCol: p.dateCol || null,
    dateFrom: p.dateFrom || null,
    dateTo: p.dateTo || null
  });
  if (queryRes.total > 5000) {
    throw makeApiError_('EXPORT_TOO_LARGE', 'Export exceeds 5,000 rows (' + queryRes.total + '). Apply a narrower date filter.');
  }

  const headers = SCHEMA_TABS[cfg.tab];
  const rows = queryRes.rows;
  const stamp = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyyMMdd_HHmm');
  const baseName = 'JTRWF_' + register + '_' + stamp;

  let mimeType;
  let base64;

  if (format === 'CSV') {
    const csvLines = [headers.join(',')].concat(rows.map(function (r) {
      return headers.map(function (h) {
        const s = String(r[h] !== undefined && r[h] !== null ? r[h] : '').replace(/"/g, '""');
        return '"' + s + '"';
      }).join(',');
    }));
    mimeType = 'text/csv';
    base64 = Utilities.base64Encode(Utilities.newBlob(csvLines.join('\r\n'), 'text/csv', baseName + '.csv').getBytes());
  } else {
    // Build temporary Google Sheet, convert via Drive export endpoint to XLSX or PDF, then delete temp file
    const tempSs = SpreadsheetApp.create(baseName);
    const sh = tempSs.getSheets()[0];
    const matrix = [headers].concat(rows.map(function (r) {
      return headers.map(function (h) { return r[h] !== undefined && r[h] !== null ? r[h] : ''; });
    }));
    sh.getRange(1, 1, matrix.length, headers.length).setValues(matrix);
    SpreadsheetApp.flush();

    const exportMime = format === 'XLSX'
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'application/pdf';
    const url = 'https://docs.google.com/feeds/download/spreadsheets/Export?key=' + tempSs.getId() + '&exportFormat=' + format.toLowerCase();
    const resp = UrlFetchApp.fetch(url, {
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
      muteHttpExceptions: true
    });
    DriveApp.getFileById(tempSs.getId()).setTrashed(true);
    if (resp.getResponseCode() !== 200) {
      throw makeApiError_('INTERNAL_ERROR', 'Could not generate ' + format + ' export.');
    }
    mimeType = exportMime;
    base64 = Utilities.base64Encode(resp.getContent());
  }

  logAudit_({
    actor: user,
    portal: cfg.portal,
    action: 'REGISTER_EXPORTED',
    entityType: register,
    entityId: format,
    newSummary: { rowCount: rows.length, search: p.search || '', dateFrom: p.dateFrom || '', dateTo: p.dateTo || '' }
  });

  return {
    fileName: baseName + '.' + format.toLowerCase(),
    mimeType: mimeType,
    base64: base64,
    rowCount: rows.length
  };
}
