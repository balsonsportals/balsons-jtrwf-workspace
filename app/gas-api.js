/**
 * app/gas-api.js
 * Unified client transport adapter:
 *  - Uses google.script.run.apiDispatch(action, payload) in Apps Script Web App
 *  - Falls back to window.BalsonsGasMock.dispatch(action, payload) in local/static preview
 */
(function (global) {
  'use strict';

  const TOKEN_KEY = 'balsons_jtrwf_auth_token';

  function isGasEnv() {
    return typeof global.google !== 'undefined' &&
      global.google.script &&
      global.google.script.run;
  }

  function getAuthToken() {
    try {
      return global.sessionStorage.getItem(TOKEN_KEY) || '';
    } catch (e) {
      return '';
    }
  }

  function setAuthToken(token) {
    try {
      if (token) {
        global.sessionStorage.setItem(TOKEN_KEY, token);
      } else {
        global.sessionStorage.removeItem(TOKEN_KEY);
      }
    } catch (e) {
      // Ignore storage denial
    }
  }

  function callApi(action, payload) {
    const reqPayload = Object.assign({}, payload || {});
    const token = getAuthToken();
    if (token && !reqPayload.__authToken) {
      reqPayload.__authToken = token;
    }

    if (isGasEnv()) {
      return new Promise(function (resolve, reject) {
        global.google.script.run
          .withSuccessHandler(function (res) {
            if (!res) {
              reject({ ok: false, code: 'INTERNAL_ERROR', message: 'Empty server response.' });
              return;
            }
            if (res.ok) {
              resolve(res);
            } else {
              reject(res);
            }
          })
          .withFailureHandler(function (err) {
            reject({
              ok: false,
              code: 'NETWORK_ERROR',
              message: (err && err.message) ? err.message : 'Unable to reach Apps Script server.'
            });
          })
          .apiDispatch(action, reqPayload);
      });
    }

    if (global.BalsonsGasMock && typeof global.BalsonsGasMock.dispatch === 'function') {
      return Promise.resolve().then(function () {
        const res = global.BalsonsGasMock.dispatch(action, reqPayload);
        if (res && res.ok) return res;
        return Promise.reject(res || { ok: false, code: 'INTERNAL_ERROR', message: 'Mock error' });
      });
    }

    return Promise.reject({
      ok: false,
      code: 'NO_BACKEND',
      message: 'Neither Apps Script runtime nor gas-mock.js is loaded.'
    });
  }

  global.BalsonsApi = {
    isGasEnv: isGasEnv,
    call: callApi,
    getAuthToken: getAuthToken,
    setAuthToken: setAuthToken
  };
})(typeof window !== 'undefined' ? window : globalThis);
