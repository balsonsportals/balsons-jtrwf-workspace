/**
 * app/app.js
 * BALSONS JTRWF Branded Workspace Controller:
 * Operations Home, My Workspace, and all 6 Departmental Portals.
 */
(function (global) {
  'use strict';

  const Api = global.BalsonsApi;
  const UI = global.BalsonsUI;
  const Offline = global.BalsonsOfflineStore;

  const State = {
    ctx: null,
    route: 'HOME',
    subTab: {},
    filters: {},
    online: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
    pendingSyncCount: 0,
    lastRefSyncAt: null,
    cachedSnapshot: null
  };

  function el(id) { return document.getElementById(id); }

  function showAlert(msg, type, targetId) {
    const box = el(targetId || 'globalAlert');
    if (!box) return;
    if (!msg) { box.innerHTML = ''; return; }
    const cls = type === 'err' ? 'err' : (type === 'warn' ? 'warn' : (type === 'ok' ? 'ok' : 'info'));
    box.innerHTML = '<div class="banner ' + cls + '"><span>' + UI.esc(msg) + '</span><button class="btn btn-sm" type="button" onclick="this.parentElement.remove()">✕</button></div>';
  }

  function canPerm(resource, action) {
    if (!State.ctx || !State.ctx.user) return false;
    const role = State.ctx.user.role_code;
    if (role === 'ADMIN' || role === 'MGMT') return true;
    if (resource === 'approvals' && action === 'APPROVE_L1' && (State.ctx.user.is_stores_lead === true || String(State.ctx.user.is_stores_lead).toUpperCase() === 'TRUE' || State.ctx.user.is_stores_backup === true || String(State.ctx.user.is_stores_backup).toUpperCase() === 'TRUE')) return true;
    if (resource === 'approvals' && action === 'APPROVE_L2' && (State.ctx.user.is_site_incharge === true || String(State.ctx.user.is_site_incharge).toUpperCase() === 'TRUE')) return true;
    return (State.ctx.permissions || []).some(function (p) {
      return (p.resource === '*' || p.resource === resource) && (p.action === '*' || p.action === action);
    });
  }

  function listOptions(listType) {
    return (State.ctx && State.ctx.controlledLists || []).filter(function (l) { return l.list_type === listType; });
  }

  function buildSelectOptions(items, valKey, labelKey, selectedVal) {
    return items.map(function (it) {
      const v = typeof it === 'string' ? it : it[valKey];
      const lbl = typeof it === 'string' ? it : it[labelKey];
      return '<option value="' + UI.esc(v) + '"' + (v === selectedVal ? ' selected' : '') + '>' + UI.esc(lbl) + '</option>';
    }).join('');
  }

  function startIstClock() {
    const update = function () {
      const box = el('istClock');
      if (!box) return;
      try {
        box.textContent = new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit', month: 'short', year: 'numeric',
          hour: '2-digit', minute: '2-digit', hour12: true
        }).format(new Date()) + ' IST';
      } catch (e) {
        box.textContent = new Date().toLocaleString();
      }
    };
    update();
    setInterval(update, 30000);
  }

  function updateConnectivityUi() {
    const pill = el('connStatusPill');
    if (pill) {
      pill.textContent = State.online ? '● Online' : '⚠ Offline';
      pill.classList.toggle('offline', !State.online);
    }
    const banner = el('gateOfflineBanner');
    if (banner) {
      const showBanner = !State.online || State.pendingSyncCount > 0;
      banner.classList.toggle('hidden', !showBanner);
      el('gateOfflineText').textContent = (State.online ? 'ONLINE' : 'OFFLINE MODE') +
        ' | Last Ref Sync: ' + (State.lastRefSyncAt ? State.lastRefSyncAt.slice(0, 19).replace('T', ' ') : 'Not synced') +
        ' | Pending Queue: ' + State.pendingSyncCount;
    }
  }

  function refreshOfflineMeta() {
    return Promise.all([
      Offline.listPendingTx().catch(function () { return []; }),
      Offline.getMeta('last_ref_sync_at').catch(function () { return null; }),
      Offline.getRefSnapshot().catch(function () { return null; })
    ]).then(function (res) {
      State.pendingSyncCount = res[0].filter(function (t) { return t.local_status !== 'SYNCED'; }).length;
      State.lastRefSyncAt = res[1];
      State.cachedSnapshot = res[2];
      updateConnectivityUi();
    });
  }

  function syncOfflineQueueNow(silent) {
    if (!State.online) {
      if (!silent) showAlert('Cannot sync while offline. Queued records remain safely stored locally.', 'warn');
      return Promise.resolve();
    }
    return Offline.listPendingTx().then(function (all) {
      const toSend = all.filter(function (t) { return t.local_status === 'PENDING_SYNC' || t.local_status === 'FAILED_RETRY'; });
      if (toSend.length === 0) {
        if (!silent) showAlert('No pending offline transactions to synchronize.', 'info');
        return refreshOfflineMeta();
      }
      return Offline.getOrCreateDeviceId().then(function (deviceId) {
        return Api.call('sync.syncOfflineBatch', { device_id: deviceId, items: toSend.slice(0, 10) }).then(function (resp) {
          const results = (resp.data && resp.data.results) || [];
          const updates = results.map(function (r) {
            const tx = toSend.find(function (t) { return t.local_tx_id === r.local_tx_id; });
            if (!tx) return Promise.resolve();
            if (r.status === 'SYNCED' || r.status === 'DUPLICATE_IGNORED') {
              tx.local_status = 'SYNCED';
              tx.server_gate_id = r.server_gate_id || tx.server_gate_id;
              return Offline.updatePendingTx(tx).then(function () {
                return uploadDeferredBlobs(tx.local_tx_id, tx.server_gate_id);
              });
            }
            tx.local_status = 'CONFLICT';
            tx.conflict_reason = r.conflict_reason || 'Conflict flagged';
            return Offline.updatePendingTx(tx);
          });
          return Promise.all(updates).then(function () {
            if (canPerm('gate_movements', 'READ')) {
              return Api.call('gate.getOfflineRefSnapshot', { device_id: deviceId }).then(function (snapRes) {
                return Offline.saveRefSnapshot(snapRes.data);
              }).catch(function () {});
            }
          }).then(refreshOfflineMeta).then(function () {
            showAlert('Offline batch synchronized (' + results.length + ' item(s) processed).', 'ok');
            if (State.route === 'GATE') renderCurrentRoute();
          });
        });
      });
    }).catch(function (err) {
      showAlert('Sync deferred: ' + (err.message || 'Server unavailable'), 'warn');
    });
  }

  function uploadDeferredBlobs(localTxId, serverGateId) {
    if (!serverGateId) return Promise.resolve();
    return Offline.listPendingBlobs().then(function (blobs) {
      const matching = (blobs || []).filter(function (b) { return b.local_tx_id === localTxId; });
      return Promise.all(matching.map(function (b) {
        return Api.call('files.uploadAttachment', {
          linked_type: 'GATE_MOVEMENT',
          linked_id: serverGateId,
          file_name: b.file_name,
          mime_type: b.mime_type,
          base64Data: b.compressed_base64,
          visibility: 'INTERNAL_PORTAL'
        }).then(function () {
          return Offline.removePendingBlob(b.local_blob_id);
        }).catch(function () {});
      }));
    });
  }

  function openChangePasscodeDrawer(isMandatory) {
    UI.openDrawer(isMandatory ? 'Set Your Personal Passcode' : 'Change Personal Passcode',
      '<p style="font-size:13px;color:#52627A;margin-top:0;">' +
      (isMandatory
        ? 'You signed in with a one-time temporary passcode. Please set your permanent personal passcode (minimum 8 characters).'
        : 'Update your individual BALSONS JTRWF passcode (minimum 8 characters).') + '</p>' +
      '<form id="changePassForm" class="form-grid" style="grid-template-columns:1fr;">' +
      '<div class="field"><label>Current Passcode *</label><input name="currentPasscode" type="password" required /></div>' +
      '<div class="field"><label>New Personal Passcode (min 8 chars) *</label><input name="newPasscode" type="password" minlength="8" required /></div>' +
      '<button class="btn btn-primary" type="submit">Update Personal Passcode</button></form>',
      function () {
        el('changePassForm').addEventListener('submit', function (ev) {
          ev.preventDefault();
          const fd = new FormData(ev.target);
          Api.call('auth.changePasscode', {
            currentPasscode: fd.get('currentPasscode'),
            newPasscode: fd.get('newPasscode')
          }).then(function () {
            UI.closeDrawer();
            showAlert('Personal passcode updated successfully.', 'ok');
          }).catch(function (err) { showAlert(err.message, 'err'); });
        });
      });
  }

  // ---- Bootstrap & Login ----
  function boot() {
    bindGlobalEvents();
    startIstClock();
    Offline.requestPersistence();
    refreshOfflineMeta();

    Api.call('auth.getSessionContext', {}).then(function (res) {
      onAuthenticated(res.data);
    }).catch(function () {
      el('loginView').classList.remove('hidden');
      el('appShell').classList.add('hidden');
      el('loginMockHint').classList.toggle('hidden', Api.isGasEnv());
      el('loginEnvPill').textContent = Api.isGasEnv() ? 'APPS SCRIPT' : 'LOCAL MOCK';
    });
  }

  function onAuthenticated(ctx) {
    State.ctx = ctx;
    el('loginView').classList.add('hidden');
    el('appShell').classList.remove('hidden');
    el('userLabel').textContent = ctx.user.full_name + ' (' + ctx.user.role_code + ')';

    const env = String(ctx.envMode || 'PROD').toUpperCase();
    const badge = el('envModeBadge');
    badge.textContent = env;
    badge.classList.remove('prod', 'test');
    badge.classList.add(env === 'PROD' ? 'prod' : 'test');

    document.querySelectorAll('#sidebarNav .nav-btn[data-res]').forEach(function (btn) {
      const res = btn.getAttribute('data-res');
      const allowed = canPerm(res, 'READ') || (res === 'employees' && canPerm('employees', 'READ_CLEARANCE'));
      btn.classList.toggle('hidden', !allowed);
    });

    if (canPerm('gate_movements', 'READ') && State.online) {
      Offline.getOrCreateDeviceId().then(function (deviceId) {
        return Api.call('gate.getOfflineRefSnapshot', { device_id: deviceId });
      }).then(function (res) {
        return Offline.saveRefSnapshot(res.data).then(refreshOfflineMeta);
      }).catch(function () {});
    }

    Api.call('home.getMyWorkspace', {}).then(function (ws) {
      const cnt = (ws.data.pendingApprovals || []).length + (ws.data.overdueItems || []).length + (ws.data.syncAlerts || []).length;
      el('myWsBadge').textContent = String(cnt);
    }).catch(function () {});

    navigate('HOME');
  }

  function bindGlobalEvents() {
    el('loginForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const email = el('loginEmail').value.trim();
      const passcode = el('loginPasscode').value;
      Api.call('auth.signInWithPasscode', { email: email, passcode: passcode }).then(function (res) {
        Api.setAuthToken(res.data.token);
        showAlert('', 'info', 'loginAlert');
        onAuthenticated(res.data.context);
        if (res.data.mustChangePasscode) {
          openChangePasscodeDrawer(true);
        }
      }).catch(function (err) {
        showAlert(err.message || 'Sign-in failed', 'err', 'loginAlert');
      });
    });

    el('changePassTopBtn').addEventListener('click', function () {
      openChangePasscodeDrawer(false);
    });

    el('signOutBtn').addEventListener('click', function () {
      Api.setAuthToken('');
      State.ctx = null;
      el('appShell').classList.add('hidden');
      el('loginView').classList.remove('hidden');
    });

    el('navToggleBtn').addEventListener('click', function () {
      el('sidebarNav').classList.toggle('collapsed');
    });

    document.querySelectorAll('#sidebarNav .nav-btn[data-route]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        navigate(btn.getAttribute('data-route'));
      });
    });

    document.querySelectorAll('.mobile-bar button[data-quick-route]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        navigate(btn.getAttribute('data-quick-route'));
      });
    });

    el('drawerCloseBtn').addEventListener('click', UI.closeDrawer);
    el('syncNowBannerBtn').addEventListener('click', function () { syncOfflineQueueNow(false); });

    const gsInput = el('globalSearchInput');
    const gsDrop = el('globalSearchDropdown');
    let searchTimer = null;
    gsInput.addEventListener('input', function () {
      clearTimeout(searchTimer);
      const q = gsInput.value.trim();
      if (q.length < 2) { gsDrop.classList.add('hidden'); return; }
      searchTimer = setTimeout(function () {
        Api.call('home.globalSearch', { query: q }).then(function (res) {
          const items = (res.data && res.data.results) || [];
          if (items.length === 0) {
            gsDrop.innerHTML = '<div class="search-item"><span>No matches found</span></div>';
          } else {
            gsDrop.innerHTML = items.map(function (it) {
              return '<div class="search-item" data-portal="' + UI.esc(it.portal) + '"><span>' + UI.esc(it.label) + '</span><span class="badge info">' + UI.esc(it.portal) + '</span></div>';
            }).join('');
            gsDrop.querySelectorAll('.search-item[data-portal]').forEach(function (row) {
              row.addEventListener('click', function () {
                gsDrop.classList.add('hidden');
                navigate(row.getAttribute('data-portal'));
              });
            });
          }
          gsDrop.classList.remove('hidden');
        }).catch(function () {});
      }, 250);
    });

    document.addEventListener('click', function (evt) {
      if (!evt.target.closest('.global-search')) {
        gsDrop.classList.add('hidden');
      }
    });

    global.addEventListener('online', function () {
      State.online = true;
      updateConnectivityUi();
      syncOfflineQueueNow(true);
    });
    global.addEventListener('offline', function () {
      State.online = false;
      updateConnectivityUi();
    });
  }

  function navigate(route, subTab, filter) {
    State.route = route;
    if (subTab) State.subTab[route] = subTab;
    if (filter) State.filters[route] = filter;
    document.querySelectorAll('#sidebarNav .nav-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-route') === route);
    });
    const labels = {
      HOME: 'Operations Home',
      MY_WORKSPACE: 'My Workspace',
      HR: '1. HR & Manpower',
      GATE: '2. Gate Entry Register',
      STORES: '3. Stores',
      EQUIPMENT: '4. Tools & Equipment',
      HSE: '5. HSE',
      ADMIN: '6. Administration'
    };
    el('breadcrumb').textContent = 'BALSONS JTRWF > ' + (labels[route] || route);
    showAlert('');
    renderCurrentRoute();
  }

  function renderCurrentRoute() {
    const view = el('viewContainer');
    view.innerHTML = '<div class="card">Loading BALSONS JTRWF workspace...</div>';
    switch (State.route) {
      case 'HOME': return renderHome(view);
      case 'MY_WORKSPACE': return renderMyWorkspace(view);
      case 'HR': return renderHrPortal(view);
      case 'GATE': return renderGatePortal(view);
      case 'STORES': return renderStoresPortal(view);
      case 'EQUIPMENT': return renderEquipmentPortal(view);
      case 'HSE': return renderHsePortal(view);
      case 'ADMIN': return renderAdminPortal(view);
      default: view.innerHTML = '<div class="card">Unknown route</div>';
    }
  }

  function openAttachmentModal(linkedType, linkedId) {
    UI.openDrawer('Attachments — ' + linkedId, '<div id="attContent">Loading...</div>', function () {
      Api.call('files.listAttachments', { linked_type: linkedType, linked_id: linkedId }).then(function (res) {
        const list = res.data || [];
        let html = '<form id="attUploadForm" class="card"><h3>Upload Photo / PDF</h3><div class="form-grid">';
        html += '<div class="field"><label>Select File (JPG/PNG/PDF, max 5MB)</label><input id="attFileInput" type="file" accept="image/jpeg,image/png,application/pdf" capture="environment" required /></div>';
        html += '<div class="field"><label>Visibility</label><select id="attVis"><option value="INTERNAL_PORTAL">Internal Portal</option><option value="RESTRICTED_HR_HSE">Restricted HR/HSE</option></select></div>';
        html += '</div><div class="btn-row" style="margin-top:10px;"><button type="submit" class="btn btn-primary">Upload Attachment</button></div></form>';
        html += UI.renderTable([
          { label: 'ID', key: 'attachment_id' },
          { label: 'File', key: 'file_name' },
          { label: 'Type', key: 'mime_type' },
          { label: 'Uploaded By', key: 'uploaded_by' }
        ], list, {
          emptyText: 'No attachments linked yet.',
          actionsHtml: function (r) {
            return '<button class="btn btn-sm" data-preview-att="' + UI.esc(r.attachment_id) + '">Preview</button>';
          }
        }) + '<div id="attPreviewBox" style="margin-top:12px;"></div>';

        const box = el('attContent');
        box.innerHTML = html;
        el('attUploadForm').addEventListener('submit', function (e) {
          e.preventDefault();
          const file = el('attFileInput').files[0];
          if (!file) return;
          UI.readAndCompressFile(file).then(function (comp) {
            return Api.call('files.uploadAttachment', {
              linked_type: linkedType,
              linked_id: linkedId,
              file_name: comp.file_name,
              mime_type: comp.mime_type,
              base64Data: comp.base64Data,
              visibility: el('attVis').value
            });
          }).then(function () {
            openAttachmentModal(linkedType, linkedId);
          }).catch(function (err) {
            showAlert(err.message || 'Upload failed', 'err');
          });
        });

        box.querySelectorAll('[data-preview-att]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            Api.call('files.getAttachmentPreview', { attachment_id: btn.getAttribute('data-preview-att') }).then(function (pRes) {
              const d = pRes.data;
              if (d.mime_type === 'application/pdf') {
                el('attPreviewBox').innerHTML = '<iframe src="' + d.dataUrl + '" style="width:100%;height:340px;border:1px solid #ccc;"></iframe>';
              } else {
                el('attPreviewBox').innerHTML = '<img src="' + d.dataUrl + '" alt="' + UI.esc(d.file_name) + '" style="max-width:100%;border-radius:6px;" />';
              }
            }).catch(function (err) { showAlert(err.message, 'err'); });
          });
        });
      });
    });
  }

  function exportBtnHandler(register, format) {
    Api.call('export.generate', { register: register, format: format }).then(function (res) {
      UI.downloadBase64File(res.data.fileName, res.data.mimeType, res.data.base64);
      showAlert('Exported ' + res.data.rowCount + ' row(s) as ' + format + '.', 'ok');
    }).catch(function (err) {
      showAlert(err.message || 'Export failed', 'err');
    });
  }

  // ---- Screen 1: Operations Home ----
  function renderHome(view) {
    Api.call('home.getOperationsHome', {}).then(function (res) {
      const k = res.data.kpis || {};
      const q = res.data.attentionQueue || [];
      const cards = [
        { key: 'activeManpower', label: 'Active Manpower', route: 'HR', tone: '' },
        { key: 'insideSiteNow', label: 'Inside Site Now', route: 'GATE', tone: 'tone-ok' },
        { key: 'openGateMovements', label: 'Open Gate Movements', route: 'GATE', tone: '' },
        { key: 'receiptsAwaitingVerification', label: 'Receipts Awaiting Stores', route: 'STORES', tone: 'tone-warn' },
        { key: 'lowStockItems', label: 'Low-Stock Items', route: 'STORES', tone: 'tone-warn' },
        { key: 'issuedEquipment', label: 'Issued Equipment', route: 'EQUIPMENT', tone: '' },
        { key: 'overdueReturns', label: 'Overdue Returns', route: 'EQUIPMENT', tone: 'tone-err' },
        { key: 'expiringCredentials', label: 'Expiring Credentials', route: 'HR', tone: 'tone-warn' },
        { key: 'activeClientPermits', label: 'Active Client Permits', route: 'HSE', tone: 'tone-ok' },
        { key: 'hseAttention', label: 'HSE Attention', route: 'HSE', tone: 'tone-warn' },
        { key: 'syncAlerts', label: 'Sync Alerts', route: 'ADMIN', tone: 'tone-err' }
      ].filter(function (c) { return k[c.key] !== undefined; });

      let html = UI.portalHero(
        'BALSONS JTRWF Operations Command Center',
        'Welcome, ' + State.ctx.user.full_name + ' (' + State.ctx.user.role_code + ') — Live operational status across permitted registers.',
        '<button class="btn" id="printHomeBtn">Print View</button><button class="btn btn-primary" id="refreshHomeBtn">↻ Refresh</button>'
      );

      html += '<div class="kpi-grid">' + cards.map(function (c) {
        return '<div class="kpi-card ' + c.tone + '" data-nav="' + c.route + '">' +
          '<div class="kpi-label">' + UI.esc(c.label) + '</div>' +
          '<div class="kpi-val">' + UI.esc(k[c.key]) + '</div>' +
          '<div class="kpi-hint">Open register →</div>' +
          '</div>';
      }).join('') + '</div>';

      const quickActions = [
        { label: 'Record Gate Entry / Exit', route: 'GATE', res: 'gate_movements', act: 'CREATE' },
        { label: 'Verify Stores Material Receipt', route: 'STORES', res: 'stock_transactions', act: 'CREATE' },
        { label: 'Issue / Move Tools & Equipment', route: 'EQUIPMENT', res: 'custody_movements', act: 'CREATE' },
        { label: 'Onboard Employee / Reconcile Attendance', route: 'HR', res: 'employees', act: 'CREATE' },
        { label: 'Log Client Permit Reference / Inspection', route: 'HSE', res: 'client_permits', act: 'CREATE' },
        { label: 'Manage Users, Audit & Backups', route: 'ADMIN', res: 'users', act: 'READ' }
      ].filter(function (qa) { return canPerm(qa.res, qa.act); });

      html += '<div class="home-split">';
      html += '<div class="card"><div class="card-head"><h2>Attention Queue</h2><span class="badge info">' + q.length + ' items</span></div>' +
        UI.renderTable([
          { label: 'Type', key: 'type' },
          { label: 'Portal', render: function (r) { return UI.statusBadge(r.portal); } },
          { label: 'Record', key: 'title' },
          { label: 'Detail', key: 'detail' },
          { label: 'Status', render: function (r) { return UI.statusBadge(r.status); } }
        ], q, {
          emptyText: 'All operational queues are clear. Registers start empty at launch.',
          actionsHtml: function (r) { return '<button class="btn btn-sm" data-nav="' + UI.esc(r.portal) + '">Open</button>'; }
        }) + '</div>';

      html += '<div class="card"><h2>Quick Actions</h2><div class="quick-action-grid">' +
        quickActions.map(function (qa) {
          return '<button class="quick-action-btn" data-nav="' + qa.route + '"><span>' + UI.esc(qa.label) + '</span><span>→</span></button>';
        }).join('') +
        '<button class="quick-action-btn" data-nav="MY_WORKSPACE"><span>View My Pending Approvals &amp; Tasks</span><span>→</span></button>' +
        '</div></div></div>';

      view.innerHTML = html;
      el('refreshHomeBtn').addEventListener('click', function () { renderHome(view); });
      el('printHomeBtn').addEventListener('click', function () { global.print(); });
      view.querySelectorAll('[data-nav]').forEach(function (elBtn) {
        elBtn.addEventListener('click', function () { navigate(elBtn.getAttribute('data-nav')); });
      });
    }).catch(function (err) {
      view.innerHTML = '<div class="banner err">' + UI.esc(err.message) + '</div>';
    });
  }

  // ---- My Workspace ----
  function renderMyWorkspace(view) {
    Api.call('home.getMyWorkspace', {}).then(function (res) {
      const d = res.data;
      let html = UI.portalHero('My Workspace', 'Assigned outward approvals, overdue equipment returns, and offline sync alerts.');

      html += '<div class="card"><div class="card-head"><h2>Pending Approvals (' + d.pendingApprovals.length + ')</h2></div>' + UI.renderTable([
        { label: 'Approval ID', key: 'approval_id' },
        { label: 'Tier', key: 'tier' },
        { label: 'Pass ID', render: function (r) { return UI.esc(r.pass ? r.pass.pass_id : r.target_id); } },
        { label: 'Category', render: function (r) { return UI.esc(r.pass ? r.pass.pass_category : ''); } },
        { label: 'Item / Destination', render: function (r) { return UI.esc(r.pass ? (r.pass.item_summary + ' → ' + r.pass.destination) : ''); } }
      ], d.pendingApprovals, {
        emptyText: 'No pending approvals assigned to your role.',
        actionsHtml: function (r) {
          return '<button class="btn btn-sm btn-primary" data-apr-ok="' + UI.esc(r.approval_id) + '">Approve</button> ' +
            '<button class="btn btn-sm btn-danger" data-apr-rej="' + UI.esc(r.approval_id) + '">Reject</button>';
        }
      }) + '</div>';

      html += '<div class="card"><h2>Overdue Equipment Returns (' + d.overdueItems.length + ')</h2>' + UI.renderTable([
        { label: 'Custody ID', key: 'custody_id' },
        { label: 'Asset', key: 'asset_id' },
        { label: 'Custodian', key: 'custodian_name' },
        { label: 'Due Date', key: 'expected_return_date' }
      ], d.overdueItems, { emptyText: 'No overdue returns.' }) + '</div>';

      html += '<div class="card"><h2>Sync Exceptions (' + d.syncAlerts.length + ')</h2>' + UI.renderTable([
        { label: 'Sync ID', key: 'sync_id' },
        { label: 'Device', key: 'device_id' },
        { label: 'Status', render: function (r) { return UI.statusBadge(r.status); } },
        { label: 'Reason', key: 'conflict_reason' }
      ], d.syncAlerts, { emptyText: 'No sync conflicts.' }) + '</div>';

      view.innerHTML = html;
      view.querySelectorAll('[data-apr-ok]').forEach(function (b) {
        b.addEventListener('click', function () {
          Api.call('approvals.decide', { approval_id: b.getAttribute('data-apr-ok'), decision: 'APPROVED' })
            .then(function () { showAlert('Approval granted.', 'ok'); renderMyWorkspace(view); })
            .catch(function (e) { showAlert(e.message, 'err'); });
        });
      });
      view.querySelectorAll('[data-apr-rej]').forEach(function (b) {
        b.addEventListener('click', function () {
          const aid = b.getAttribute('data-apr-rej');
          UI.openReasonDrawer({
            title: 'Reject Approval ' + aid,
            description: 'Rejection comments are mandatory and recorded in the BALSONS audit trail.',
            submitLabel: 'Confirm Rejection',
            danger: true,
            onSubmit: function (comments) {
              Api.call('approvals.decide', { approval_id: aid, decision: 'REJECTED', comments: comments })
                .then(function () { showAlert('Approval rejected.', 'warn'); renderMyWorkspace(view); })
                .catch(function (e) { showAlert(e.message, 'err'); });
            }
          });
        });
      });
    });
  }

  // ---- Portal 1: HR & Manpower ----
  function renderHrPortal(view) {
    const tab = State.subTab.HR || 'EMPLOYEES';
    let actions = '<button class="btn" id="hrPrintBtn">Print</button>';
    if (canPerm('employees', 'EXPORT')) actions += '<button class="btn btn-primary" id="hrExportBtn">Export CSV</button>';
    let html = UI.portalHero('Portal 1 — HR & Manpower', 'Employee onboarding, deployments, supervisor roll call, and Gate vs. Roll Call attendance reconciliation.', actions);

    html += '<div class="tabs">' +
      '<button class="tab-btn ' + (tab === 'EMPLOYEES' ? 'active' : '') + '" data-hr-tab="EMPLOYEES">Employee Master</button>' +
      '<button class="tab-btn ' + (tab === 'SHIFTS' ? 'active' : '') + '" data-hr-tab="SHIFTS">Shifts &amp; Roll Call</button>' +
      '<button class="tab-btn ' + (tab === 'RECON' ? 'active' : '') + '" data-hr-tab="RECON">Gate vs Roll Call Reconciliation</button>' +
      '</div><div id="hrBody"></div>';
    view.innerHTML = html;
    el('hrPrintBtn').addEventListener('click', function () { global.print(); });
    if (el('hrExportBtn')) el('hrExportBtn').addEventListener('click', function () { exportBtnHandler('employees', 'CSV'); });
    view.querySelectorAll('[data-hr-tab]').forEach(function (b) {
      b.addEventListener('click', function () { State.subTab.HR = b.getAttribute('data-hr-tab'); renderHrPortal(view); });
    });

    const body = el('hrBody');
    if (tab === 'EMPLOYEES') {
      const searchVal = State.filters.HR_SEARCH || '';
      Api.call('hr.listEmployees', { page: 1, pageSize: 100, search: searchVal }).then(function (res) {
        const emps = res.data.rows || [];
        let h = '';
        if (canPerm('employees', 'CREATE')) {
          h += '<form id="hrEmpForm" class="card"><h3>Onboard Employee</h3><div class="form-grid">' +
            '<div class="field"><label>Employee Code *</label><input name="employee_code" required placeholder="BSL-001" /></div>' +
            '<div class="field"><label>Full Name *</label><input name="full_name" required /></div>' +
            '<div class="field"><label>Mobile *</label><input name="mobile" required /></div>' +
            '<div class="field"><label>Department *</label><select name="department_code">' + buildSelectOptions(State.ctx.departments, 'department_code', 'department_name', 'HR') + '</select></div>' +
            '<div class="field"><label>Designation *</label><select name="designation">' + buildSelectOptions(listOptions('DESIGNATION'), 'item_label', 'item_label') + '</select></div>' +
            '<div class="field"><label>Trade *</label><select name="trade">' + buildSelectOptions(listOptions('TRADE'), 'item_label', 'item_label') + '</select></div>' +
            '<div class="field"><label>Joining Date *</label><input name="joining_date" type="date" required value="' + new Date().toISOString().slice(0, 10) + '" /></div>' +
            '<div class="field"><label>Deployment Area</label><input name="deployment_area" /></div>' +
            '</div><div class="btn-row" style="margin-top:10px;"><button class="btn btn-primary" type="submit">Create Employee</button></div></form>';
        }
        h += '<div class="card"><div class="card-head"><h3>Employees (' + emps.length + ')</h3>' +
          '<div class="filter-bar"><input id="hrSearchBox" type="search" placeholder="Filter by ID, code, name..." value="' + UI.esc(searchVal) + '" /><button class="btn btn-sm" id="hrSearchBtn" type="button">Filter</button></div></div>' +
          UI.renderTable([
            { label: 'ID', key: 'employee_id' },
            { label: 'Code', key: 'employee_code' },
            { label: 'Name', key: 'full_name' },
            { label: 'Dept', key: 'department_code' },
            { label: 'Induction', render: function (r) { return UI.statusBadge(r.induction_status); } },
            { label: 'Status', render: function (r) { return UI.statusBadge(r.status); } }
          ], emps, {
            actionsHtml: function (r) {
              let btns = '<button class="btn btn-sm" data-att-emp="' + UI.esc(r.employee_id) + '">Docs</button>';
              if (canPerm('employees', 'UPDATE')) {
                const nextSt = r.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
                btns += ' <button class="btn btn-sm" data-toggle-emp="' + UI.esc(r.employee_id) + '" data-next="' + nextSt + '">' + (nextSt === 'INACTIVE' ? 'Deactivate' : 'Activate') + '</button>';
              }
              return btns;
            }
          }) + '</div>';
        body.innerHTML = h;

        el('hrSearchBtn').addEventListener('click', function () {
          State.filters.HR_SEARCH = el('hrSearchBox').value.trim();
          renderHrPortal(view);
        });
        if (el('hrEmpForm')) {
          el('hrEmpForm').addEventListener('submit', function (e) {
            e.preventDefault();
            const fd = new FormData(e.target);
            const payload = {};
            fd.forEach(function (v, k) { payload[k] = v; });
            Api.call('hr.saveEmployee', payload).then(function (saved) {
              showAlert('Created employee ' + saved.data.employee.employee_id, 'ok');
              renderHrPortal(view);
            }).catch(function (err) { showAlert(err.message, 'err'); });
          });
        }
        body.querySelectorAll('[data-att-emp]').forEach(function (b) {
          b.addEventListener('click', function () { openAttachmentModal('EMPLOYEE', b.getAttribute('data-att-emp')); });
        });
        body.querySelectorAll('[data-toggle-emp]').forEach(function (b) {
          b.addEventListener('click', function () {
            const empId = b.getAttribute('data-toggle-emp');
            const next = b.getAttribute('data-next');
            if (next === 'ACTIVE') {
              Api.call('hr.setEmployeeStatus', { employee_id: empId, status: 'ACTIVE', reason: 'Reactivated by HR' })
                .then(function () { showAlert('Employee activated.', 'ok'); renderHrPortal(view); })
                .catch(function (err) { showAlert(err.message, 'err'); });
              return;
            }
            UI.openReasonDrawer({
              title: 'Deactivate Employee ' + empId,
              description: 'Inactive employees cannot be assigned new shifts or roll call entries.',
              submitLabel: 'Confirm Deactivation',
              danger: true,
              onSubmit: function (reason) {
                Api.call('hr.setEmployeeStatus', { employee_id: empId, status: 'INACTIVE', reason: reason })
                  .then(function () { showAlert('Employee deactivated.', 'warn'); renderHrPortal(view); })
                  .catch(function (err) { showAlert(err.message, 'err'); });
              }
            });
          });
        });
      });
    } else if (tab === 'SHIFTS') {
      Promise.all([
        Api.call('hr.listEmployees', { status: 'ACTIVE', pageSize: 100 }),
        Api.call('hr.listRollCalls', { pageSize: 50 })
      ]).then(function (res) {
        const emps = res[0].data.rows || [];
        const rcs = res[1].data.rows || [];
        const shifts = State.ctx.shifts || [];
        let h = '<div class="card"><h3>Create Shift</h3><form id="shiftForm" class="form-grid">' +
          '<div class="field"><label>Shift Code *</label><input name="shift_code" required placeholder="DAY" /></div>' +
          '<div class="field"><label>Shift Name *</label><input name="shift_name" required placeholder="Day Shift" /></div>' +
          '<div class="field"><label>Start *</label><input name="start_time" type="time" value="08:00" required /></div>' +
          '<div class="field"><label>End *</label><input name="end_time" type="time" value="17:00" required /></div>' +
          '<div class="field" style="justify-content:flex-end;"><button class="btn btn-primary" type="submit">Add Shift</button></div>' +
          '</form></div>';

        h += '<div class="card"><h3>Supervisor Roll Call</h3><form id="rollCallForm" class="form-grid">' +
          '<div class="field"><label>Work Date *</label><input name="work_date" type="date" value="' + new Date().toISOString().slice(0, 10) + '" required /></div>' +
          '<div class="field"><label>Shift *</label><select name="shift_id">' + buildSelectOptions(shifts, 'shift_id', 'shift_name') + '</select></div>' +
          '<div class="field"><label>Active Employee *</label><select name="employee_id">' + buildSelectOptions(emps, 'employee_id', 'full_name') + '</select></div>' +
          '<div class="field"><label>Status *</label><select name="roll_status"><option>PRESENT</option><option>ABSENT</option><option>LEAVE</option><option>HALF_DAY</option></select></div>' +
          '<div class="field" style="justify-content:flex-end;"><button class="btn btn-primary" type="submit">Submit Roll Call</button></div>' +
          '</form></div>';

        h += '<div class="card"><h3>Recent Roll Call Records</h3>' + UI.renderTable([
          { label: 'ID', key: 'roll_call_id' },
          { label: 'Date', key: 'work_date' },
          { label: 'Employee', key: 'employee_id' },
          { label: 'Status', render: function (r) { return UI.statusBadge(r.roll_status); } },
          { label: 'Supervisor', key: 'supervisor_email' }
        ], rcs) + '</div>';
        body.innerHTML = h;

        el('shiftForm').addEventListener('submit', function (e) {
          e.preventDefault();
          const p = {}; new FormData(e.target).forEach(function (v, k) { p[k] = v; });
          Api.call('hr.saveShift', p).then(function (r) {
            State.ctx.shifts.push(r.data.shift);
            showAlert('Shift added.', 'ok');
            renderHrPortal(view);
          }).catch(function (err) { showAlert(err.message, 'err'); });
        });
        el('rollCallForm').addEventListener('submit', function (e) {
          e.preventDefault();
          const fd = new FormData(e.target);
          Api.call('hr.saveRollCall', {
            work_date: fd.get('work_date'),
            shift_id: fd.get('shift_id'),
            entries: [{ employee_id: fd.get('employee_id'), roll_status: fd.get('roll_status') }]
          }).then(function (r) {
            showAlert('Roll call saved (' + r.data.savedCount + ' recorded).', 'ok');
            renderHrPortal(view);
          }).catch(function (err) { showAlert(err.message, 'err'); });
        });
      });
    } else {
      Api.call('hr.listAttendanceRecon', { pageSize: 100 }).then(function (res) {
        const rows = res.data.rows || [];
        let h = '<div class="card"><form id="reconForm" class="btn-row">' +
          '<input id="reconDate" type="date" value="' + new Date().toISOString().slice(0, 10) + '" style="padding:7px;border:1px solid #D9E1EC;border-radius:6px;" />' +
          '<button class="btn btn-primary" type="submit">Run Gate vs Roll Call Reconciliation</button>' +
          '</form></div>';
        h += '<div class="card"><h3>Reconciliation Results</h3>' + UI.renderTable([
          { label: 'ID', key: 'recon_id' },
          { label: 'Date', key: 'work_date' },
          { label: 'Employee', key: 'employee_id' },
          { label: 'Gate', render: function (r) { return UI.statusBadge(r.gate_status); } },
          { label: 'Roll Call', render: function (r) { return UI.statusBadge(r.roll_call_status); } },
          { label: 'Reconciliation', render: function (r) { return UI.statusBadge(r.reconciliation_status); } },
          { label: 'Reason', key: 'correction_reason' }
        ], rows, {
          actionsHtml: function (r) {
            return r.reconciliation_status === 'DISCREPANCY'
              ? '<button class="btn btn-sm btn-primary" data-fix-recon="' + UI.esc(r.recon_id) + '">Resolve w/ Reason</button>' : '';
          }
        }) + '</div>';
        body.innerHTML = h;
        el('reconForm').addEventListener('submit', function (e) {
          e.preventDefault();
          Api.call('hr.reconcileAttendance', { work_date: el('reconDate').value })
            .then(function () { showAlert('Reconciliation updated.', 'ok'); renderHrPortal(view); })
            .catch(function (err) { showAlert(err.message, 'err'); });
        });
        body.querySelectorAll('[data-fix-recon]').forEach(function (b) {
          b.addEventListener('click', function () {
            const reconId = b.getAttribute('data-fix-recon');
            UI.openReasonDrawer({
              title: 'Resolve Attendance Discrepancy ' + reconId,
              description: 'Attendance corrections require a mandatory audit reason.',
              submitLabel: 'Save Verification',
              onSubmit: function (reason) {
                Api.call('hr.resolveAttendanceException', { recon_id: reconId, correction_reason: reason })
                  .then(function () { showAlert('Discrepancy resolved & audited.', 'ok'); renderHrPortal(view); })
                  .catch(function (err) { showAlert(err.message, 'err'); });
              }
            });
          });
        });
      });
    }
  }

  // ---- Portal 2: Gate Entry Register ----
  function renderGatePortal(view) {
    const tab = State.subTab.GATE || 'CAPTURE';
    const gateLocs = listOptions('GATE_LOCATION');

    Promise.all([
      State.online ? Api.call('gate.listMovements', { pageSize: 100 }).then(function (r) { return r.data.rows || []; }).catch(function () { return []; })
        : Promise.resolve((State.cachedSnapshot && State.cachedSnapshot.openMovements) || []),
      State.online ? Api.call('stores.listGatePasses', { status: 'APPROVED', pageSize: 50 }).then(function (r) { return r.data.rows || []; }).catch(function () { return []; })
        : Promise.resolve((State.cachedSnapshot && State.cachedSnapshot.approvedPasses) || []),
      Offline.listPendingTx().catch(function () { return []; })
    ]).then(function (allRes) {
      const movements = allRes[0], approvedPasses = allRes[1], pendingTx = allRes[2];
      const cachedEmps = (State.cachedSnapshot && State.cachedSnapshot.employees) || [];

      let actions = '<button class="btn" id="gateSyncBtn">↻ Sync Queue (' + pendingTx.filter(function (t) { return t.local_status !== 'SYNCED'; }).length + ')</button>';
      if (canPerm('gate_movements', 'EXPORT')) actions += '<button class="btn btn-primary" id="gateExpBtn">Export CSV</button>';
      let html = UI.portalHero('Portal 2 — Gate Entry Register', 'Site entry/exit control, vehicle & material arrivals, approved outward pass verification, and offline sync.', actions);

      html += '<div class="tabs">' +
        '<button class="tab-btn ' + (tab === 'CAPTURE' ? 'active' : '') + '" data-g-tab="CAPTURE">Entry / Exit &amp; Outward Verify</button>' +
        '<button class="tab-btn ' + (tab === 'OPEN' ? 'active' : '') + '" data-g-tab="OPEN">Currently Inside (' + movements.filter(function (m) { return m.exit_status === 'OPEN'; }).length + ')</button>' +
        '<button class="tab-btn ' + (tab === 'OFFLINE_Q' ? 'active' : '') + '" data-g-tab="OFFLINE_Q">Offline Queue (' + pendingTx.length + ')</button>' +
        '</div>';

      if (tab === 'CAPTURE') {
        html += '<div class="card"><h3>Record Gate Entry (Online or Offline)</h3>' +
          '<div id="gateClearanceWarn"></div>' +
          '<form id="gateEntryForm" class="form-grid">' +
          '<div class="field"><label>Movement Type *</label><select name="movement_type" id="gMovType"><option value="EMP_ENTRY">Employee Entry</option><option value="VISITOR_ENTRY">Visitor Entry</option><option value="VEHICLE_ENTRY">Vehicle Entry</option><option value="MATERIAL_INWARD">Material Inward Delivery</option></select></div>' +
          '<div class="field"><label>Gate Location *</label><select name="gate_location">' + buildSelectOptions(gateLocs, 'item_label', 'item_label') + '</select></div>' +
          '<div class="field"><label>Employee (if Employee Entry)</label><select name="employee_id" id="gEmpSelect"><option value="">-- Select / None --</option>' + buildSelectOptions(cachedEmps, 'employee_id', 'full_name') + '</select></div>' +
          '<div class="field"><label>Person / Driver Name *</label><input name="person_name" id="gPersonName" required /></div>' +
          '<div class="field"><label>Company / Department</label><input name="company_or_dept" id="gCompany" /></div>' +
          '<div class="field"><label>Vehicle Number</label><input name="vehicle_number" placeholder="MH12AB1234" /></div>' +
          '<div class="field"><label>Delivery Ref / Challan</label><input name="delivery_ref" placeholder="CH-001" /></div>' +
          '<div class="field"><label>Purpose *</label><input name="purpose" required value="Site Operations" /></div>' +
          '<div class="field"><label>Photo (optional)</label><input type="file" id="gPhotoInput" accept="image/jpeg,image/png" capture="environment" /></div>' +
          '<div class="field"><label>Remarks</label><input name="remarks" /></div>' +
          '<div class="field" style="justify-content:flex-end;"><label><input type="checkbox" name="confirmDuplicate" /> Confirm if already inside</label></div>' +
          '</form><div class="btn-row" style="margin-top:12px;"><button class="btn btn-primary" form="gateEntryForm" type="submit">Record Entry (Auto-Queues if Offline)</button></div></div>';

        html += '<div class="card"><h3>Verify Approved Outward Pass &amp; Record Exit</h3>' + UI.renderTable([
          { label: 'Pass ID', key: 'pass_id' },
          { label: 'Category', key: 'pass_category' },
          { label: 'Summary', key: 'item_summary' },
          { label: 'Destination', key: 'destination' },
          { label: 'Carrier', key: 'carrier_or_custodian' },
          { label: 'Status', render: function (r) { return UI.statusBadge(r.status); } }
        ], approvedPasses, {
          emptyText: 'No approved outward passes awaiting Gate exit.',
          actionsHtml: function (r) {
            return '<button class="btn btn-sm btn-primary" data-exit-pass="' + UI.esc(r.pass_id) + '">Verify &amp; Exit</button>';
          }
        }) + '</div>';
      } else if (tab === 'OPEN') {
        html += '<div class="card"><h3>Gate Movements</h3>' + UI.renderTable([
          { label: 'Gate ID', key: 'gate_id' },
          { label: 'Type', key: 'movement_type' },
          { label: 'Person / Driver', key: 'person_name' },
          { label: 'Vehicle', key: 'vehicle_number' },
          { label: 'Entry Time', render: function (r) { return UI.esc(String(r.entry_time || '').slice(0, 19).replace('T', ' ')); } },
          { label: 'Warning', render: function (r) { return r.warning_flag ? UI.statusBadge('WARNING') + ' ' + UI.esc(r.warning_details) : '—'; } },
          { label: 'Status', render: function (r) { return UI.statusBadge(r.exit_status); } }
        ], movements, {
          actionsHtml: function (r) {
            let btns = '<button class="btn btn-sm" data-att-gate="' + UI.esc(r.gate_id) + '">Photos</button>';
            if (r.exit_status === 'OPEN') {
              btns += ' <button class="btn btn-sm btn-primary" data-close-gate="' + UI.esc(r.gate_id) + '">Record Exit</button>';
            }
            return btns;
          }
        }) + '</div>';
      } else {
        html += '<div class="card"><h3>Device Offline Queue</h3>' + UI.renderTable([
          { label: 'Local Tx UUID', key: 'local_tx_id' },
          { label: 'Operation', key: 'operation' },
          { label: 'Captured Time', key: 'original_event_time' },
          { label: 'Status', render: function (r) { return UI.statusBadge(r.local_status); } },
          { label: 'Server Gate ID', key: 'server_gate_id' },
          { label: 'Notes', key: 'conflict_reason' }
        ], pendingTx, { emptyText: 'Offline queue is empty.' }) + '</div>';
      }

      view.innerHTML = html;
      el('gateSyncBtn').addEventListener('click', function () { syncOfflineQueueNow(false); });
      if (el('gateExpBtn')) el('gateExpBtn').addEventListener('click', function () { exportBtnHandler('gate_movements', 'CSV'); });
      view.querySelectorAll('[data-g-tab]').forEach(function (b) {
        b.addEventListener('click', function () { State.subTab.GATE = b.getAttribute('data-g-tab'); renderGatePortal(view); });
      });

      if (el('gEmpSelect')) {
        el('gEmpSelect').addEventListener('change', function () {
          const emp = cachedEmps.find(function (e) { return e.employee_id === el('gEmpSelect').value; });
          if (emp) {
            el('gPersonName').value = emp.full_name;
            el('gCompany').value = emp.department_code;
            el('gateClearanceWarn').innerHTML = emp.warning_flag
              ? '<div class="banner warn">WARNING: Induction (' + UI.esc(emp.induction_status) + ') / Credential (' + UI.esc(emp.qualification_status) + '). Gate staff may still record entry.</div>'
              : '';
          } else {
            el('gateClearanceWarn').innerHTML = '';
          }
        });
      }

      if (el('gateEntryForm')) {
        el('gateEntryForm').addEventListener('submit', function (e) {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            movement_type: fd.get('movement_type'),
            gate_location: fd.get('gate_location'),
            employee_id: fd.get('employee_id'),
            person_name: fd.get('person_name'),
            company_or_dept: fd.get('company_or_dept'),
            vehicle_number: fd.get('vehicle_number'),
            delivery_ref: fd.get('delivery_ref'),
            purpose: fd.get('purpose'),
            remarks: fd.get('remarks'),
            confirmDuplicate: Boolean(fd.get('confirmDuplicate')),
            entry_time: new Date().toISOString()
          };
          const photoFile = el('gPhotoInput').files[0];

          if (!State.online) {
            Offline.enqueueOfflineTx({ operation: 'ENTRY', payload: payload }).then(function (tx) {
              if (!photoFile) return tx;
              return UI.readAndCompressFile(photoFile).then(function (comp) {
                return Offline.enqueueOfflineBlob({
                  local_tx_id: tx.local_tx_id,
                  file_name: comp.file_name,
                  mime_type: comp.mime_type,
                  compressed_base64: comp.base64Data
                }).then(function () { return tx; });
              });
            }).then(function (tx) {
              return refreshOfflineMeta().then(function () {
                showAlert('Offline entry queued (' + tx.local_tx_id.slice(0, 8) + ').', 'warn');
                renderGatePortal(view);
              });
            });
            return;
          }

          Api.call('gate.recordEntry', payload).then(function (res) {
            const gateId = res.data.movement.gate_id;
            const afterPhoto = photoFile
              ? UI.readAndCompressFile(photoFile).then(function (comp) {
                return Api.call('files.uploadAttachment', { linked_type: 'GATE_MOVEMENT', linked_id: gateId, file_name: comp.file_name, mime_type: comp.mime_type, base64Data: comp.base64Data });
              })
              : Promise.resolve();
            return afterPhoto.then(function () {
              showAlert('Recorded ' + gateId + (res.data.warningShown ? ' (with warning).' : '.'), res.data.warningShown ? 'warn' : 'ok');
              renderGatePortal(view);
            });
          }).catch(function (err) { showAlert(err.message, 'err'); });
        });
      }

      view.querySelectorAll('[data-exit-pass]').forEach(function (b) {
        b.addEventListener('click', function () {
          const passId = b.getAttribute('data-exit-pass');
          const loc = (gateLocs[0] && gateLocs[0].item_label) || 'Main Gate 1';
          if (!State.online) {
            Offline.enqueueOfflineTx({ operation: 'OUTWARD_EXIT', pass_id: passId, payload: { pass_id: passId, gate_location: loc } })
              .then(refreshOfflineMeta).then(function () { showAlert('Outward exit queued offline.', 'warn'); renderGatePortal(view); });
            return;
          }
          Api.call('gate.verifyAndExitOutwardPass', { pass_id: passId, gate_location: loc })
            .then(function (r) { showAlert('Verified & exited ' + passId + ' (' + r.data.movement.gate_id + ').', 'ok'); renderGatePortal(view); })
            .catch(function (err) { showAlert(err.message, 'err'); });
        });
      });

      view.querySelectorAll('[data-close-gate]').forEach(function (b) {
        b.addEventListener('click', function () {
          const gateId = b.getAttribute('data-close-gate');
          if (!State.online) {
            Offline.enqueueOfflineTx({ operation: 'EXIT', target_gate_id: gateId, payload: {} })
              .then(refreshOfflineMeta).then(function () { showAlert('Gate exit queued offline.', 'warn'); renderGatePortal(view); });
            return;
          }
          Api.call('gate.recordExit', { gate_id: gateId, exit_time: new Date().toISOString() })
            .then(function () { showAlert('Exit recorded for ' + gateId, 'ok'); renderGatePortal(view); })
            .catch(function (err) { showAlert(err.message, 'err'); });
        });
      });

      view.querySelectorAll('[data-att-gate]').forEach(function (b) {
        b.addEventListener('click', function () { openAttachmentModal('GATE_MOVEMENT', b.getAttribute('data-att-gate')); });
      });
    });
  }

  // ---- Portal 3: Stores ----
  function renderStoresPortal(view) {
    const tab = State.subTab.STORES || 'RECEIPTS';
    Promise.all([
      Api.call('stores.listAwaitingGateDeliveries', {}).then(function (r) { return r.data.rows || []; }),
      Api.call('stores.listItems', { pageSize: 100 }).then(function (r) { return r.data.rows || []; }),
      Api.call('stores.listTransactions', { pageSize: 100 }).then(function (r) { return r.data.rows || []; }),
      Api.call('stores.listDiscrepancies', { pageSize: 50 }).then(function (r) { return r.data.rows || []; }),
      Api.call('stores.listGatePasses', { pageSize: 50 }).then(function (r) { return r.data.rows || []; })
    ]).then(function (res) {
      const awaiting = res[0], items = res[1], txs = res[2], discs = res[3], passes = res[4];
      let actions = '<button class="btn" id="storesPrintBtn">Print</button>';
      if (canPerm('store_items', 'EXPORT')) actions += '<button class="btn btn-primary" id="storesExpBtn">Export CSV</button>';
      let html = UI.portalHero('Portal 3 — Stores', 'Consumable stock control, Gate delivery verification, discrepancy tracking, and material outward passes.', actions);

      html += '<div class="tabs">' +
        '<button class="tab-btn ' + (tab === 'RECEIPTS' ? 'active' : '') + '" data-s-tab="RECEIPTS">Receipt Queue (' + awaiting.length + ')</button>' +
        '<button class="tab-btn ' + (tab === 'ITEMS' ? 'active' : '') + '" data-s-tab="ITEMS">Item Master &amp; Stock (' + items.length + ')</button>' +
        '<button class="tab-btn ' + (tab === 'TX' ? 'active' : '') + '" data-s-tab="TX">Transactions &amp; Discrepancies</button>' +
        '<button class="tab-btn ' + (tab === 'PASSES' ? 'active' : '') + '" data-s-tab="PASSES">Outward Passes (' + passes.length + ')</button>' +
        '</div>';

      if (tab === 'RECEIPTS') {
        html += '<div class="card"><h3>Awaiting Gate Material Deliveries</h3>' + UI.renderTable([
          { label: 'Gate ID', key: 'gate_id' },
          { label: 'Arrival', render: function (r) { return UI.esc(String(r.entry_time || '').slice(0, 16)); } },
          { label: 'Vehicle', key: 'vehicle_number' },
          { label: 'Challan/Ref', key: 'delivery_ref' },
          { label: 'Supplier', key: 'company_or_dept' }
        ], awaiting, {
          emptyText: 'No incoming Gate material deliveries awaiting verification.',
          actionsHtml: function (r) { return '<button class="btn btn-sm btn-primary" data-rcv-gate="' + UI.esc(r.gate_id) + '">Verify &amp; Receive</button>'; }
        }) + '</div>';
      } else if (tab === 'ITEMS') {
        html += '<div class="card"><h3>Create Consumable Item Master</h3><form id="itemForm" class="form-grid">' +
          '<div class="field"><label>Item Code *</label><input name="item_code" required placeholder="PPE-GLV-01" /></div>' +
          '<div class="field"><label>Item Name *</label><input name="item_name" required /></div>' +
          '<div class="field"><label>Category *</label><select name="category">' + buildSelectOptions(listOptions('STORE_CATEGORY'), 'item_label', 'item_label') + '</select></div>' +
          '<div class="field"><label>Unit *</label><select name="unit">' + buildSelectOptions(listOptions('UNIT'), 'item_code', 'item_label') + '</select></div>' +
          '<div class="field"><label>Minimum Level *</label><input name="minimum_level" type="number" min="0" value="10" required /></div>' +
          '<div class="field"><label>Location *</label><select name="location">' + buildSelectOptions(listOptions('STORE_LOCATION'), 'item_label', 'item_label') + '</select></div>' +
          '<div class="field" style="justify-content:flex-end;"><button class="btn btn-primary" type="submit">Add Item</button></div>' +
          '</form></div>';

        html += '<div class="card"><h3>Issue / Return / Controlled Adjustment</h3><form id="stockTxForm" class="form-grid">' +
          '<div class="field"><label>Type *</label><select name="tx_type"><option value="ISSUE">ISSUE</option><option value="RETURN">RETURN</option><option value="OPENING">OPENING</option><option value="ADJUSTMENT_POS">ADJUSTMENT (+)</option><option value="ADJUSTMENT_NEG">ADJUSTMENT (- Controlled)</option></select></div>' +
          '<div class="field"><label>Item *</label><select name="item_id">' + buildSelectOptions(items, 'item_id', 'item_name') + '</select></div>' +
          '<div class="field"><label>Quantity *</label><input name="qty" type="number" min="1" required /></div>' +
          '<div class="field"><label>Reason / Remarks</label><input name="reason_or_remarks" placeholder="Required for adjustments" /></div>' +
          '<div class="field" style="justify-content:flex-end;"><button class="btn btn-primary" type="submit">Post Transaction</button></div>' +
          '</form></div>';

        html += '<div class="card"><h3>Consumable Stock Register</h3>' + UI.renderTable([
          { label: 'ID', key: 'item_id' },
          { label: 'Code', key: 'item_code' },
          { label: 'Name', key: 'item_name' },
          { label: 'Balance', key: 'current_qty' },
          { label: 'Unit', key: 'unit' },
          { label: 'Min', key: 'minimum_level' },
          { label: 'Alert', render: function (r) { return (r.low_stock_flag === true || String(r.low_stock_flag).toUpperCase() === 'TRUE' || Number(r.current_qty) <= Number(r.minimum_level)) ? UI.statusBadge('WARNING') : UI.statusBadge('VALID'); } }
        ], items) + '</div>';
      } else if (tab === 'TX') {
        html += '<div class="card"><h3>Stock Transactions</h3>' + UI.renderTable([
          { label: 'TX ID', key: 'tx_id' },
          { label: 'Type', key: 'tx_type' },
          { label: 'Item', key: 'item_code' },
          { label: 'Delta', key: 'qty_delta' },
          { label: 'Balance After', key: 'balance_after' },
          { label: 'Gate Ref', key: 'gate_id' },
          { label: 'By', key: 'created_by' }
        ], txs) + '</div>';
        html += '<div class="card"><h3>Delivery Discrepancies</h3>' + UI.renderTable([
          { label: 'ID', key: 'discrepancy_id' },
          { label: 'Gate Ref', key: 'gate_id' },
          { label: 'Challan', key: 'challan_qty' },
          { label: 'Accepted', key: 'accepted_qty' },
          { label: 'Rejected', key: 'rejected_qty' },
          { label: 'Type', key: 'discrepancy_type' },
          { label: 'Status', render: function (r) { return UI.statusBadge(r.status); } }
        ], discs) + '</div>';
      } else {
        html += '<div class="card"><h3>Create Material Outward Pass</h3><form id="matPassForm" class="form-grid">' +
          '<div class="field"><label>Category *</label><select name="pass_category"><option value="ROUTINE_OUTWARD">Routine Outward (1 Approval)</option><option value="PERMANENT_TRANSFER">Permanent Transfer (2 Approvals)</option><option value="DISPOSAL">Disposal (2 Approvals)</option><option value="SCRAP">Scrap (2 Approvals)</option></select></div>' +
          '<div class="field"><label>Item Summary *</label><input name="item_summary" required /></div>' +
          '<div class="field"><label>Destination *</label><input name="destination" required /></div>' +
          '<div class="field"><label>Carrier *</label><input name="carrier_or_custodian" required /></div>' +
          '<div class="field"><label>Vehicle No</label><input name="vehicle_number" /></div>' +
          '<div class="field" style="justify-content:flex-end;"><button class="btn btn-primary" type="submit">Submit Pass</button></div>' +
          '</form></div>';
        html += '<div class="card"><h3>Gate Passes</h3>' + UI.renderTable([
          { label: 'Pass ID', key: 'pass_id' },
          { label: 'Category', key: 'pass_category' },
          { label: 'Summary', key: 'item_summary' },
          { label: 'Approvals', render: function (r) { return UI.esc(r.approval_count + ' / ' + r.required_approvals); } },
          { label: 'Status', render: function (r) { return UI.statusBadge(r.status); } }
        ], passes) + '</div>';
      }

      view.innerHTML = html;
      el('storesPrintBtn').addEventListener('click', function () { global.print(); });
      if (el('storesExpBtn')) el('storesExpBtn').addEventListener('click', function () { exportBtnHandler('store_items', 'CSV'); });
      view.querySelectorAll('[data-s-tab]').forEach(function (b) {
        b.addEventListener('click', function () { State.subTab.STORES = b.getAttribute('data-s-tab'); renderStoresPortal(view); });
      });

      if (el('itemForm')) {
        el('itemForm').addEventListener('submit', function (e) {
          e.preventDefault();
          const p = {}; new FormData(e.target).forEach(function (v, k) { p[k] = v; });
          Api.call('stores.saveItemMaster', p).then(function (r) { showAlert('Created ' + r.data.item.item_id, 'ok'); renderStoresPortal(view); })
            .catch(function (err) { showAlert(err.message, 'err'); });
        });
      }
      if (el('stockTxForm')) {
        el('stockTxForm').addEventListener('submit', function (e) {
          e.preventDefault();
          const p = {}; new FormData(e.target).forEach(function (v, k) { p[k] = v; });
          Api.call('stores.postStockTransaction', p).then(function (r) { showAlert('Posted ' + r.data.tx.tx_id + ' (New balance: ' + r.data.item.current_qty + ')', 'ok'); renderStoresPortal(view); })
            .catch(function (err) { showAlert(err.message, 'err'); });
        });
      }
      if (el('matPassForm')) {
        el('matPassForm').addEventListener('submit', function (e) {
          e.preventDefault();
          const p = {}; new FormData(e.target).forEach(function (v, k) { p[k] = v; });
          Api.call('stores.createOutwardPass', p).then(function (r) { showAlert('Created ' + r.data.pass.pass_id, 'ok'); renderStoresPortal(view); })
            .catch(function (err) { showAlert(err.message, 'err'); });
        });
      }
      view.querySelectorAll('[data-rcv-gate]').forEach(function (b) {
        b.addEventListener('click', function () {
          const gid = b.getAttribute('data-rcv-gate');
          UI.openDrawer('Verify & Receive — ' + gid,
            '<form id="rcvDrawerForm" class="form-grid" style="grid-template-columns:1fr;">' +
            '<div class="field"><label>Item *</label><select name="item_id">' + buildSelectOptions(items, 'item_id', 'item_name') + '</select></div>' +
            '<div class="field"><label>Challan Qty *</label><input name="challan_qty" type="number" min="1" required /></div>' +
            '<div class="field"><label>Accepted Qty *</label><input name="accepted_qty" type="number" min="0" required /></div>' +
            '<div class="field"><label>Rejected Qty *</label><input name="rejected_qty" type="number" min="0" value="0" required /></div>' +
            '<div class="field"><label>Remarks</label><input name="remarks" /></div>' +
            '<button class="btn btn-primary" type="submit">Post Receipt &amp; Update Stock</button></form>',
            function () {
              el('rcvDrawerForm').addEventListener('submit', function (e) {
                e.preventDefault();
                const p = { gate_id: gid };
                new FormData(e.target).forEach(function (v, k) { p[k] = v; });
                Api.call('stores.postReceipt', p).then(function (r) {
                  UI.closeDrawer();
                  showAlert('Posted receipt ' + r.data.tx.tx_id + (r.data.discrepancy ? ' (Discrepancy logged).' : '.'), 'ok');
                  renderStoresPortal(view);
                }).catch(function (err) { showAlert(err.message, 'err'); });
              });
            });
        });
      });
    });
  }

  // ---- Portal 4: Tools & Equipment ----
  function renderEquipmentPortal(view) {
    const tab = State.subTab.EQUIPMENT || 'ASSETS';
    Promise.all([
      Api.call('equipment.listAssets', { asset_class: 'ALL', pageSize: 100 }).then(function (r) { return r.data.rows || []; }),
      Api.call('equipment.listMovements', { pageSize: 100 }).then(function (r) { return r.data.rows || []; }),
      Api.call('approvals.listPending', {}).then(function (r) { return r.data.rows || []; })
    ]).then(function (res) {
      const assets = res[0], movs = res[1], approvals = res[2];
      let actions = '<button class="btn" id="eqpPrintBtn">Print</button>';
      if (canPerm('equipment', 'EXPORT')) actions += '<button class="btn btn-primary" id="eqpExpBtn">Export CSV</button>';
      let html = UI.portalHero('Portal 4 — Tools & Equipment', 'Unique immutable asset IDs, individual custody history, 1-tier & 2-tier outward approvals, and return tracking.', actions);

      html += '<div class="tabs">' +
        '<button class="tab-btn ' + (tab === 'ASSETS' ? 'active' : '') + '" data-e-tab="ASSETS">Unique Assets (' + assets.length + ')</button>' +
        '<button class="tab-btn ' + (tab === 'MOVEMENTS' ? 'active' : '') + '" data-e-tab="MOVEMENTS">Custody &amp; Movements (' + movs.length + ')</button>' +
        '<button class="tab-btn ' + (tab === 'APPROVALS' ? 'active' : '') + '" data-e-tab="APPROVALS">Pending Approvals (' + approvals.length + ')</button>' +
        '</div>';

      if (tab === 'ASSETS') {
        if (canPerm('equipment', 'CREATE')) {
          html += '<div class="card"><h3>Register Unique Tool / Equipment</h3><form id="assetForm" class="form-grid">' +
            '<div class="field"><label>Class *</label><select name="asset_class"><option value="EQUIPMENT">EQUIPMENT (EQP-JTRWF-*)</option><option value="TOOL">TOOL (TOOL-JTRWF-*)</option></select></div>' +
            '<div class="field"><label>Category *</label><select name="category">' + buildSelectOptions(listOptions('ASSET_CATEGORY'), 'item_label', 'item_label') + '</select></div>' +
            '<div class="field"><label>Description *</label><input name="description" required /></div>' +
            '<div class="field"><label>Serial Number</label><input name="serial_number" /></div>' +
            '<div class="field"><label>Location *</label><input name="location" required value="Main Store" /></div>' +
            '<div class="field" style="justify-content:flex-end;"><button class="btn btn-primary" type="submit">Create Unique Asset</button></div>' +
            '</form></div>';
        }
        html += '<div class="card"><h3>Asset Register</h3>' + UI.renderTable([
          { label: 'Unique ID', key: 'asset_id' },
          { label: 'Class', key: 'asset_class' },
          { label: 'Description', key: 'description' },
          { label: 'Serial', key: 'serial_number' },
          { label: 'Location', key: 'location' },
          { label: 'Inspection', render: function (r) { return UI.statusBadge(r.inspection_status); } },
          { label: 'Status', render: function (r) { return UI.statusBadge(r.status); } }
        ], assets, {
          actionsHtml: function (r) {
            let btns = '<button class="btn btn-sm" data-att-asset="' + UI.esc(r.asset_class + ':' + r.asset_id) + '">Docs</button>';
            if (r.status === 'AVAILABLE' && canPerm('custody_movements', 'CREATE')) {
              btns += ' <button class="btn btn-sm btn-primary" data-mov-asset="' + UI.esc(r.asset_class + ':' + r.asset_id) + '">Move / Issue</button>';
            }
            return btns;
          }
        }) + '</div>';
      } else if (tab === 'MOVEMENTS') {
        html += '<div class="card"><h3>Custody &amp; Outward Movements</h3>' + UI.renderTable([
          { label: 'Custody ID', key: 'custody_id' },
          { label: 'Asset', key: 'asset_id' },
          { label: 'Type', key: 'movement_type' },
          { label: 'Custodian / Recipient', key: 'custodian_name' },
          { label: 'Pass ID', key: 'pass_id' },
          { label: 'Expected Return', key: 'expected_return_date' },
          { label: 'Status', render: function (r) { return UI.statusBadge(r.status); } }
        ], movs, {
          actionsHtml: function (r) {
            return (r.status === 'ISSUED_OUT' || r.status === 'OVERDUE') && canPerm('custody_movements', 'UPDATE')
              ? '<button class="btn btn-sm btn-primary" data-ret-cust="' + UI.esc(r.custody_id) + '">Return &amp; Close</button>' : '';
          }
        }) + '</div>';
      } else {
        html += '<div class="card"><h3>Pending Outward Movement Approvals</h3>' + UI.renderTable([
          { label: 'Approval ID', key: 'approval_id' },
          { label: 'Tier', key: 'tier' },
          { label: 'Pass ID', render: function (r) { return UI.esc(r.pass ? r.pass.pass_id : r.target_id); } },
          { label: 'Category', render: function (r) { return UI.esc(r.pass ? r.pass.pass_category : ''); } },
          { label: 'Item / Destination', render: function (r) { return UI.esc(r.pass ? (r.pass.item_summary + ' → ' + r.pass.destination) : ''); } }
        ], approvals, {
          actionsHtml: function (r) {
            return '<button class="btn btn-sm btn-primary" data-eq-ok="' + UI.esc(r.approval_id) + '">Approve</button> ' +
              '<button class="btn btn-sm btn-danger" data-eq-rej="' + UI.esc(r.approval_id) + '">Reject</button>';
          }
        }) + '</div>';
      }

      view.innerHTML = html;
      el('eqpPrintBtn').addEventListener('click', function () { global.print(); });
      if (el('eqpExpBtn')) el('eqpExpBtn').addEventListener('click', function () { exportBtnHandler('equipment', 'CSV'); });
      view.querySelectorAll('[data-e-tab]').forEach(function (b) {
        b.addEventListener('click', function () { State.subTab.EQUIPMENT = b.getAttribute('data-e-tab'); renderEquipmentPortal(view); });
      });
      if (el('assetForm')) {
        el('assetForm').addEventListener('submit', function (e) {
          e.preventDefault();
          const p = {}; new FormData(e.target).forEach(function (v, k) { p[k] = v; });
          Api.call('equipment.saveAsset', p).then(function (r) { showAlert('Created ' + r.data.asset.asset_id, 'ok'); renderEquipmentPortal(view); })
            .catch(function (err) { showAlert(err.message, 'err'); });
        });
      }
      view.querySelectorAll('[data-att-asset]').forEach(function (b) {
        b.addEventListener('click', function () {
          const parts = b.getAttribute('data-att-asset').split(':');
          openAttachmentModal(parts[0], parts[1]);
        });
      });
      view.querySelectorAll('[data-mov-asset]').forEach(function (b) {
        b.addEventListener('click', function () {
          const parts = b.getAttribute('data-mov-asset').split(':');
          UI.openDrawer('Create Movement — ' + parts[1],
            '<form id="movDrawerForm" class="form-grid" style="grid-template-columns:1fr;">' +
            '<div class="field"><label>Movement Type *</label><select name="movement_type"><option value="INTERNAL_ALLOCATION">Internal Allocation</option><option value="OUTWARD_TEMP">Routine Outward (1 Approval)</option><option value="PERMANENT_TRANSFER">Permanent Transfer (2 Approvals)</option><option value="DISPOSAL">Disposal (2 Approvals)</option><option value="SCRAP">Scrap (2 Approvals)</option></select></div>' +
            '<div class="field"><label>Destination Location *</label><input name="to_location" required /></div>' +
            '<div class="field"><label>Custodian / Carrier *</label><input name="custodian_name" required /></div>' +
            '<div class="field"><label>Expected Return Date (for temporary outward)</label><input name="expected_return_date" type="date" /></div>' +
            '<div class="field"><label><input type="checkbox" name="warning_acknowledged" checked /> Acknowledge inspection/cert status if applicable</label></div>' +
            '<button class="btn btn-primary" type="submit">Submit Movement</button></form>',
            function () {
              el('movDrawerForm').addEventListener('submit', function (e) {
                e.preventDefault();
                const p = { asset_class: parts[0], asset_id: parts[1] };
                new FormData(e.target).forEach(function (v, k) { p[k] = v; });
                p.warning_acknowledged = Boolean(p.warning_acknowledged);
                Api.call('equipment.createMovement', p).then(function (r) {
                  UI.closeDrawer();
                  showAlert('Movement ' + r.data.custody.custody_id + (r.data.pass ? ' & Pass ' + r.data.pass.pass_id : '') + ' created.', 'ok');
                  renderEquipmentPortal(view);
                }).catch(function (err) { showAlert(err.message, 'err'); });
              });
            });
        });
      });
      view.querySelectorAll('[data-ret-cust]').forEach(function (b) {
        b.addEventListener('click', function () {
          Api.call('equipment.returnAsset', { custody_id: b.getAttribute('data-ret-cust'), return_condition: 'GOOD' })
            .then(function () { showAlert('Asset returned & custody closed.', 'ok'); renderEquipmentPortal(view); })
            .catch(function (err) { showAlert(err.message, 'err'); });
        });
      });
      view.querySelectorAll('[data-eq-ok]').forEach(function (b) {
        b.addEventListener('click', function () {
          Api.call('approvals.decide', { approval_id: b.getAttribute('data-eq-ok'), decision: 'APPROVED' })
            .then(function (r) { showAlert('Approved (Status: ' + r.data.targetStatus + ').', 'ok'); renderEquipmentPortal(view); })
            .catch(function (err) { showAlert(err.message, 'err'); });
        });
      });
      view.querySelectorAll('[data-eq-rej]').forEach(function (b) {
        b.addEventListener('click', function () {
          const aid = b.getAttribute('data-eq-rej');
          UI.openReasonDrawer({
            title: 'Reject Movement Approval ' + aid,
            description: 'Rejection comments are mandatory and audited.',
            submitLabel: 'Confirm Rejection',
            danger: true,
            onSubmit: function (comments) {
              Api.call('approvals.decide', { approval_id: aid, decision: 'REJECTED', comments: comments })
                .then(function () { showAlert('Movement rejected.', 'warn'); renderEquipmentPortal(view); })
                .catch(function (err) { showAlert(err.message, 'err'); });
            }
          });
        });
      });
    });
  }

  // ---- Portal 5: HSE ----
  function renderHsePortal(view) {
    const tab = State.subTab.HSE || 'PERMITS';
    Promise.all([
      Api.call('hse.listClientPermits', { pageSize: 100 }).then(function (r) { return r.data.rows || []; }),
      Api.call('hse.listRecords', { pageSize: 100 }).then(function (r) { return r.data.rows || []; }),
      Api.call('hse.listInspections', { pageSize: 100 }).then(function (r) { return r.data.rows || []; })
    ]).then(function (res) {
      const permits = res[0], records = res[1], insps = res[2];
      let actions = '<button class="btn" id="hsePrintBtn">Print</button>';
      if (canPerm('client_permits', 'EXPORT')) actions += '<button class="btn btn-primary" id="hseExpBtn">Export CSV</button>';
      let html = UI.portalHero('Portal 5 — HSE', 'Employee inductions, asset inspections & certifications, and client-issued permit references.', actions);

      html += '<div class="banner info">Client issues project permits. BALSONS HSE records permit references, photographs, and validity evidence only.</div>';
      html += '<div class="tabs">' +
        '<button class="tab-btn ' + (tab === 'PERMITS' ? 'active' : '') + '" data-h-tab="PERMITS">Client Permit References (' + permits.length + ')</button>' +
        '<button class="tab-btn ' + (tab === 'INDUCTION' ? 'active' : '') + '" data-h-tab="INDUCTION">Employee Inductions (' + records.length + ')</button>' +
        '<button class="tab-btn ' + (tab === 'INSPECT' ? 'active' : '') + '" data-h-tab="INSPECT">Asset Inspections (' + insps.length + ')</button>' +
        '</div>';

      if (tab === 'PERMITS') {
        html += '<div class="card"><h3>Record Client-Issued Permit Reference</h3><form id="permitForm" class="form-grid">' +
          '<div class="field"><label>Client Permit No *</label><input name="client_permit_no" required placeholder="CLT-HW-001" /></div>' +
          '<div class="field"><label>Issuing Client *</label><input name="issuing_client_name" required placeholder="Client EPC" /></div>' +
          '<div class="field"><label>Permit Type *</label><select name="permit_type">' + buildSelectOptions(listOptions('PERMIT_TYPE'), 'item_label', 'item_label') + '</select></div>' +
          '<div class="field"><label>Work Location *</label><input name="work_location" required /></div>' +
          '<div class="field"><label>Valid From *</label><input name="valid_from" type="date" required value="' + new Date().toISOString().slice(0, 10) + '" /></div>' +
          '<div class="field"><label>Valid To *</label><input name="valid_to" type="date" required value="' + new Date().toISOString().slice(0, 10) + '" /></div>' +
          '<div class="field" style="justify-content:flex-end;"><button class="btn btn-primary" type="submit">Save Permit Reference</button></div>' +
          '</form></div>';
        html += '<div class="card"><h3>Client Permit Register</h3>' + UI.renderTable([
          { label: 'Ref ID', key: 'permit_id' },
          { label: 'Client Permit No', key: 'client_permit_no' },
          { label: 'Client', key: 'issuing_client_name' },
          { label: 'Type', key: 'permit_type' },
          { label: 'Valid To', key: 'valid_to' },
          { label: 'Validity', render: function (r) { return UI.statusBadge(r.validity_status); } }
        ], permits, {
          actionsHtml: function (r) { return '<button class="btn btn-sm" data-att-permit="' + UI.esc(r.permit_id) + '">Evidence / Photos</button>'; }
        }) + '</div>';
      } else if (tab === 'INDUCTION') {
        html += '<div class="card"><h3>Record Employee Induction / Training</h3><form id="hseEmpForm" class="form-grid">' +
          '<div class="field"><label>Employee ID *</label><input name="employee_id" required placeholder="EMP-JTRWF-0001" /></div>' +
          '<div class="field"><label>Type *</label><select name="record_type"><option value="INDUCTION">INDUCTION</option><option value="TRAINING">TRAINING</option></select></div>' +
          '<div class="field"><label>Record Date *</label><input name="record_date" type="date" required value="' + new Date().toISOString().slice(0, 10) + '" /></div>' +
          '<div class="field"><label>Valid Until *</label><input name="valid_until" type="date" required /></div>' +
          '<div class="field"><label>Observations</label><input name="observations" /></div>' +
          '<div class="field" style="justify-content:flex-end;"><button class="btn btn-primary" type="submit">Save Induction / Training</button></div>' +
          '</form></div>';
        html += '<div class="card"><h3>Employee HSE Records</h3>' + UI.renderTable([
          { label: 'HSE ID', key: 'hse_id' },
          { label: 'Employee', key: 'linked_id' },
          { label: 'Type', key: 'record_type' },
          { label: 'Valid Until', key: 'valid_until' },
          { label: 'Status', render: function (r) { return UI.statusBadge(r.status); } }
        ], records, {
          actionsHtml: function (r) { return '<button class="btn btn-sm" data-att-hse="' + UI.esc(r.hse_id) + '">Docs</button>'; }
        }) + '</div>';
      } else {
        html += '<div class="card"><h3>Record Tool / Equipment Inspection</h3><form id="inspForm" class="form-grid">' +
          '<div class="field"><label>Asset Class *</label><select name="asset_class"><option value="EQUIPMENT">EQUIPMENT</option><option value="TOOL">TOOL</option></select></div>' +
          '<div class="field"><label>Asset ID *</label><input name="asset_id" required placeholder="EQP-JTRWF-0001" /></div>' +
          '<div class="field"><label>Inspection Date *</label><input name="inspection_date" type="date" required value="' + new Date().toISOString().slice(0, 10) + '" /></div>' +
          '<div class="field"><label>Next Due Date *</label><input name="next_due_date" type="date" required /></div>' +
          '<div class="field"><label>Cert Expiry (optional)</label><input name="cert_expiry" type="date" /></div>' +
          '<div class="field"><label>Result *</label><select name="result"><option value="PASS">PASS</option><option value="PASS_WITH_OBSERVATION">PASS_WITH_OBSERVATION</option><option value="FAIL">FAIL</option></select></div>' +
          '<div class="field" style="justify-content:flex-end;"><button class="btn btn-primary" type="submit">Save Inspection</button></div>' +
          '</form></div>';
        html += '<div class="card"><h3>Inspection Register</h3>' + UI.renderTable([
          { label: 'Inspection ID', key: 'inspection_id' },
          { label: 'Asset', key: 'asset_id' },
          { label: 'Date', key: 'inspection_date' },
          { label: 'Next Due', key: 'next_due_date' },
          { label: 'Result', render: function (r) { return UI.statusBadge(r.result); } }
        ], insps, {
          actionsHtml: function (r) { return '<button class="btn btn-sm" data-att-insp="' + UI.esc(r.inspection_id) + '">Photos</button>'; }
        }) + '</div>';
      }

      view.innerHTML = html;
      el('hsePrintBtn').addEventListener('click', function () { global.print(); });
      if (el('hseExpBtn')) el('hseExpBtn').addEventListener('click', function () { exportBtnHandler('client_permits', 'CSV'); });
      view.querySelectorAll('[data-h-tab]').forEach(function (b) {
        b.addEventListener('click', function () { State.subTab.HSE = b.getAttribute('data-h-tab'); renderHsePortal(view); });
      });
      if (el('permitForm')) {
        el('permitForm').addEventListener('submit', function (e) {
          e.preventDefault();
          const p = {}; new FormData(e.target).forEach(function (v, k) { p[k] = v; });
          Api.call('hse.saveClientPermit', p).then(function (r) { showAlert('Saved ' + r.data.permit.permit_id, 'ok'); renderHsePortal(view); })
            .catch(function (err) { showAlert(err.message, 'err'); });
        });
      }
      if (el('hseEmpForm')) {
        el('hseEmpForm').addEventListener('submit', function (e) {
          e.preventDefault();
          const p = {}; new FormData(e.target).forEach(function (v, k) { p[k] = v; });
          Api.call('hse.saveEmployeeRecord', p).then(function (r) { showAlert('Saved ' + r.data.hseRecord.hse_id, 'ok'); renderHsePortal(view); })
            .catch(function (err) { showAlert(err.message, 'err'); });
        });
      }
      if (el('inspForm')) {
        el('inspForm').addEventListener('submit', function (e) {
          e.preventDefault();
          const p = {}; new FormData(e.target).forEach(function (v, k) { p[k] = v; });
          Api.call('hse.saveAssetInspection', p).then(function (r) { showAlert('Saved ' + r.data.inspection.inspection_id, 'ok'); renderHsePortal(view); })
            .catch(function (err) { showAlert(err.message, 'err'); });
        });
      }
      view.querySelectorAll('[data-att-permit]').forEach(function (b) { b.addEventListener('click', function () { openAttachmentModal('CLIENT_PERMIT', b.getAttribute('data-att-permit')); }); });
      view.querySelectorAll('[data-att-hse]').forEach(function (b) { b.addEventListener('click', function () { openAttachmentModal('HSE_RECORD', b.getAttribute('data-att-hse')); }); });
      view.querySelectorAll('[data-att-insp]').forEach(function (b) { b.addEventListener('click', function () { openAttachmentModal('INSPECTION', b.getAttribute('data-att-insp')); }); });
    });
  }

  // ---- Portal 6: Administration ----
  function renderAdminPortal(view) {
    const tab = State.subTab.ADMIN || 'USERS';
    Promise.all([
      Api.call('admin.listUsers', { pageSize: 100 }).then(function (r) { return r.data.rows || []; }),
      Api.call('admin.listAuditEvents', { pageSize: 100 }).then(function (r) { return r.data.rows || []; }),
      Api.call('admin.listSyncQueue', { pageSize: 100 }).then(function (r) { return r.data.rows || []; }),
      Api.call('admin.listBackupRuns', { pageSize: 50 }).then(function (r) { return r.data.rows || []; }),
      Api.call('admin.getSystemHealth', {}).then(function (r) { return r.data; })
    ]).then(function (res) {
      const users = res[0], audits = res[1], syncs = res[2], backups = res[3], health = res[4];
      let html = UI.portalHero(
        'Portal 6 — Administration',
        'Individual user access control, immutable audit logs, offline sync conflict resolution, backups, and system health.',
        '<button class="btn" id="audExpBtn">Export Audit CSV</button><button class="btn btn-primary" id="runBkpBtn">Run Backup Now</button>'
      );

      html += '<div class="tabs">' +
        '<button class="tab-btn ' + (tab === 'USERS' ? 'active' : '') + '" data-a-tab="USERS">Individual Users (' + users.length + ')</button>' +
        '<button class="tab-btn ' + (tab === 'AUDIT' ? 'active' : '') + '" data-a-tab="AUDIT">Audit Log (' + audits.length + ')</button>' +
        '<button class="tab-btn ' + (tab === 'SYNC' ? 'active' : '') + '" data-a-tab="SYNC">Sync Queue (' + syncs.length + ')</button>' +
        '<button class="tab-btn ' + (tab === 'BACKUPS' ? 'active' : '') + '" data-a-tab="BACKUPS">Backups &amp; Health</button>' +
        '</div>';

      if (tab === 'USERS') {
        html += '<div class="card"><h3>Provision Individual User (No Shared Generic Accounts)</h3><form id="userForm" class="form-grid">' +
          '<div class="field"><label>Full Name *</label><input name="full_name" required /></div>' +
          '<div class="field"><label>Individual Email *</label><input name="email" type="email" required placeholder="person@balsons..." /></div>' +
          '<div class="field"><label>Role *</label><select name="role_code"><option>HR</option><option>SUPERVISOR</option><option>GATE</option><option>STORES</option><option>STORES_LEAD</option><option>SITE_INCHARGE</option><option>HSE</option><option>MGMT</option><option>ADMIN</option></select></div>' +
          '<div class="field"><label>Department *</label><select name="department_code"><option>HR</option><option>GATE</option><option>STORES</option><option>HSE</option><option>MGMT</option><option>ADMIN</option></select></div>' +
          '<div class="field"><label>Initial Passcode (min 8 chars)</label><input name="initial_passcode" type="password" minlength="8" /></div>' +
          '<div class="field"><label>Approver Flags</label><div><label><input type="checkbox" name="is_stores_lead" /> Stores Lead</label> <label><input type="checkbox" name="is_stores_backup" /> Backup</label> <label><input type="checkbox" name="is_site_incharge" /> Site In-charge</label></div></div>' +
          '<div class="field" style="justify-content:flex-end;"><button class="btn btn-primary" type="submit">Create Individual User</button></div>' +
          '</form></div>';
        html += '<div class="card"><h3>Provisioned Users</h3>' + UI.renderTable([
          { label: 'ID', key: 'user_id' },
          { label: 'Email', key: 'email' },
          { label: 'Name', key: 'full_name' },
          { label: 'Role', key: 'role_code' },
          { label: 'Status', render: function (r) { return UI.statusBadge(r.status); } }
        ], users) + '</div>';
      } else if (tab === 'AUDIT') {
        html += '<div class="card"><h3>Immutable Audit History</h3>' + UI.renderTable([
          { label: 'Audit ID', key: 'audit_id' },
          { label: 'Timestamp', render: function (r) { return UI.esc(String(r.timestamp || '').slice(0, 19)); } },
          { label: 'Actor', key: 'actor_email' },
          { label: 'Role', key: 'actor_role' },
          { label: 'Action', key: 'action' },
          { label: 'Entity', render: function (r) { return UI.esc(r.entity_type + ':' + r.entity_id); } },
          { label: 'Context', key: 'device_context' }
        ], audits) + '</div>';
      } else if (tab === 'SYNC') {
        html += '<div class="card"><h3>Offline Sync Queue &amp; Conflict Review</h3>' + UI.renderTable([
          { label: 'Sync ID', key: 'sync_id' },
          { label: 'Local Tx', key: 'local_tx_id' },
          { label: 'Device', key: 'device_id' },
          { label: 'User', key: 'gate_user_email' },
          { label: 'Status', render: function (r) { return UI.statusBadge(r.status); } },
          { label: 'Conflict Reason', key: 'conflict_reason' }
        ], syncs, {
          actionsHtml: function (r) {
            return r.status === 'CONFLICT'
              ? '<button class="btn btn-sm btn-primary" data-res-sync="' + UI.esc(r.sync_id) + '">Resolve</button>' : '';
          }
        }) + '</div>';
      } else {
        html += '<div class="card"><h3>Log Separate Test-Copy Restore Verification</h3><form id="restoreTestForm" class="form-grid">' +
          '<div class="field"><label>Backup File ID</label><input name="backup_drive_file_id" /></div>' +
          '<div class="field"><label>Test Restore Sheet ID *</label><input name="test_restore_sheet_id" required placeholder="Separate TEST Sheet ID (never Prod)" /></div>' +
          '<div class="field"><label>Verification Notes *</label><input name="notes" required value="All 29 tabs and row counts verified" /></div>' +
          '<div class="field" style="justify-content:flex-end;"><button class="btn btn-primary" type="submit">Log Restore Verification</button></div>' +
          '</form></div>';
        html += '<div class="card"><h3>Backup &amp; Restore History</h3>' + UI.renderTable([
          { label: 'Backup ID', key: 'backup_id' },
          { label: 'Type', key: 'run_type' },
          { label: 'By', key: 'triggered_by' },
          { label: 'Status', render: function (r) { return UI.statusBadge(r.status); } },
          { label: 'Notes', key: 'notes' }
        ], backups) + '</div>';
        html += '<div class="card"><h3>System Health Alerts (' + (health.alerts.rows || []).length + ')</h3>' + UI.renderTable([
          { label: 'Health ID', key: 'health_id' },
          { label: 'Severity', render: function (r) { return UI.statusBadge(r.severity); } },
          { label: 'Module', key: 'module' },
          { label: 'Message', key: 'message' }
        ], health.alerts.rows || [], { emptyText: 'System healthy — no errors logged.' }) + '</div>';
      }

      view.innerHTML = html;
      el('runBkpBtn').addEventListener('click', function () {
        Api.call('admin.runBackup', {}).then(function (r) { showAlert('Backup ' + r.data.backupRun.backup_id + ' completed.', 'ok'); renderAdminPortal(view); })
          .catch(function (err) { showAlert(err.message, 'err'); });
      });
      el('audExpBtn').addEventListener('click', function () { exportBtnHandler('audit_events', 'CSV'); });
      view.querySelectorAll('[data-a-tab]').forEach(function (b) {
        b.addEventListener('click', function () { State.subTab.ADMIN = b.getAttribute('data-a-tab'); renderAdminPortal(view); });
      });
      if (el('userForm')) {
        el('userForm').addEventListener('submit', function (e) {
          e.preventDefault();
          const fd = new FormData(e.target);
          const p = {
            full_name: fd.get('full_name'), email: fd.get('email'), role_code: fd.get('role_code'),
            department_code: fd.get('department_code'), initial_passcode: fd.get('initial_passcode'),
            is_stores_lead: Boolean(fd.get('is_stores_lead')), is_stores_backup: Boolean(fd.get('is_stores_backup')),
            is_site_incharge: Boolean(fd.get('is_site_incharge')), status: 'ACTIVE'
          };
          Api.call('admin.saveUser', p).then(function (r) { showAlert('Created user ' + r.data.user.user_id, 'ok'); renderAdminPortal(view); })
            .catch(function (err) { showAlert(err.message, 'err'); });
        });
      }
      if (el('restoreTestForm')) {
        el('restoreTestForm').addEventListener('submit', function (e) {
          e.preventDefault();
          const p = {}; new FormData(e.target).forEach(function (v, k) { p[k] = v; });
          Api.call('admin.recordRestoreTest', p).then(function () { showAlert('Restore verification logged.', 'ok'); renderAdminPortal(view); })
            .catch(function (err) { showAlert(err.message, 'err'); });
        });
      }
      view.querySelectorAll('[data-res-sync]').forEach(function (b) {
        b.addEventListener('click', function () {
          const sid = b.getAttribute('data-res-sync');
          UI.openReasonDrawer({
            title: 'Resolve Sync Conflict ' + sid,
            description: 'Select how to resolve this Gate synchronization conflict and enter mandatory audit notes.',
            selectLabel: 'Resolution Action *',
            selectOptions: [
              { value: 'ACCEPT_SERVER', label: 'Accept Existing Server State' },
              { value: 'APPLY_CLIENT_OVERRIDE', label: 'Apply Offline Client Record' },
              { value: 'MARK_VOID', label: 'Mark Offline Submission Void' }
            ],
            submitLabel: 'Resolve Conflict',
            onSubmit: function (notes, choice) {
              Api.call('admin.resolveSyncConflict', { sync_id: sid, resolution_action: choice || 'ACCEPT_SERVER', resolution_notes: notes })
                .then(function () { showAlert('Conflict resolved & audited.', 'ok'); renderAdminPortal(view); })
                .catch(function (err) { showAlert(err.message, 'err'); });
            }
          });
        });
      });
    });
  }

  document.addEventListener('DOMContentLoaded', boot);
})(typeof window !== 'undefined' ? window : globalThis);
