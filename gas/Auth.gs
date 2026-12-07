/**
 * Auth.gs
 * Individual-user authentication and server-side RBAC enforcement.
 * Supports:
 *  1) Native Apps Script Session.getActiveUser().getEmail()
 *  2) Consumer-Gmail verified Google ID Token (when GOOGLE_OAUTH_CLIENT_ID is set)
 *  3) Individual salted SHA-256 credential + HMAC-SHA256 signed session token (zero shared accounts)
 */

const GENERIC_EMAIL_LOCAL_PARTS = ['admin', 'gate', 'stores', 'hr', 'hse', 'shared', 'info', 'office', 'site', 'team', 'portal', 'portals', 'support'];

/**
 * Diagnostic function for the Mandatory Technical Gate test deployment.
 */
function probeSessionIdentity() {
  const activeEmail = String(Session.getActiveUser().getEmail() || '').trim();
  const props = PropertiesService.getScriptProperties();
  return {
    envMode: props.getProperty('ENV_MODE') || 'UNSET',
    activeUserPresent: Boolean(activeEmail),
    oauthClientConfigured: Boolean(props.getProperty('GOOGLE_OAUTH_CLIENT_ID')),
    timestamp: nowIso_()
  };
}

/**
 * Resolves the authenticated individual user for an API call, or throws 401/403.
 */
function resolveAuthenticatedUser_(payload) {
  const token = payload && payload.__authToken ? String(payload.__authToken) : '';
  const nativeEmail = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();

  let verifiedEmail = '';
  let authMethod = '';

  if (nativeEmail) {
    verifiedEmail = nativeEmail;
    authMethod = 'GOOGLE_SESSION';
  } else if (token) {
    const claims = verifySessionToken_(token);
    verifiedEmail = claims.email;
    authMethod = claims.authMethod || 'INDIVIDUAL_TOKEN';
  }

  if (!verifiedEmail) {
    throw makeApiError_('AUTH_REQUIRED', 'Individual sign-in required.');
  }

  const user = findTabObject_('users', 'email', verifiedEmail);
  if (!user) {
    throw makeApiError_('ACCOUNT_NOT_PROVISIONED', 'Account is not provisioned for BALSONS JTRWF: ' + verifiedEmail);
  }
  if (String(user.status).toUpperCase() !== 'ACTIVE') {
    throw makeApiError_('ACCOUNT_INACTIVE', 'Account is ' + user.status + '. Contact BALSONS Administration.');
  }

  user._authMethod = authMethod;
  return stripInternalRowMeta_(user);
}

/**
 * Individual sign-in via Google Identity ID token (for consumer Gmail deployments).
 */
function signInWithGoogleToken_(payload) {
  const idToken = payload && payload.idToken ? String(payload.idToken).trim() : '';
  if (!idToken) throw makeApiError_('VALIDATION_ERROR', 'Google ID token is required.');

  const expectedClientId = PropertiesService.getScriptProperties().getProperty('GOOGLE_OAUTH_CLIENT_ID');
  if (!expectedClientId) {
    throw makeApiError_('AUTH_CONFIG_MISSING', 'Google Sign-In client ID is not configured.');
  }

  const resp = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), { muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) {
    throw makeApiError_('AUTH_INVALID', 'Invalid Google identity token.');
  }
  const info = JSON.parse(resp.getContentText() || '{}');
  if (info.aud !== expectedClientId || String(info.email_verified) !== 'true' || !info.email) {
    throw makeApiError_('AUTH_INVALID', 'Unverified Google identity token.');
  }

  return issueVerifiedUserSession_(String(info.email).toLowerCase(), 'GOOGLE_ID_TOKEN');
}

const MAX_FAILED_LOGINS = 5;
const LOGIN_LOCKOUT_SECONDS = 900; // 15 minutes

function getLoginRateKey_(email) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(email || '').toLowerCase(), Utilities.Charset.UTF_8);
  return 'LFAIL_' + Utilities.base64EncodeWebSafe(digest).slice(0, 24);
}

function checkLoginRateLimit_(email) {
  const cache = CacheService.getScriptCache();
  const raw = cache.get(getLoginRateKey_(email));
  if (!raw) return 0;
  const count = parseInt(raw, 10) || 0;
  if (count >= MAX_FAILED_LOGINS) {
    throw makeApiError_('RATE_LIMITED', 'Too many failed sign-in attempts. Please wait 15 minutes before retrying.');
  }
  return count;
}

