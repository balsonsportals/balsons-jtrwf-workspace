/**
 * app/components.js
 * Shared UI helpers: status badges, branded hero banners, tables, image compression (<= 1 MB),
 * CSV download, detail drawer, and in-app reason/confirmation drawer (replaces browser prompt).
 */
(function (global) {
  'use strict';

  function esc(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function statusBadge(val) {
    const s = String(val || '').toUpperCase();
    let cls = 'info';
    if (['ACTIVE', 'VALID', 'VALID_REFERENCE', 'APPROVED', 'CLOSED', 'MATCHED', 'VERIFIED_CORRECTED', 'SYNCED', 'RESOLVED', 'SUCCESS', 'VERIFIED', 'PASS', 'AVAILABLE', 'RETURNED'].indexOf(s) !== -1) {
      cls = 'ok';
    } else if (['EXPIRING_SOON', 'DUE_SOON', 'WARNING', 'PENDING', 'PENDING_L1', 'PENDING_L2', 'OPEN', 'ISSUED', 'ISSUED_OUT', 'PENDING_SYNC', 'ONLINE'].indexOf(s) !== -1) {
      cls = 'warn';
    } else if (['EXPIRED', 'OVERDUE', 'FAILED', 'REJECTED', 'CONFLICT', 'DISCREPANCY', 'DEACTIVATED', 'DISPOSED', 'SCRAPPED', 'INACTIVE'].indexOf(s) !== -1) {
      cls = 'err';
    }
    return '<span class="badge ' + cls + '">' + esc(s || 'N/A') + '</span>';
  }

  function portalHero(title, subtitle, actionsHtml) {
    return '<div class="portal-hero">' +
      '<div><h1>' + esc(title) + '</h1><p>' + esc(subtitle) + '</p></div>' +
      '<div class="btn-row">' + (actionsHtml || '') + '</div>' +
      '</div>';
  }

  function renderTable(columns, rows, options) {
    const opts = options || {};
    if (!rows || rows.length === 0) {
      return '<div class="empty-state">' + esc(opts.emptyText || 'No records yet — operational registers start empty.') + '</div>';
    }
    let html = '<div class="table-wrap"><table><thead><tr>';
    columns.forEach(function (c) { html += '<th>' + esc(c.label) + '</th>'; });
    if (opts.actionsHtml) html += '<th>Actions</th>';
    html += '</tr></thead><tbody>';
    rows.forEach(function (row, idx) {
      html += '<tr>';
      columns.forEach(function (c) {
        const raw = typeof c.render === 'function' ? c.render(row) : esc(row[c.key]);
        html += '<td>' + raw + '</td>';
      });
      if (opts.actionsHtml) {
        html += '<td>' + opts.actionsHtml(row, idx) + '</td>';
      }
      html += '</tr>';
    });
    html += '</tbody></table></div>';
    return html;
  }

  function readAndCompressFile(file) {
    return new Promise(function (resolve, reject) {
      const mime = String(file.type || '').toLowerCase();
      if (['image/jpeg', 'image/png', 'application/pdf'].indexOf(mime) === -1) {
        reject(new Error('Only JPEG, PNG, and PDF files are permitted.'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('Could not read selected file.')); };
      reader.onload = function (evt) {
        const dataUrl = evt.target.result;
        if (mime === 'application/pdf' || file.size <= 350000) {
          if (file.size > 5242880) {
            reject(new Error('File exceeds 5 MB maximum limit.'));
            return;
          }
          resolve({ file_name: file.name, mime_type: mime, base64Data: dataUrl.split(',')[1] });
          return;
        }
        const img = new Image();
        img.onload = function () {
          const maxEdge = 1280;
          let w = img.width;
          let h = img.height;
          if (w > maxEdge || h > maxEdge) {
            if (w >= h) { h = Math.round((h * maxEdge) / w); w = maxEdge; }
            else { w = Math.round((w * maxEdge) / h); h = maxEdge; }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const compressed = canvas.toDataURL('image/jpeg', 0.75);
          resolve({
            file_name: file.name.replace(/\.[^.]+$/, '') + '.jpg',
            mime_type: 'image/jpeg',
            base64Data: compressed.split(',')[1]
          });
        };
        img.onerror = function () { reject(new Error('Invalid image file.')); };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function downloadBase64File(fileName, mimeType, base64) {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function openDrawer(title, bodyHtml, onBind) {
    const backdrop = document.getElementById('drawerBackdrop');
    document.getElementById('drawerTitle').textContent = title;
    const body = document.getElementById('drawerBody');
    body.innerHTML = bodyHtml;
    backdrop.classList.remove('hidden');
    if (typeof onBind === 'function') onBind(body);
  }

  function closeDrawer() {
    document.getElementById('drawerBackdrop').classList.add('hidden');
  }

  /**
   * Branded in-app reason / confirmation drawer (replaces native browser prompt/confirm).
   */
  function openReasonDrawer(opts) {
    const o = opts || {};
    let html = '<p style="font-size:13px;color:#52627A;margin-top:0;">' + esc(o.description || 'Please confirm this action.') + '</p>';
    html += '<form id="reasonDrawerForm" class="form-grid" style="grid-template-columns:1fr;">';
    if (o.selectOptions && o.selectOptions.length) {
      html += '<div class="field"><label>' + esc(o.selectLabel || 'Action *') + '</label><select name="actionChoice">';
      o.selectOptions.forEach(function (opt) {
        html += '<option value="' + esc(opt.value) + '">' + esc(opt.label) + '</option>';
      });
      html += '</select></div>';
    }
    html += '<div class="field"><label>' + esc(o.reasonLabel || 'Mandatory Reason / Comments *') + '</label>' +
      '<textarea name="reasonText" rows="3" required placeholder="' + esc(o.placeholder || 'Enter audited reason...') + '"></textarea></div>';
    html += '<div class="btn-row"><button class="btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + '" type="submit">' + esc(o.submitLabel || 'Confirm') + '</button>' +
      '<button class="btn" type="button" id="cancelReasonBtn">Cancel</button></div></form>';

    openDrawer(o.title || 'Confirm Action', html, function (body) {
      body.querySelector('#cancelReasonBtn').addEventListener('click', closeDrawer);
      body.querySelector('#reasonDrawerForm').addEventListener('submit', function (e) {
        e.preventDefault();
        const fd = new FormData(e.target);
        const reasonText = String(fd.get('reasonText') || '').trim();
        if (!reasonText) return;
        const choice = fd.get('actionChoice') || null;
        closeDrawer();
        if (typeof o.onSubmit === 'function') o.onSubmit(reasonText, choice);
      });
    });
  }

  global.BalsonsUI = {
    esc: esc,
    statusBadge: statusBadge,
    portalHero: portalHero,
    renderTable: renderTable,
    readAndCompressFile: readAndCompressFile,
    downloadBase64File: downloadBase64File,
    openDrawer: openDrawer,
    closeDrawer: closeDrawer,
    openReasonDrawer: openReasonDrawer
  };
})(typeof window !== 'undefined' ? window : globalThis);
