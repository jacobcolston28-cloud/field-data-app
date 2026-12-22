/* Browser-free IndexedDB deleteVisit checks using fake-indexeddb if present,
   otherwise a tiny in-memory stand-in is not used: this file expects
   global indexedDB. Run after: npm install fake-indexeddb
   node tests/delete-visit.test.js */
'use strict';
const assert = require('assert');

async function main() {
  let fake;
  try { fake = require('fake-indexeddb'); }
  catch (e) {
    console.error('Install fake-indexeddb to run this test: npm install fake-indexeddb');
    process.exit(2);
  }
  const { indexedDB, IDBKeyRange } = fake;
  global.indexedDB = indexedDB;
  global.IDBKeyRange = IDBKeyRange;
  global.self = global;
  if (!global.localStorage) {
    global.localStorage = {
      _d: {},
      getItem(k) { return this._d[k] || null; },
      setItem(k, v) { this._d[k] = String(v); },
      removeItem(k) { delete this._d[k]; },
    };
  }
  global.FDCore = require('../core.js');
  require('../db.js');
  const D = global.FDDB;
  assert.strictEqual(typeof D.deleteVisit, 'function', 'db.js must export deleteVisit');

  const id = 'VTEST-DEL1';
  const other = 'VTEST-KEEP';
  await D.putVisit({ visit_id: id, created: '2026-12-22T12:00:00.000-05:00', label: 'EXAMPLE-POOL-01', example: true });
  await D.putVisit({ visit_id: other, created: '2026-12-22T12:01:00.000-05:00', label: 'REAL-01', example: false });
  await D.append(id, { kind: 'set', field: 'site.site_id', value: 'EXAMPLE-POOL-01', unit: '', screen: 'site' });
  await D.append(id, { kind: 'set', field: 'notes.site', value: 'EXAMPLE notes', unit: '', screen: 'site' });
  await D.append(other, { kind: 'set', field: 'site.site_id', value: 'REAL-01', unit: '', screen: 'site' });
  await D.putPhoto({ photo_id: 'P001-aaa', visit_id: id, original: new Blob(['x']), working: new Blob(['y']) });
  await D.putPhoto({ photo_id: 'P001-bbb', visit_id: other, original: new Blob(['z']), working: new Blob(['w']) });
  await D.kvSet('mirror_' + id, { ts: 'now', count: 2 });
  await D.kvSet('mirror_' + other, { ts: 'now', count: 1 });

  await D.deleteVisit(id);

  assert.strictEqual(await D.get('visits', id), undefined);
  assert.deepStrictEqual(await D.visitRecords(id), []);
  assert.deepStrictEqual(await D.visitPhotos(id), []);
  assert.strictEqual(await D.kvGet('mirror_' + id), undefined);
  assert.ok(await D.get('visits', other));
  assert.strictEqual((await D.visitRecords(other)).length, 1);
  assert.strictEqual((await D.visitPhotos(other)).length, 1);
  assert.ok(await D.kvGet('mirror_' + other));
  let rejected = false;
  try { await D.append(id, { kind: 'set', field: 'notes.site', value: 'should not return', unit: '', screen: 'site' }); }
  catch (e) { rejected = true; }
  assert.ok(rejected, 'append after delete must be rejected');
  assert.deepStrictEqual(await D.visitRecords(id), []);
  console.log('ok  deleteVisit removes one visit and leaves the other intact');
}

main().catch(e => { console.error(e && e.stack || e); process.exit(1); });
