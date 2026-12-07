/**
 * Audit.gs
 * Immutable append-only audit logger and role-gated reader.
 */

function logAudit_(ctx) {
  const c = ctx || {};
  const actor = c.actor || {};
  const auditId = nextId('AUD', Boolean(c.hasLock));
  const row = {
    audit_id: auditId,
    project_code: 'JTRWF',
    timestamp: nowIso_(),
    actor_email: actor.email || 'SYSTEM',
    actor_role: actor.role_code || 'SYSTEM',
    portal: c.portal || 'SYSTEM',
    action: c.action || 'UNKNOWN',
    entity_type: c.entityType || '',
    entity_id: c.entityId || '',
    old_summary: summarizeAuditValue_(c.oldSummary),
    new_summary: summarizeAuditValue_(c.newSummary),
    device_context: c.deviceContext || 'ONLINE'
  };
  insertTabObject_('audit_events', row);
  return row;
}

function summarizeAuditValue_(val) {
  if (val === undefined || val === null || val === '') return '';
  if (typeof val === 'string') return val.slice(0, 1500);
  return JSON.stringify(val).slice(0, 1500);
}

function listAuditEvents_(user, payload) {
  assertAuthorized_(user, 'audit_events', 'READ');
  const p = payload || {};
  return queryTab_('audit_events', {
    page: p.page,
    pageSize: p.pageSize,
    search: p.search,
    dateCol: 'timestamp',
    dateFrom: p.dateFrom,
    dateTo: p.dateTo,
    filterFn: function (row) {
      if (p.portal && row.portal !== p.portal) return false;
      if (p.entityType && row.entity_type !== p.entityType) return false;
      if (p.entityId && row.entity_id !== p.entityId) return false;
      return true;
    }
  });
}

function logHealthError_(severity, moduleName, message, context) {
  try {
    const id = nextId('HLTH', false);
    insertTabObject_('system_health', {
      health_id: id,
      timestamp: nowIso_(),
      severity: severity || 'ERROR',
      module: moduleName || 'Code',
      message: String(message || '').slice(0, 500),
      context_json: summarizeAuditValue_(context),
      acknowledged_by: '',
      acknowledged_at: ''
    });
  } catch (ignored) {
    // Prevent recursive logging failure
  }
}
