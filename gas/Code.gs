/**
 * Code.gs
 * Apps Script Web App entrypoint and central API router for BALSONS JTRWF.
 */

function doGet(e) {
  const template = HtmlService.createTemplateFromFile('ui_index');
  return template.evaluate()
    .setTitle('BALSONS JTRWF | Internal Operations Workspace')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Central RPC dispatcher called via google.script.run.apiDispatch(action, payload).
 */
function apiDispatch(action, payload) {
  try {
    const act = String(action || '').trim();
    const p = payload || {};

    // Public auth bootstrap / diagnostic routes (no data exposure)
    if (act === 'auth.probeIdentity') {
      return okResponse_(probeSessionIdentity());
    }
    if (act === 'auth.bootstrapStatus') {
      const props = PropertiesService.getScriptProperties();
      return okResponse_({
        initialized: Boolean(props.getProperty('PROD_SPREADSHEET_ID')),
        identityProbe: probeSessionIdentity()
      });
    }
    if (act === 'auth.signInWithGoogleToken') {
      return okResponse_(signInWithGoogleToken_(p));
    }
    if (act === 'auth.signInWithPasscode') {
      return okResponse_(signInWithPasscode_(p));
    }

    // All operational routes require verified individual active user
    const user = resolveAuthenticatedUser_(p);

    switch (act) {
      case 'auth.getSessionContext':
        return okResponse_(buildSessionContext_(user), user);
      case 'auth.changePasscode':
        return okResponse_(changeOwnPasscode_(user, p), user);

      // Home & Workspace
      case 'home.getOperationsHome':
        return okResponse_(getOperationsHome_(user, p), user);
      case 'home.getMyWorkspace':
        return okResponse_(getMyWorkspace_(user, p), user);
      case 'home.globalSearch':
        return okResponse_(globalSearch_(user, p), user);
      case 'export.generate':
        return okResponse_(exportRegister_(user, p), user);

      // Portal 1: HR & Manpower
      case 'hr.listEmployees':
        return okResponse_(listEmployees_(user, p), user);
      case 'hr.saveEmployee':
        return okResponse_(saveEmployee_(user, p), user);
      case 'hr.setEmployeeStatus':
        return okResponse_(setEmployeeStatus_(user, p), user);
      case 'hr.saveShift':
        return okResponse_(saveShift_(user, p), user);
      case 'hr.assignDeploymentShift':
        return okResponse_(assignDeploymentShift_(user, p), user);
      case 'hr.saveRollCall':
        return okResponse_(saveRollCall_(user, p), user);
      case 'hr.listRollCalls':
        return okResponse_(listRollCalls_(user, p), user);
      case 'hr.reconcileAttendance':
        return okResponse_(reconcileAttendance_(user, p), user);
      case 'hr.listAttendanceRecon':
        return okResponse_(listAttendanceRecon_(user, p), user);
      case 'hr.resolveAttendanceException':
        return okResponse_(resolveAttendanceException_(user, p), user);
      case 'hr.saveQualification':
        return okResponse_(saveQualification_(user, p), user);

      // Portal 2: Gate Entry Register & Sync
      case 'gate.getOfflineRefSnapshot':
        return okResponse_(getOfflineRefSnapshot_(user, p), user);
      case 'gate.listMovements':
        return okResponse_(listGateMovements_(user, p), user);
      case 'gate.searchReference':
        return okResponse_(searchGateReference_(user, p), user);
      case 'gate.recordEntry':
        return okResponse_(recordGateEntry_(user, p), user);
      case 'gate.recordExit':
        return okResponse_(recordGateExit_(user, p), user);
      case 'gate.verifyAndExitOutwardPass':
        return okResponse_(verifyAndExitOutwardPass_(user, p), user);
      case 'sync.syncOfflineBatch':
        return okResponse_(syncOfflineBatch_(user, p), user);

      // Portal 3: Stores
      case 'stores.listItems':
        return okResponse_(listStoreItems_(user, p), user);
      case 'stores.saveItemMaster':
        return okResponse_(saveItemMaster_(user, p), user);
      case 'stores.listAwaitingGateDeliveries':
        return okResponse_(listAwaitingGateDeliveries_(user, p), user);
      case 'stores.postReceipt':
        return okResponse_(postReceipt_(user, p), user);
      case 'stores.postStockTransaction':
        return okResponse_(postStockTransaction_(user, p), user);
      case 'stores.listTransactions':
        return okResponse_(listStockTransactions_(user, p), user);
      case 'stores.listDiscrepancies':
        return okResponse_(listDiscrepancies_(user, p), user);
      case 'stores.resolveDiscrepancy':
        return okResponse_(resolveDiscrepancy_(user, p), user);
      case 'stores.createOutwardPass':
        return okResponse_(createStoresOutwardPass_(user, p), user);
      case 'stores.listGatePasses':
        return okResponse_(listGatePasses_(user, p), user);

      // Portal 4: Tools, Equipment & Approvals
      case 'equipment.listAssets':
        return okResponse_(listAssets_(user, p), user);
      case 'equipment.saveAsset':
        return okResponse_(saveAsset_(user, p), user);
      case 'equipment.createMovement':
        return okResponse_(createCustodyMovement_(user, p), user);
      case 'equipment.listMovements':
        return okResponse_(listCustodyMovements_(user, p), user);
      case 'equipment.returnAsset':
        return okResponse_(returnAsset_(user, p), user);
      case 'equipment.logMaintenance':
        return okResponse_(logMaintenance_(user, p), user);
      case 'approvals.listPending':
        return okResponse_(listPendingApprovals_(user, p), user);
      case 'approvals.decide':
        return okResponse_(decideApproval_(user, p), user);

      // Portal 5: HSE
      case 'hse.listRecords':
        return okResponse_(listHseRecords_(user, p), user);
      case 'hse.saveEmployeeRecord':
        return okResponse_(saveEmployeeHseRecord_(user, p), user);
      case 'hse.listInspections':
        return okResponse_(listInspections_(user, p), user);
      case 'hse.saveAssetInspection':
        return okResponse_(saveAssetInspection_(user, p), user);
      case 'hse.listCertifications':
        return okResponse_(listCertifications_(user, p), user);
      case 'hse.listClientPermits':
        return okResponse_(listClientPermits_(user, p), user);
      case 'hse.saveClientPermit':
        return okResponse_(saveClientPermit_(user, p), user);

      // Attachments
      case 'files.uploadAttachment':
        return okResponse_(uploadAttachment_(user, p), user);
      case 'files.listAttachments':
        return okResponse_(listAttachmentsForRecord_(user, p), user);
      case 'files.getAttachmentPreview':
        return okResponse_(getAttachmentPreview_(user, p), user);

      // Portal 6: Administration
      case 'admin.listUsers':
        return okResponse_(listUsers_(user, p), user);
      case 'admin.saveUser':
        return okResponse_(saveUser_(user, p), user);
      case 'admin.setUserPasscode':
        return okResponse_(adminSetUserPasscode_(user, p), user);
      case 'admin.savePermission':
        return okResponse_(savePermission_(user, p), user);
      case 'admin.saveSetting':
        return okResponse_(saveSetting_(user, p), user);
      case 'admin.saveControlledList':
        return okResponse_(saveControlledList_(user, p), user);
      case 'admin.listAuditEvents':
        return okResponse_(listAuditEvents_(user, p), user);
      case 'admin.listSyncQueue':
        return okResponse_(listSyncQueue_(user, p), user);
      case 'admin.resolveSyncConflict':
        return okResponse_(resolveSyncConflict_(user, p), user);
      case 'admin.listBackupRuns':
        return okResponse_(listBackupRuns_(user, p), user);
      case 'admin.runBackup':
        return okResponse_(runBackup_(user, p), user);
      case 'admin.recordRestoreTest':
        return okResponse_(recordRestoreTest_(user, p), user);
      case 'admin.getSystemHealth':
        return okResponse_(getSystemHealth_(user, p), user);
      case 'admin.acknowledgeHealthAlert':
        return okResponse_(acknowledgeHealthAlert_(user, p), user);

      default:
        throw makeApiError_('NOT_FOUND', 'Unknown API action: ' + act);
    }
  } catch (err) {
    const code = err.apiCode || (String(err.message || '').indexOf('quota') !== -1 ? 'QUOTA_ERROR' : 'INTERNAL_ERROR');
    if (code === 'INTERNAL_ERROR' || code === 'QUOTA_ERROR') {
      logHealthError_(code === 'QUOTA_ERROR' ? 'QUOTA' : 'ERROR', 'apiDispatch:' + action, err.message, { stack: String(err.stack || '').slice(0, 400) });
    }
    return {
      ok: false,
      code: code,
      message: err.apiCode ? err.message : 'An unexpected error occurred. Please retry or contact Administration.',
      fieldErrors: err.fieldErrors || null
    };
  }
}

function okResponse_(data, user) {
  return {
    ok: true,
    code: 'OK',
    message: 'Success',
    data: data,
    meta: {
      serverTime: nowIso_(),
      actor: user ? user.email : null,
      role: user ? user.role_code : null
    }
  };
}
