/**
 * Approvals.gs
 * Unified 1-tier (Stores Lead / Backup) & 2-tier (Stores Lead + BALSONS Site In-charge) approval engine.
 */

function createOutwardPassCore_(user, p) {
  const cat = String(p.pass_category || 'ROUTINE_OUTWARD').toUpperCase();
  if (['ROUTINE_OUTWARD', 'PERMANENT_TRANSFER', 'DISPOSAL', 'SCRAP'].indexOf(cat) === -1) {
    throw makeApiError_('VALIDATION_ERROR', 'Invalid outward pass category: ' + cat);
  }
  if (!String(p.item_summary || '').trim() || !String(p.destination || '').trim() || !String(p.carrier_or_custodian || '').trim()) {
    throw makeApiError_('VALIDATION_ERROR', 'Item summary, destination, and carrier/custodian are required.');
  }

  const reqApprovals = cat === 'ROUTINE_OUTWARD' ? 1 : 2;
  const now = nowIso_();
  const passId = nextId('PASS', true);

  const pass = {
    pass_id: passId,
    project_code: 'JTRWF',
    pass_type: String(p.pass_type || 'MATERIAL').toUpperCase(),
    pass_category: cat,
    source_ref_id: String(p.source_ref_id || ''),
    item_summary: String(p.item_summary).trim(),
    destination: String(p.destination).trim(),
    carrier_or_custodian: String(p.carrier_or_custodian).trim(),
    vehicle_number: String(p.vehicle_number || '').trim().toUpperCase(),
    required_approvals: reqApprovals,
    approval_count: 0,
    status: 'PENDING_L1',
    expected_return_date: String(p.expected_return_date || ''),
    gate_exit_id: '',
    exited_at: '',
    exited_by: '',
    created_by: user.email,
    created_at: now,
    updated_by: user.email,
    updated_at: now
  };
  insertTabObject_('gate_passes', pass);

  const approvals = [];
  const apr1 = {
    approval_id: nextId('APR', true),
    target_type: 'GATE_PASS',
    target_id: passId,
    tier: 'L1_STORES_LEAD',
    decision: 'PENDING',
    approver_email: '',
    decided_at: '',
    comments: '',
    created_at: now
  };
  insertTabObject_('approvals', apr1);
  approvals.push(apr1);

  if (reqApprovals === 2) {
    const apr2 = {
      approval_id: nextId('APR', true),
      target_type: 'GATE_PASS',
      target_id: passId,
      tier: 'L2_SITE_INCHARGE',
      decision: 'PENDING',
      approver_email: '',
      decided_at: '',
      comments: '',
      created_at: now
    };
    insertTabObject_('approvals', apr2);
    approvals.push(apr2);
  }

  logAudit_({
    actor: user, portal: 'STORES', action: 'OUTWARD_PASS_CREATED',
    entityType: 'gate_passes', entityId: passId,
    newSummary: { category: cat, required_approvals: reqApprovals, destination: pass.destination }, hasLock: true
  });
  return { pass: pass, approvals: approvals };
}

function listPendingApprovals_(user, payload) {
  const canL1 = hasPermission_(user, 'approvals', 'APPROVE_L1');
  const canL2 = hasPermission_(user, 'approvals', 'APPROVE_L2');
  const canRead = hasPermission_(user, 'approvals', 'READ');
  if (!canL1 && !canL2 && !canRead) return { rows: [] };

  const allApr = readTabObjects_('approvals');
  const passes = readTabObjects_('gate_passes');
  const passMap = {};
  passes.forEach(function (gp) { passMap[gp.pass_id] = gp; });

  const pending = allApr.filter(function (a) {
    if (a.decision !== 'PENDING') return false;
    const pass = passMap[a.target_id];
    if (!pass || pass.status === 'REJECTED' || pass.status === 'CANCELLED') return false;
    if (a.tier === 'L1_STORES_LEAD') return pass.status === 'PENDING_L1' && (canL1 || canRead);
    if (a.tier === 'L2_SITE_INCHARGE') return pass.status === 'PENDING_L2' && (canL2 || canRead);
    return false;
  }).map(function (a) {
    const row = stripInternalRowMeta_(a);
    row.pass = passMap[a.target_id] ? stripInternalRowMeta_(passMap[a.target_id]) : null;
    return row;
  });

  return { rows: pending };
}