function recordFailedLoginAttempt_(email, user) {
  const cache = CacheService.getScriptCache();
  const key = getLoginRateKey_(email);
  const nextCount = (parseInt(cache.get(key) || '0', 10) || 0) + 1;
  cache.put(key, String(nextCount), LOGIN_LOCKOUT_SECONDS);
  if (user) {
    logAudit_({
      actor: { email: email, role_code: user.role_code },
      portal: 'ADMIN',
      action: nextCount >= MAX_FAILED_LOGINS ? 'LOGIN_RATE_LIMITED' : 'LOGIN_FAILED',
      entityType: 'users',
      entityId: user.user_id,
      newSummary: { attempts: nextCount }
    });
  }
}

function clearFailedLoginAttempts_(email) {
  CacheService.getScriptCache().remove(getLoginRateKey_(email));
}

/**
 * Individual sign-in via Admin-provisioned per-user email + personal passcode.
 */
function signInWithPasscode_(payload) {
  const email = String((payload && payload.email) || '').trim().toLowerCase();
  const passcode = String((payload && payload.passcode) || '');
  if (!email || !passcode) {
    throw makeApiError_('VALIDATION_ERROR', 'Email and personal passcode are required.');
  }

  checkLoginRateLimit_(email);

  const user = findTabObject_('users', 'email', email);
  if (!user) {
    recordFailedLoginAttempt_(email, null);
    throw makeApiError_('AUTH_INVALID', 'Invalid email or passcode.');
  }
  if (String(user.status).toUpperCase() !== 'ACTIVE') {
    throw makeApiError_('ACCOUNT_INACTIVE', 'Account is ' + user.status + '. Contact Administration.');
  }

  const props = PropertiesService.getScriptProperties();
  const storedRaw = props.getProperty('CRED_' + user.user_id);
  if (!storedRaw) {
    throw makeApiError_('AUTH_NOT_SET', 'Personal passcode is not provisioned yet. Ask Administration to set an initial passcode.');
  }
  const cred = JSON.parse(storedRaw);
  const candidateHash = hashPasscode_(cred.salt, passcode);
  if (candidateHash !== cred.hash) {
    recordFailedLoginAttempt_(email, user);
    throw makeApiError_('AUTH_INVALID', 'Invalid email or passcode.');
  }

  clearFailedLoginAttempts_(email);
  return issueVerifiedUserSession_(email, 'INDIVIDUAL_PASSCODE', Boolean(cred.mustChange));
}

function changeOwnPasscode_(user, payload) {
  const currentPass = String((payload && payload.currentPasscode) || '');
  const newPass = String((payload && payload.newPasscode) || '');
  if (newPass.length < 8) {
    throw makeApiError_('VALIDATION_ERROR', 'New passcode must be at least 8 characters.', { newPasscode: 'Minimum 8 characters' });
  }
  const props = PropertiesService.getScriptProperties();
  const storedRaw = props.getProperty('CRED_' + user.user_id);
  if (storedRaw) {
    const cred = JSON.parse(storedRaw);
    if (hashPasscode_(cred.salt, currentPass) !== cred.hash) {
      throw makeApiError_('AUTH_INVALID', 'Current passcode is incorrect.', { currentPasscode: 'Incorrect current passcode' });
    }
  }
  setUserPasscodeInternal_(user.user_id, newPass, false);
  logAudit_({
    actor: user,
    portal: 'ADMIN',
    action: 'USER_PASSCODE_CHANGED',
    entityType: 'users',
    entityId: user.user_id,
    newSummary: { selfChange: true }
  });
  return { updated: true };
}

function setUserPasscodeInternal_(userId, rawPasscode, mustChange) {
  const salt = Utilities.getUuid().replace(/-/g, '');
  const hash = hashPasscode_(salt, rawPasscode);
  PropertiesService.getScriptProperties().setProperty(
    'CRED_' + userId,
    JSON.stringify({ salt: salt, hash: hash, mustChange: Boolean(mustChange), updatedAt: nowIso_() })
  );
}

function hashPasscode_(salt, passcode) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + passcode, Utilities.Charset.UTF_8);
  return Utilities.base64Encode(digest);
}

function issueVerifiedUserSession_(email, authMethod, mustChangePasscode) {
  const user = findTabObject_('users', 'email', email);
  if (!user || String(user.status).toUpperCase() !== 'ACTIVE') {
    throw makeApiError_('ACCOUNT_NOT_PROVISIONED', 'User account is not active.');
  }
  const now = nowIso_();
  updateTabObject_('users', 'user_id', user.user_id, { last_login_at: now });

  const timeoutMin = parseInt(PropertiesService.getScriptProperties().getProperty('SESSION_TIMEOUT_MIN') || '30', 10) || 30;
  const expMs = Date.now() + timeoutMin * 60 * 1000;
  const claims = {
    userId: user.user_id,
    email: user.email,
    roleCode: user.role_code,
    authMethod: authMethod,
    exp: expMs
  };
  const token = signSessionClaims_(claims);

  logAudit_({
    actor: user,
    portal: 'ADMIN',
    action: 'USER_SESSION_OPENED',
    entityType: 'users',
    entityId: user.user_id,
    newSummary: { authMethod: authMethod }
  });

  const cleanUser = stripInternalRowMeta_(user);
  return {
    token: token,
    expiresAt: new Date(expMs).toISOString(),
    mustChangePasscode: Boolean(mustChangePasscode),
    context: buildSessionContext_(cleanUser)
  };
}

