/**
 * DriveFiles.gs
 * Restricted Google Drive attachment storage & metadata management.
 */

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];
const MAX_ATTACHMENT_BYTES = 5242880; // 5 MB

function resolveDriveFolderProperty_(linkedType) {
  switch (String(linkedType || '').toUpperCase()) {
    case 'EMPLOYEE':
      return 'DRIVE_FOLDER_HR';
    case 'GATE_MOVEMENT':
      return 'DRIVE_FOLDER_GATE';
    case 'STOCK_TX':
    case 'DISCREPANCY':
      return 'DRIVE_FOLDER_STORES';
    case 'TOOL':
    case 'EQUIPMENT':
      return 'DRIVE_FOLDER_EQUIPMENT';
    case 'INSPECTION':
    case 'HSE_RECORD':
    case 'CLIENT_PERMIT':
      return 'DRIVE_FOLDER_HSE';
    default:
      return 'DRIVE_ROOT_FOLDER_ID';
  }
}

function resolvePortalResourceForAttachment_(linkedType) {
  switch (String(linkedType || '').toUpperCase()) {
    case 'EMPLOYEE': return 'employees';
    case 'GATE_MOVEMENT': return 'gate_movements';
    case 'STOCK_TX': return 'stock_transactions';
    case 'DISCREPANCY': return 'delivery_discrepancies';
    case 'TOOL': return 'tools';
    case 'EQUIPMENT': return 'equipment';
    case 'INSPECTION': return 'inspections';
    case 'HSE_RECORD': return 'hse_records';
    case 'CLIENT_PERMIT': return 'client_permits';
    default: return 'attachments';
  }
}

function uploadAttachment_(user, payload) {
  const p = payload || {};
  const linkedType = String(p.linked_type || '').toUpperCase();
  const linkedId = String(p.linked_id || '').trim();
  const fileName = String(p.file_name || '').replace(/[^\w.\-() ]+/g, '_').trim();
  const mimeType = String(p.mime_type || '').toLowerCase();
  const base64Data = String(p.base64Data || '').replace(/^data:[^;]+;base64,/, '');
  const visibility = String(p.visibility || 'INTERNAL_PORTAL').toUpperCase();

  if (!linkedType || !linkedId || !fileName || !base64Data) {
    throw makeApiError_('VALIDATION_ERROR', 'linked_type, linked_id, file_name, and file content are required.');
  }
  if (ALLOWED_MIME_TYPES.indexOf(mimeType) === -1) {
    throw makeApiError_('INVALID_FILE_TYPE', 'Only JPEG, PNG, and PDF files are permitted.');
  }

  const parentResource = resolvePortalResourceForAttachment_(linkedType);
  if (!hasPermission_(user, parentResource, 'CREATE') && !hasPermission_(user, parentResource, 'UPDATE')) {
    assertAuthorized_(user, 'attachments', 'CREATE');
  }

  const bytes = Utilities.base64Decode(base64Data);
  if (bytes.length > MAX_ATTACHMENT_BYTES) {
    throw makeApiError_('FILE_TOO_LARGE', 'File exceeds the 5 MB limit after compression.');
  }

  const folderId = PropertiesService.getScriptProperties().getProperty(resolveDriveFolderProperty_(linkedType));
  if (!folderId) throw makeApiError_('INTERNAL_ERROR', 'Target Drive folder is not configured.');

  const folder = DriveApp.getFolderById(folderId);
  const blob = Utilities.newBlob(bytes, mimeType, linkedId + '_' + fileName);
  const driveFile = folder.createFile(blob);
  driveFile.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);

  const checksumBytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes);
  const checksum = checksumBytes.map(function (b) {
    const v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');

  const attachment = {
    attachment_id: nextId('ATTCH', false),
    project_code: 'JTRWF',
    linked_type: linkedType,
    linked_id: linkedId,
    file_name: fileName,
    mime_type: mimeType,
    file_size_bytes: bytes.length,
    sha256_or_checksum: checksum,
    drive_file_id: driveFile.getId(),
    drive_folder_id: folderId,
    visibility: visibility === 'RESTRICTED_HR_HSE' ? 'RESTRICTED_HR_HSE' : 'INTERNAL_PORTAL',
    uploaded_by: user.email,
    uploaded_at: nowIso_(),
    status: 'ACTIVE'
  };

  insertTabObject_('attachments', attachment);
  logAudit_({
    actor: user,
    portal: parentResource,
    action: 'ATTACHMENT_UPLOADED',
    entityType: linkedType,
    entityId: linkedId,
    newSummary: { attachment_id: attachment.attachment_id, file_name: fileName, size: bytes.length }
  });
  return { attachment: attachment };
}

function listAttachmentsForRecord_(user, payload) {
  const p = payload || {};
  const linkedType = String(p.linked_type || '').toUpperCase();
  const linkedId = String(p.linked_id || '').trim();
  const parentResource = resolvePortalResourceForAttachment_(linkedType);
  if (!hasPermission_(user, parentResource, 'READ') && !hasPermission_(user, 'attachments', 'READ')) {
    assertAuthorized_(user, parentResource, 'READ');
  }

  return readTabObjects_('attachments').filter(function (a) {
    if (a.status !== 'ACTIVE') return false;
    if (linkedType && a.linked_type !== linkedType) return false;
    if (linkedId && a.linked_id !== linkedId) return false;
    if (a.visibility === 'RESTRICTED_HR_HSE' && ['HR', 'HSE', 'ADMIN', 'MGMT'].indexOf(user.role_code) === -1) {
      return false;
    }
    return true;
  }).map(stripInternalRowMeta_);
}

function getAttachmentPreview_(user, payload) {
  const attachmentId = String((payload && payload.attachment_id) || '').trim();
  const att = findTabObject_('attachments', 'attachment_id', attachmentId);
  if (!att || att.status !== 'ACTIVE') {
    throw makeApiError_('NOT_FOUND', 'Attachment not found.');
  }
  const parentResource = resolvePortalResourceForAttachment_(att.linked_type);
  if (!hasPermission_(user, parentResource, 'READ') && !hasPermission_(user, 'attachments', 'READ')) {
    assertAuthorized_(user, parentResource, 'READ');
  }
  if (att.visibility === 'RESTRICTED_HR_HSE' && ['HR', 'HSE', 'ADMIN', 'MGMT'].indexOf(user.role_code) === -1) {
    throw makeApiError_('FORBIDDEN', 'Restricted HR/HSE attachment cannot be accessed by your role.');
  }

  const file = DriveApp.getFileById(att.drive_file_id);
  const base64 = Utilities.base64Encode(file.getBlob().getBytes());
  logAudit_({
    actor: user,
    portal: parentResource,
    action: 'ATTACHMENT_VIEWED',
    entityType: 'attachments',
    entityId: att.attachment_id
  });
  return {
    attachment_id: att.attachment_id,
    file_name: att.file_name,
    mime_type: att.mime_type,
    dataUrl: 'data:' + att.mime_type + ';base64,' + base64
  };
}
