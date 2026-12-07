/**
 * Sync.gs
 * Idempotent offline Gate batch synchronization engine (LockService-protected).
 */

function syncOfflineBatch_(user, payload) {
  assertAuthorized_(user, 'sync_queue', 'CREATE');
  const p = payload || {};
  const deviceId = String(p.device_id || '').trim();
  const items = Array.isArray(p.items) ? p.items : [];
  if (!deviceId || items.length === 0) {
    throw makeApiError_('VALIDATION_ERROR', 'device_id and non-empty items array are required.');
  }
  if (items.length > 25) {
    throw makeApiError_('VALIDATION_ERROR', 'Offline sync batch exceeds 25-item limit.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'Sync engine busy. Retrying shortly.');

  try {
    const existingSyncs = readTabObjects_('sync_queue');
    const syncByTx = {};
    existingSyncs.forEach(function (s) {
      if (s.local_tx_id) syncByTx[s.local_tx_id] = s;
    });

    // Sort chronologically so offline Entry -> Exit in the same batch resolves cleanly
    const sorted = items.slice().sort(function (a, b) {
      return String(a.original_event_time || '').localeCompare(String(b.original_event_time || ''));
    });

    const localToServerGate = {};
    const results = [];
    const now = nowIso_();

    sorted.forEach(function (item) {
      const localTxId = String(item.local_tx_id || '').trim();
      const op = String(item.operation || 'ENTRY').toUpperCase();
      const origTime = String(item.original_event_time || '').trim();
      if (!localTxId || !origTime) {
        results.push({ local_tx_id: localTxId || 'MISSING', status: 'FAILED', conflict_reason: 'Missing local_tx_id or original_event_time' });
        return;
      }

      // 1. Idempotency check
      if (syncByTx[localTxId]) {
        const prior = syncByTx[localTxId];
        logAudit_({
          actor: user, portal: 'GATE', action: 'OFFLINE_SYNC_DUPLICATE_IGNORED',
          entityType: 'sync_queue', entityId: prior.sync_id,
          newSummary: { local_tx_id: localTxId, server_gate_id: prior.server_gate_id },
          deviceContext: 'OFFLINE:' + deviceId, hasLock: true
        });
        results.push({
          local_tx_id: localTxId,
          status: 'DUPLICATE_IGNORED',
          server_gate_id: prior.server_gate_id || '',
          synced_at: prior.received_at
        });
        return;
      }

      const syncId = nextId('SYNC', true);
      const itemPayload = item.payload || {};
      const opts = { isOffline: true, localTxId: localTxId, deviceId: deviceId };

      try {
        let serverGateId = '';
        if (op === 'ENTRY') {
          itemPayload.entry_time = origTime;
          const res = createGateEntryCore_(user, itemPayload, opts);
          serverGateId = res.movement.gate_id;
          localToServerGate[localTxId] = serverGateId;
        } else if (op === 'EXIT') {
          const targetGateId = item.target_gate_id || (item.target_local_tx_id ? localToServerGate[item.target_local_tx_id] : '') || '';
          const res = closeGateMovementCore_(user, {
            gate_id: targetGateId,
            exit_time: origTime,
            remarks: itemPayload.remarks
          }, opts);
          serverGateId = res.movement.gate_id;
        } else if (op === 'OUTWARD_EXIT') {
          const res = verifyOutwardExitCore_(user, {
            pass_id: item.pass_id || itemPayload.pass_id,
            gate_location: itemPayload.gate_location,
            vehicle_number: itemPayload.vehicle_number,
            driver_name: itemPayload.driver_name,
            exit_time: origTime,
            remarks: itemPayload.remarks
          }, opts);
          serverGateId = res.movement.gate_id;
        } else {
          throw makeApiError_('VALIDATION_ERROR', 'Unsupported offline operation: ' + op);
        }

        const syncRec = {
          sync_id: syncId,
          local_tx_id: localTxId,
          device_id: deviceId,
          gate_user_email: user.email,
          movement_type: itemPayload.movement_type || op,
          original_event_time: origTime,
          received_at: now,
          payload_json: JSON.stringify(item),
          status: 'SYNCED',
          server_gate_id: serverGateId,
          conflict_reason: '',
          resolution_action: '',
          resolution_notes: '',
          resolved_by: '',
          resolved_at: ''
        };
        insertTabObject_('sync_queue', syncRec);
        syncByTx[localTxId] = syncRec;
        logAudit_({
          actor: user, portal: 'GATE', action: 'OFFLINE_SYNC_ACCEPTED',
          entityType: 'sync_queue', entityId: syncId,
          newSummary: { local_tx_id: localTxId, server_gate_id: serverGateId },
          deviceContext: 'OFFLINE:' + deviceId, hasLock: true
        });
        results.push({ local_tx_id: localTxId, status: 'SYNCED', server_gate_id: serverGateId, synced_at: now });
      } catch (itemErr) {
        const conflictReason = (itemErr.apiCode || 'ERROR') + ': ' + itemErr.message;
        const conflictRec = {
          sync_id: syncId,
          local_tx_id: localTxId,
          device_id: deviceId,
          gate_user_email: user.email,
          movement_type: itemPayload.movement_type || op,
          original_event_time: origTime,
          received_at: now,
          payload_json: JSON.stringify(item),
          status: 'CONFLICT',
          server_gate_id: '',
          conflict_reason: conflictReason,
          resolution_action: '',
          resolution_notes: '',
          resolved_by: '',
          resolved_at: ''
        };
        insertTabObject_('sync_queue', conflictRec);
        syncByTx[localTxId] = conflictRec;
        logAudit_({
          actor: user, portal: 'GATE', action: 'OFFLINE_SYNC_CONFLICT',
          entityType: 'sync_queue', entityId: syncId,
          newSummary: { local_tx_id: localTxId, reason: conflictReason },
          deviceContext: 'OFFLINE:' + deviceId, hasLock: true
        });
        results.push({ local_tx_id: localTxId, status: 'CONFLICT', conflict_reason: conflictReason, sync_id: syncId });
      }
    });

    return { results: results };
  } finally {
    lock.releaseLock();
  }
}
