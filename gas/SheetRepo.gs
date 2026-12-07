/**
 * SheetRepo.gs
 * Data access layer for the 29-tab Google Sheets workbook.
 */

let _ssCache = null;

function getDb_() {
  if (_ssCache) return _ssCache;
  const ssId = PropertiesService.getScriptProperties().getProperty('PROD_SPREADSHEET_ID');
  if (!ssId) {
    throw makeApiError_('INTERNAL_ERROR', 'Database Spreadsheet ID is not configured.');
  }
  _ssCache = SpreadsheetApp.openById(ssId);
  return _ssCache;
}

function getTabSheet_(tabName) {
  const sheet = getDb_().getSheetByName(tabName);
  if (!sheet) {
    throw makeApiError_('INTERNAL_ERROR', 'Missing required register tab: ' + tabName);
  }
  return sheet;
}

/**
 * Reads all rows from a tab as plain JS objects keyed by Row 1 headers.
 */
function readTabObjects_(tabName) {
  const sheet = getTabSheet_(tabName);
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return [];

  const values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = values[0].map(function (h) { return String(h).trim(); });
  const out = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    if (row.every(function (v) { return v === '' || v === null; })) continue;
    const obj = { _rowIndex: r + 1 };
    for (let c = 0; c < headers.length; c++) {
      let cell = row[c];
      if (cell instanceof Date) cell = cell.toISOString();
      obj[headers[c]] = cell;
    }
    out.push(obj);
  }
  return out;
}

/**
 * Appends one object row matching exact Row 1 headers.
 */
function insertTabObject_(tabName, obj) {
  const sheet = getTabSheet_(tabName);
  const headers = SCHEMA_TABS[tabName];
  const row = headers.map(function (h) {
    return obj[h] !== undefined && obj[h] !== null ? obj[h] : '';
  });
  sheet.appendRow(row);
  return obj;
}

/**
 * Updates an existing row located by keyCol === keyVal.
 */
function updateTabObject_(tabName, keyCol, keyVal, patch) {
  const sheet = getTabSheet_(tabName);
  const headers = SCHEMA_TABS[tabName];
  const keyIdx = headers.indexOf(keyCol);
  if (keyIdx < 0) throw makeApiError_('INTERNAL_ERROR', 'Invalid key column ' + keyCol);

  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) throw makeApiError_('NOT_FOUND', tabName + ' record not found: ' + keyVal);

  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  for (let i = 0; i < values.length; i++) {
    if (String(values[i][keyIdx]) === String(keyVal)) {
      const updated = values[i].slice();
      headers.forEach(function (h, c) {
        if (patch[h] !== undefined) {
          updated[c] = patch[h] === null ? '' : patch[h];
        }
      });
      sheet.getRange(i + 2, 1, 1, headers.length).setValues([updated]);
      const result = {};
      headers.forEach(function (h, c) {
        let cell = updated[c];
        if (cell instanceof Date) cell = cell.toISOString();
        result[h] = cell;
      });
      return result;
    }
  }
  throw makeApiError_('NOT_FOUND', tabName + ' record not found: ' + keyVal);
}

/**
 * Finds first matching row by keyCol === keyVal, or null.
 */
function findTabObject_(tabName, keyCol, keyVal) {
  const rows = readTabObjects_(tabName);
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][keyCol]) === String(keyVal)) return rows[i];
  }
  return null;
}

/**
 * Server-side pagination, search, status, and date-range filter helper.
 */
function queryTab_(tabName, opts) {
  const o = opts || {};
  const page = Math.max(1, parseInt(o.page || '1', 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(o.pageSize || '25', 10) || 25));
  let rows = readTabObjects_(tabName);

  if (o.filterFn) {
    rows = rows.filter(o.filterFn);
  }
  if (o.search) {
    const q = String(o.search).trim().toLowerCase();
    rows = rows.filter(function (row) {
      return Object.keys(row).some(function (k) {
        if (k === '_rowIndex') return false;
        return String(row[k] || '').toLowerCase().indexOf(q) !== -1;
      });
    });
  }
  if (o.dateCol && (o.dateFrom || o.dateTo)) {
    const from = o.dateFrom ? String(o.dateFrom).slice(0, 10) : null;
    const to = o.dateTo ? String(o.dateTo).slice(0, 10) : null;
    if (from && to && from > to) {
      throw makeApiError_('VALIDATION_ERROR', 'Start date cannot be after end date.');
    }
    rows = rows.filter(function (row) {
      const val = String(row[o.dateCol] || '').slice(0, 10);
      if (!val) return false;
      if (from && val < from) return false;
      if (to && val > to) return false;
      return true;
    });
  }

  // Default newest-first when timestamps exist
  if (!o.preserveOrder) {
    rows.reverse();
  }

  const total = rows.length;
  const start = (page - 1) * pageSize;
  const sliced = rows.slice(start, start + pageSize).map(stripInternalRowMeta_);
  return { rows: sliced, total: total, page: page, pageSize: pageSize };
}

function stripInternalRowMeta_(obj) {
  const clean = {};
  Object.keys(obj).forEach(function (k) {
    if (k !== '_rowIndex') clean[k] = obj[k];
  });
  return clean;
}

function nowIso_() {
  return new Date().toISOString();
}

function makeApiError_(code, message, fieldErrors) {
  const err = new Error(message);
  err.apiCode = code;
  err.fieldErrors = fieldErrors || null;
  return err;
}
