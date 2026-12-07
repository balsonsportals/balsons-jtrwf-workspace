/**
 * app/offline-store.js
 * IndexedDB offline Gate storage (balsons_jtrwf_gate_db) with idempotent local_tx_id queueing,
 * reference cache, and deferred photo blobs.
 */
(function (global) {
  'use strict';

  const DB_NAME = 'balsons_jtrwf_gate_db';
  const DB_VERSION = 1;
  const STORES = ['device_meta', 'ref_cache', 'pending_tx', 'pending_blobs'];

  let _dbPromise = null;

  function openDb() {
    if (_dbPromise) return _dbPromise;
    _dbPromise = new Promise(function (resolve, reject) {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is unavailable in this environment.'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (evt) {
        const db = evt.target.result;
        STORES.forEach(function (name) {
          if (!db.objectStoreNames.contains(name)) {
            const keyPath = name === 'device_meta' ? 'key'
              : (name === 'ref_cache' ? 'cache_key'
                : (name === 'pending_tx' ? 'local_tx_id' : 'local_blob_id'));
            db.createObjectStore(name, { keyPath: keyPath });
          }
        });
      };
      req.onsuccess = function (evt) { resolve(evt.target.result); };
      req.onerror = function (evt) { reject(evt.target.error); };
    });
    return _dbPromise;
  }

  function withStore(storeName, mode, fn) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        if (req && typeof req === 'object' && 'onsuccess' in req) {
          req.onsuccess = function () { resolve(req.result); };
          req.onerror = function () { reject(req.error); };
        } else {
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { reject(tx.error); };
        }
      });
    });
  }

  function generateUuidV4() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return global.crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function getOrCreateDeviceId() {
    return withStore('device_meta', 'readonly', function (s) { return s.get('device_id'); })
      .then(function (rec) {
        if (rec && rec.value) return rec.value;
        const devId = 'DEV-GATE-' + generateUuidV4().slice(0, 8).toUpperCase();
        return withStore('device_meta', 'readwrite', function (s) {
          return s.put({ key: 'device_id', value: devId, created_at: new Date().toISOString() });
        }).then(function () { return devId; });
      });
  }

  function saveRefSnapshot(snapshot) {
    return Promise.all([
      withStore('ref_cache', 'readwrite', function (s) {
        return s.put({ cache_key: 'snapshot', data: snapshot });
      }),
      withStore('device_meta', 'readwrite', function (s) {
        return s.put({ key: 'last_ref_sync_at', value: snapshot.syncedAt || new Date().toISOString() });
      })
    ]);
  }

  function getRefSnapshot() {
    return withStore('ref_cache', 'readonly', function (s) { return s.get('snapshot'); })
      .then(function (rec) { return rec ? rec.data : null; });
  }

  function getMeta(key) {
    return withStore('device_meta', 'readonly', function (s) { return s.get(key); })
      .then(function (rec) { return rec ? rec.value : null; });
  }

  function enqueueOfflineTx(entry) {
    return getOrCreateDeviceId().then(function (deviceId) {
      const tx = Object.assign({
        local_tx_id: generateUuidV4(),
        device_id: deviceId,
        original_event_time: new Date().toISOString(),
        local_status: 'PENDING_SYNC',
        retry_count: 0,
        last_error: '',
        server_gate_id: ''
      }, entry);
      return withStore('pending_tx', 'readwrite', function (s) { return s.put(tx); })
        .then(function () { return tx; });
    });
  }

  function listPendingTx() {
    return withStore('pending_tx', 'readonly', function (s) { return s.getAll(); })
      .then(function (rows) {
        return (rows || []).sort(function (a, b) {
          return String(a.original_event_time || '').localeCompare(String(b.original_event_time || ''));
        });
      });
  }

  function updatePendingTx(tx) {
    return withStore('pending_tx', 'readwrite', function (s) { return s.put(tx); });
  }

  function removePendingTx(localTxId) {
    return withStore('pending_tx', 'readwrite', function (s) { return s.delete(localTxId); });
  }

  function enqueueOfflineBlob(blobRec) {
    const rec = Object.assign({
      local_blob_id: generateUuidV4(),
      upload_status: 'PENDING_UPLOAD'
    }, blobRec);
    return withStore('pending_blobs', 'readwrite', function (s) { return s.put(rec); })
      .then(function () { return rec; });
  }

  function listPendingBlobs() {
    return withStore('pending_blobs', 'readonly', function (s) { return s.getAll(); });
  }

  function removePendingBlob(localBlobId) {
    return withStore('pending_blobs', 'readwrite', function (s) { return s.delete(localBlobId); });
  }

  function requestPersistence() {
    if (global.navigator && global.navigator.storage && typeof global.navigator.storage.persist === 'function') {
      return global.navigator.storage.persist().catch(function () { return false; });
    }
    return Promise.resolve(false);
  }

  global.BalsonsOfflineStore = {
    generateUuidV4: generateUuidV4,
    getOrCreateDeviceId: getOrCreateDeviceId,
    saveRefSnapshot: saveRefSnapshot,
    getRefSnapshot: getRefSnapshot,
    getMeta: getMeta,
    enqueueOfflineTx: enqueueOfflineTx,
    listPendingTx: listPendingTx,
    updatePendingTx: updatePendingTx,
    removePendingTx: removePendingTx,
    enqueueOfflineBlob: enqueueOfflineBlob,
    listPendingBlobs: listPendingBlobs,
    removePendingBlob: removePendingBlob,
    requestPersistence: requestPersistence
  };
})(typeof window !== 'undefined' ? window : globalThis);
