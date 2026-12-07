/**
 * Triggers.gs
 * Scheduled background checks for expiries, overdue returns, and daily backups.
 */

function installDailyTriggers() {
  const existing = ScriptApp.getProjectTriggers();
  existing.forEach(function (t) { ScriptApp.deleteTrigger(t); });

  ScriptApp.newTrigger('dailyOperationsSweep').timeBased().everyDays(1).atHour(1).create();
  ScriptApp.newTrigger('scheduledDailyBackup').timeBased().everyDays(1).atHour(2).create();
  return { installed: 2 };
}

function scheduledDailyBackup() {
  return runBackup_(null, { notes: 'Automated daily 02:00 IST backup' });
}

function dailyOperationsSweep() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  try {
    const today = todayIso_();
    const now = nowIso_();

    // Flag overdue equipment/tool custody returns
    readTabObjects_('custody_movements').forEach(function (c) {
      if (c.status === 'ISSUED_OUT' && c.expected_return_date && String(c.expected_return_date).slice(0, 10) < today) {
        updateTabObject_('custody_movements', 'custody_id', c.custody_id, {
          status: 'OVERDUE', updated_by: 'SYSTEM_TRIGGER', updated_at: now
        });
      }
    });

    // Refresh expiry statuses on certifications & client permits
    readTabObjects_('certifications').forEach(function (cert) {
      if (cert.status === 'REVOKED') return;
      const next = computeValidityStatus_(cert.expiry_date);
      if (next !== cert.status) {
        updateTabObject_('certifications', 'cert_id', cert.cert_id, {
          status: next, updated_by: 'SYSTEM_TRIGGER', updated_at: now
        });
      }
    });

    readTabObjects_('client_permits').forEach(function (p) {
      if (p.validity_status === 'CLOSED') return;
      const computed = computeValidityStatus_(p.valid_to);
      const next = computed === 'VALID' ? 'VALID_REFERENCE' : computed;
      if (next !== p.validity_status) {
        updateTabObject_('client_permits', 'permit_id', p.permit_id, {
          validity_status: next, updated_by: 'SYSTEM_TRIGGER', updated_at: now
        });
      }
    });
  } finally {
    lock.releaseLock();
  }
}