function signSessionClaims_(claims) {
  const secret = PropertiesService.getScriptProperties().getProperty('SESSION_HMAC_SECRET');
  const body = Utilities.base64EncodeWebSafe(JSON.stringify(claims));
  const sigBytes = Utilities.computeHmacSha256Signature(body, secret);
  const sig = Utilities.base64EncodeWebSafe(sigBytes);
  return body + '.' + sig;
}

function verifySessionToken_(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) throw makeApiError_('SESSION_EXPIRED', 'Invalid session token. Please sign in again.');
  const secret = PropertiesService.getScriptProperties().getProperty('SESSION_HMAC_SECRET');
  const expectedSig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(parts[0], secret));
  if (parts[1] !== expectedSig) {
    throw makeApiError_('SESSION_EXPIRED', 'Session signature invalid. Please sign in again.');
  }
  const claims = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString());
  if (!claims.exp || Date.now() > claims.exp) {
    throw makeApiError_('SESSION_EXPIRED', 'Session timed out. Please sign in again.');
  }
  return claims;
}

function buildSessionContext_(user) {
  const perms = readTabObjects_('permissions').filter(function (p) {
    return p.role_code === user.role_code && (p.allowed === true || String(p.allowed).toUpperCase() === 'TRUE');
  }).map(stripInternalRowMeta_);

  const roles = readTabObjects_('roles').map(stripInternalRowMeta_);
  const settingsRows = readTabObjects_('system_settings').map(stripInternalRowMeta_);
  const settings = {};
  settingsRows.forEach(function (s) { settings[s.setting_key] = s.setting_value; });

  const lists = readTabObjects_('controlled_lists')
    .filter(function (l) { return l.is_active === true || String(l.is_active).toUpperCase() === 'TRUE'; })
    .map(stripInternalRowMeta_);

  const departments = readTabObjects_('departments').map(stripInternalRowMeta_);
  const shifts = readTabObjects_('shifts').map(stripInternalRowMeta_);

  return {
    user: user,
    role: roles.find(function (r) { return r.role_code === user.role_code; }) || null,
    permissions: perms,
    settings: settings,
    controlledLists: lists,
    departments: departments,
    shifts: shifts,
    envMode: PropertiesService.getScriptProperties().getProperty('ENV_MODE') || 'TEST'
  };
}

/**
 * Default-deny RBAC check. Checks role permissions + approver flags.
 */
function hasPermission_(user, resource, action) {
  if (!user || String(user.status).toUpperCase() !== 'ACTIVE') return false;
  if (user.role_code === 'ADMIN' || user.role_code === 'MGMT') return true;
  if (resource === 'approvals' && action === 'APPROVE_L1') {
    if (isTrue_(user.is_stores_lead) || isTrue_(user.is_stores_backup)) return true;
  }
  if (resource === 'approvals' && action === 'APPROVE_L2') {
    if (isTrue_(user.is_site_incharge)) return true;
  }

  const perms = readTabObjects_('permissions');
  for (let i = 0; i < perms.length; i++) {
    const p = perms[i];
    if (p.role_code !== user.role_code) continue;
    if (!isTrue_(p.allowed)) continue;
    if ((p.resource === '*' || p.resource === resource) && (p.action === '*' || p.action === action)) {
      return true;
    }
  }
  return false;
}

function assertAuthorized_(user, resource, action) {
  if (!hasPermission_(user, resource, action)) {
    logAudit_({
      actor: user,
      portal: resource,
      action: 'AUTH_DENIED',
      entityType: resource,
      entityId: action,
      newSummary: { role: user.role_code }
    });
    throw makeApiError_('FORBIDDEN', 'Access denied: role ' + user.role_code + ' cannot perform ' + action + ' on ' + resource + '.');
  }
}

function validateIndividualEmail_(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    throw makeApiError_('VALIDATION_ERROR', 'Valid individual email is required.', { email: 'Invalid email format' });
  }
  const localPart = clean.split('@')[0];
  if (GENERIC_EMAIL_LOCAL_PARTS.indexOf(localPart) !== -1) {
    throw makeApiError_('VALIDATION_ERROR', 'Shared generic email aliases (e.g. ' + localPart + '@) are not permitted. Use an individual account.', { email: 'Individual email required' });
  }
  return clean;
}

function isTrue_(val) {
  return val === true || String(val).toUpperCase() === 'TRUE';
}