function decideApproval_(user, payload) {
  const p = payload || {};
  const approvalId = String(p.approval_id || '').trim();
  const decision = String(p.decision || '').toUpperCase();
  const comments = String(p.comments || '').trim();

  if (['APPROVED', 'REJECTED'].indexOf(decision) === -1) {
    throw makeApiError_('VALIDATION_ERROR', 'Decision must be APPROVED or REJECTED.');
  }
  if (decision === 'REJECTED' && !comments) {
    throw makeApiError_('REASON_REQUIRED', 'Comments are mandatory when rejecting an approval.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw makeApiError_('LOCK_TIMEOUT', 'System busy recording approval.');

  try {
    const apr = findTabObject_('approvals', 'approval_id', approvalId);
    if (!apr) throw makeApiError_('NOT_FOUND', 'Approval record not found.');
    if (apr.decision !== 'PENDING') {
      throw makeApiError_('INVALID_APPROVAL_STATE', 'Approval has already been decided: ' + apr.decision);
    }

    if (apr.tier === 'L1_STORES_LEAD') {
      assertAuthorized_(user, 'approvals', 'APPROVE_L1');
    } else if (apr.tier === 'L2_SITE_INCHARGE') {
      assertAuthorized_(user, 'approvals', 'APPROVE_L2');
    } else {
      throw makeApiError_('FORBIDDEN', 'Unknown approval tier.');
    }

    const pass = findTabObject_('gate_passes', 'pass_id', apr.target_id);
    if (!pass) throw makeApiError_('NOT_FOUND', 'Target gate pass not found.');
    if (apr.tier === 'L2_SITE_INCHARGE' && pass.status !== 'PENDING_L2') {
      throw makeApiError_('INVALID_APPROVAL_STATE', 'Level 1 Stores Lead approval must complete before Level 2 Site In-charge.');
    }

    const now = nowIso_();
    const updatedApr = updateTabObject_('approvals', 'approval_id', approvalId, {
      decision: decision,
      approver_email: user.email,
      decided_at: now,
      comments: comments
    });

    let nextPassStatus;
    let nextCustStatus;
    let newCount = Number(pass.approval_count || 0);

    if (decision === 'REJECTED') {
      nextPassStatus = 'REJECTED';
      nextCustStatus = 'REJECTED';
    } else {
      newCount += 1;
      if (newCount >= Number(pass.required_approvals || 1)) {
        nextPassStatus = 'APPROVED';
        nextCustStatus = 'APPROVED';
      } else {
        nextPassStatus = 'PENDING_L2';
        nextCustStatus = 'PENDING_L2';
      }
    }

    updateTabObject_('gate_passes', 'pass_id', pass.pass_id, {
      approval_count: newCount,
      status: nextPassStatus,
      updated_by: user.email,
      updated_at: now
    });

    if (pass.pass_type === 'TOOL_EQUIPMENT' && pass.source_ref_id) {
      const cust = findTabObject_('custody_movements', 'custody_id', pass.source_ref_id);
      if (cust) {
        updateTabObject_('custody_movements', 'custody_id', cust.custody_id, {
          status: nextCustStatus,
          updated_by: user.email,
          updated_at: now
        });
        if (decision === 'REJECTED') {
          const assetTab = cust.asset_class === 'TOOL' ? 'tools' : 'equipment';
          updateTabObject_(assetTab, 'asset_id', cust.asset_id, {
            status: 'AVAILABLE',
            current_custody_id: '',
            updated_by: user.email,
            updated_at: now
          });
        }
      }
    }

    logAudit_({
      actor: user, portal: 'STORES',
      action: decision === 'APPROVED' ? 'APPROVAL_GRANTED' : 'APPROVAL_REJECTED',
      entityType: 'gate_passes', entityId: pass.pass_id,
      oldSummary: { status: pass.status },
      newSummary: { tier: apr.tier, decision: decision, nextPassStatus: nextPassStatus, comments: comments },
      hasLock: true
    });

    return { approval: updatedApr, targetStatus: nextPassStatus };
  } finally {
    lock.releaseLock();
  }
}
