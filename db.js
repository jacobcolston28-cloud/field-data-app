/* Write-through storage: IndexedDB log (append-only, hash-chained),
   photo blobs, and a second copy of each visit log in the private file store. DRAFT. */
(function () {
  'use strict';
  const C = self.FDCore;
  const DB_NAME = 'field_data_v1';
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const rq = indexedDB.open(DB_NAME, 1);
      rq.onupgradeneeded = () => {
        const db = rq.result;
        const log = db.createObjectStore('log', { keyPath: 'record_id' });
        log.createIndex('visit', 'visit_id');
        db.createObjectStore('visits', { keyPath: 'visit_id' });
        const ph = db.createObjectStore('photos', { keyPath: 'photo_id' });
        ph.createIndex('visit', 'visit_id');
        db.createObjectStore('kv', { keyPath: 'k' });
      };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
    });
    return dbp;
  }
  function tx(store, mode, fn) {
    return open().then(db => new Promise((res, rej) => {
      const t = db.transaction(store, mode);
      let out;
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('aborted'));
      out = fn(t);
    }));
  }
  function reqP(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }

  async function getAll(store, index, key) {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(store, 'readonly');
      const s = index ? t.objectStore(store).index(index) : t.objectStore(store);
      const r = key !== undefined ? s.getAll(key) : s.getAll();
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function get(store, key) {
    const db = await open();
    return new Promise((res, rej) => {
      const r = db.transaction(store, 'readonly').objectStore(store).get(key);
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  function put(store, val) { return tx(store, 'readwrite', t => { t.objectStore(store).put(val); }); }
  function del(store, key) { return tx(store, 'readwrite', t => { t.objectStore(store).delete(key); }); }
  async function deleteByIndex(store, index, key) {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(store, 'readwrite');
      const r = t.objectStore(store).index(index).openCursor(IDBKeyRange.only(key));
      r.onsuccess = () => { const c = r.result; if (c) { c.delete(); c.continue(); } };
      t.oncomplete = () => res();
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('aborted'));
    });
  }

  function uuid() {
    if (self.crypto && crypto.randomUUID) return crypto.randomUUID();
    const b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const h = Array.from(b).map(x => x.toString(16).padStart(2, '0')).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  function deviceId() {
    let d = localStorage.getItem('fd_device_id');
    if (!d) { d = 'D-' + uuid().slice(0, 8); localStorage.setItem('fd_device_id', d); }
    return d;
  }

  // One append queue so the hash chain never forks.
  const tails = {}; // visit_id -> {seq, hash, ts}
  let queue = Promise.resolve();
  async function loadTail(visit_id) {
    if (tails[visit_id]) return tails[visit_id];
    const recs = await getAll('log', 'visit', visit_id);
    let t = { seq: 0, hash: 'GENESIS', ts: null };
    for (const r of recs) if (r.seq > t.seq) t = { seq: r.seq, hash: r.hash, ts: r.ts };
    tails[visit_id] = t;
    return t;
  }
  function append(visit_id, fields) {
    const job = queue.then(async () => {
      if (deletedVisits[visit_id]) throw new Error('visit deleted');
      const tail = await loadTail(visit_id);
      const now = new Date();
      const r = Object.assign({
        record_id: uuid(), seq: tail.seq + 1, visit_id, ts: C.isoLocal(now), device_id: deviceId(),
        app_version: C.APP_VERSION, calc_version: C.CALC_VERSION, schema_version: C.SCHEMA_VERSION,
      }, fields, { prev_hash: tail.hash });
      if (tail.ts && now.getTime() < new Date(tail.ts).getTime() - 5 * 60000) r.clock_flag = 'Phone clock is earlier than the previous record';
      r.hash = await C.hashRecord(r);
      await put('log', r);
      tails[visit_id] = { seq: r.seq, hash: r.hash, ts: r.ts };
      mirror(visit_id);
      return r;
    });
    queue = job.catch(() => {});
    return job;
  }

  // Second copy of the visit log in the origin private file system.
  const mirrorTimers = {};
  const deletedVisits = {};
  function mirror(visit_id) {
    if (deletedVisits[visit_id]) return;
    if (!navigator.storage || !navigator.storage.getDirectory) return;
    clearTimeout(mirrorTimers[visit_id]);
    mirrorTimers[visit_id] = setTimeout(async () => {
      if (deletedVisits[visit_id]) return;
      try {
        const recs = (await getAll('log', 'visit', visit_id)).sort((a, b) => a.seq - b.seq);
        if (deletedVisits[visit_id]) return;
        const root = await navigator.storage.getDirectory();
        const fh = await root.getFileHandle('visit_' + visit_id + '_log.jsonl', { create: true });
        const w = await fh.createWritable();
        await w.write(recs.map(r => JSON.stringify(r)).join('\n') + '\n');
        await w.close();
        if (deletedVisits[visit_id]) { await removeMirrorFile(visit_id); return; }
        await put('kv', { k: 'mirror_' + visit_id, v: { ts: C.isoLocal(), count: recs.length } });
        if (deletedVisits[visit_id]) { await del('kv', 'mirror_' + visit_id); await removeMirrorFile(visit_id); }
      } catch (e) { /* mirror is best effort; the IndexedDB copy is primary */ }
    }, 400);
  }
  async function removeMirrorFile(visit_id) {
    if (!navigator.storage || !navigator.storage.getDirectory) return;
    try {
      const root = await navigator.storage.getDirectory();
      await root.removeEntry('visit_' + visit_id + '_log.jsonl');
    } catch (e) { /* already gone or private FS unavailable */ }
  }
  async function deleteVisit(visit_id) {
    deletedVisits[visit_id] = true;
    clearTimeout(mirrorTimers[visit_id]);
    delete mirrorTimers[visit_id];
    await queue;
    await wipeVisitStores(visit_id);
    await queue;
    await wipeVisitStores(visit_id);
  }
  async function wipeVisitStores(visit_id) {
    await deleteByIndex('log', 'visit', visit_id);
    await deleteByIndex('photos', 'visit', visit_id);
    await del('visits', visit_id);
    await del('kv', 'mirror_' + visit_id);
    delete tails[visit_id];
    await removeMirrorFile(visit_id);
  }

  self.FDDB = { open, get, put, del, getAll, append, uuid, deviceId, deleteVisit,
    async visitRecords(id) { return (await getAll('log', 'visit', id)).sort((a, b) => a.seq - b.seq); },
    async listVisits() { return (await getAll('visits')).sort((a, b) => (b.created || '').localeCompare(a.created || '')); },
    putVisit(v) { return put('visits', v); },
    putPhoto(p) { return put('photos', p); },
    getPhoto(id) { return get('photos', id); },
    async visitPhotos(id) { return getAll('photos', 'visit', id); },
    async kvGet(k) { const r = await get('kv', k); return r ? r.v : undefined; },
    kvSet(k, v) { return put('kv', { k, v }); },
  };
})();
