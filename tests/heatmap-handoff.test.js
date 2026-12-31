/* Node tests for Pool Heat Map visit handoff. Run: node tests/heatmap-handoff.test.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../core.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok  ' + name); }
  catch (e) { console.error('FAIL  ' + name); console.error(e && e.stack || e); process.exitCode = 1; }
}

function exampleState() {
  const seed = C.exampleVisitSeed({ visitDate: '2026-12-22' });
  return C.buildState(seed.fields.map((f, i) => Object.assign({ kind: 'set', seq: i + 1, record_id: 'r' + i, ts: 't' }, f)));
}

function assertClean(obj, pathName) {
  if (obj === null || obj === undefined) return;
  if (typeof obj === 'number') {
    assert.ok(isFinite(obj), pathName + ' is not finite: ' + obj);
    return;
  }
  if (typeof obj !== 'object') {
    assert.notStrictEqual(String(obj), 'NaN', pathName);
    assert.notStrictEqual(String(obj), 'undefined', pathName);
    return;
  }
  for (const k of Object.keys(obj)) assertClean(obj[k], pathName + '.' + k);
}

function memoryStorage(seed) {
  const data = Object.assign({}, seed || {});
  return {
    getItem(k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem(k, v) { data[k] = String(v); },
    removeItem(k) { delete data[k]; },
    _data: data,
  };
}

test('app version is 0.1.7-draft and heatmap path is set', () => {
  assert.strictEqual(C.APP_VERSION, '0.1.11-draft');
  assert.strictEqual(C.HEATMAP_HTML, 'docs/pool-heatmap.html');
});

test('EXAMPLE-POOL-01 handoff maps modeled visit values with no NaN or undefined', () => {
  const hand = C.buildHeatmapHandoff(exampleState(), { visit_id: 'VEXAMPLE', example: true, label: 'EXAMPLE-POOL-01' });
  assert.strictEqual(hand.params.visit, 'EXAMPLE-POOL-01');
  assert.strictEqual(hand.params.example, '1');
  assert.strictEqual(hand.params.from, 'visit');
  assert.ok(Math.abs(Number(hand.params.nev) - 2.70) < 0.001);
  assert.strictEqual(hand.params.shell, 'P');
  assert.ok(Number(hand.params.soil_ohm_ft) > 1000);
  assert.ok(Number(hand.params.soil_ohm_m) > 300);
  assert.ok(['S1', 'S2', 'S3', 'S4'].indexOf(hand.params.soil_class) >= 0);
  assert.ok(hand.params.bonding);
  assert.ok(Math.abs(Number(hand.params.v_water_20k) - 2.70) < 0.001);
  assert.ok(Number(hand.params.v_water_300) > 0);
  assert.ok(Number(hand.params.sag_pct) > 40);
  assert.ok(Number(hand.params.v_touch_peak) >= 2.47);
  assert.match(String(hand.params.v_touch_peak_loc), /8 ft|centerline/i);
  assert.strictEqual(Number(hand.params.r1_v), 2.68);
  assert.strictEqual(Number(hand.params.r2_v), 2.65);
  assert.ok(Math.abs(Number(hand.params.r_diff_pct) - 1.12) < 0.02);
  assert.strictEqual(hand.params.r_tied, '1');
  assert.ok(Number(hand.params.clamp_min_ohm) > 0);
  assert.ok(Number(hand.params.clamp_max_ohm) >= Number(hand.params.clamp_min_ohm));
  assert.ok(Number(hand.params.cont_max_ohm) > 0);
  assertClean(hand.params, 'params');
  assertClean(hand.snapshot, 'snapshot');
  assert.match(hand.url, /^docs\/pool-heatmap\.html\?/);
  assert.ok(!/NaN|undefined/.test(hand.url));
  assert.ok(!/NaN|undefined/.test(JSON.stringify(hand.snapshot)));
});

test('blank or partial visit omits missing fields and never emits NaN or undefined', () => {
  const empty = C.buildState([]);
  const hand = C.buildHeatmapHandoff(empty, { visit_id: 'VBLANK', example: false });
  assert.strictEqual(hand.params.from, 'visit');
  assert.ok(!('nev' in hand.params));
  assert.ok(!('shell' in hand.params));
  assert.ok(!('soil_ohm_ft' in hand.params));
  assertClean(hand.params, 'params');
  assert.ok(!/NaN|undefined/.test(hand.url));
  const partial = C.buildState([
    { kind: 'set', field: 'site.site_id', value: 'SITE-02', seq: 1, record_id: 'a', ts: 't' },
    { kind: 'set', field: 'ref.v_r1_v', value: 1.10, unit: 'V', seq: 2, record_id: 'b', ts: 't' },
    { kind: 'set', field: 'ref.v_r2_v', value: 1.00, unit: 'V', seq: 3, record_id: 'c', ts: 't' },
  ]);
  const p = C.buildHeatmapHandoff(partial, { visit_id: 'VPART', example: false });
  assert.strictEqual(p.params.visit, 'SITE-02');
  assert.ok(Math.abs(Number(p.params.nev) - 1.05) < 0.001);
  assert.ok(!('v_water_20k' in p.params));
  assertClean(p.params, 'partial');
  assert.ok(!/NaN|undefined/.test(p.url));
});

test('handoff snapshot stores visitId and updatedAt for live heatmap sync', () => {
  const hand = C.buildHeatmapHandoff(exampleState(), { visit_id: 'VEXAMPLE', example: true, label: 'EXAMPLE-POOL-01' });
  assert.strictEqual(hand.snapshot.visitId, 'VEXAMPLE');
  assert.ok(hand.snapshot.updatedAt, 'updatedAt timestamp is required');
  assert.ok(!isNaN(Date.parse(hand.snapshot.updatedAt)), 'updatedAt must parse as a date');
  assert.strictEqual(hand.snapshot.params.visit, 'EXAMPLE-POOL-01');
});

test('saving a visit writes fieldDataApp.heatmapHandoff and editing updates the payload', () => {
  assert.strictEqual(typeof C.persistHeatmapHandoff, 'function');
  const store = memoryStorage();
  const first = C.persistHeatmapHandoff(store, exampleState(), { visit_id: 'VEXAMPLE', example: true, label: 'EXAMPLE-POOL-01' });
  const saved = JSON.parse(store.getItem('fieldDataApp.heatmapHandoff'));
  assert.strictEqual(saved.visitId, 'VEXAMPLE');
  assert.ok(saved.updatedAt);
  assert.ok(Math.abs(Number(saved.params.v_water_20k) - 2.70) < 0.001);
  const edited = C.buildState(C.exampleVisitSeed({ visitDate: '2026-12-22' }).fields.map((f, i) => Object.assign({ kind: 'set', seq: i + 1, record_id: 'r' + i, ts: 't' }, f)).concat([
    { kind: 'set', field: 'pt.L1.1.T20k.vsh_v', value: 3.15, unit: 'V', seq: 999, record_id: 'edit', ts: 't2' },
  ]));
  const second = C.persistHeatmapHandoff(store, edited, { visit_id: 'VEXAMPLE', example: true, label: 'EXAMPLE-POOL-01' });
  const next = JSON.parse(store.getItem('fieldDataApp.heatmapHandoff'));
  assert.ok(Date.parse(next.updatedAt) >= Date.parse(saved.updatedAt));
  assert.notStrictEqual(next.updatedAt, '');
  assert.ok(second.snapshot.updatedAt);
  assert.ok(first.snapshot.updatedAt);
});

test('deleting the handoff visit falls back to the latest remaining filled-in visit or clears storage', () => {
  assert.strictEqual(typeof C.nextHeatmapHandoff, 'function');
  const older = {
    meta: { visit_id: 'VOLD', example: false, label: 'SITE-OLD', created: '2026-12-20T10:00:00.000-05:00' },
    state: C.buildState([
      { kind: 'set', field: 'site.site_id', value: 'SITE-OLD', seq: 1, record_id: 'a', ts: '2026-12-20T10:00:00.000-05:00' },
      { kind: 'set', field: 'ref.v_r1_v', value: 1.10, unit: 'V', seq: 2, record_id: 'b', ts: '2026-12-20T10:05:00.000-05:00' },
    ]),
    updatedAt: '2026-12-20T10:05:00.000-05:00',
  };
  const newer = {
    meta: { visit_id: 'VNEW', example: true, label: 'EXAMPLE-POOL-01', created: '2026-12-22T10:00:00.000-05:00' },
    state: exampleState(),
    updatedAt: '2026-12-22T12:00:00.000-05:00',
  };
  const blank = {
    meta: { visit_id: 'VBLANK', example: false, label: '', created: '2026-12-23T10:00:00.000-05:00' },
    state: C.buildState([]),
    updatedAt: '2026-12-23T10:00:00.000-05:00',
  };
  const picked = C.nextHeatmapHandoff([older, newer, blank], 'VNEW');
  assert.ok(picked);
  assert.strictEqual(picked.visitId, 'VOLD');
  assert.strictEqual(picked.params.visit, 'SITE-OLD');
  const cleared = C.nextHeatmapHandoff([blank], 'VBLANK');
  assert.strictEqual(cleared, null);
  const store = memoryStorage({ 'fieldDataApp.heatmapHandoff': JSON.stringify({ visitId: 'VNEW', updatedAt: newer.updatedAt, params: { visit: 'EXAMPLE-POOL-01' } }) });
  C.persistHeatmapHandoff(store, null, null, [older, blank]);
  const after = JSON.parse(store.getItem('fieldDataApp.heatmapHandoff'));
  assert.strictEqual(after.visitId, 'VOLD');
  C.persistHeatmapHandoff(store, null, null, []);
  assert.strictEqual(store.getItem('fieldDataApp.heatmapHandoff'), null);
});

test('deep-link ?visit= and #visit= resolve to the matching site visit', () => {
  assert.strictEqual(typeof C.parseVisitDeepLink, 'function');
  assert.strictEqual(C.parseVisitDeepLink('?visit=EXAMPLE-POOL-01', ''), 'EXAMPLE-POOL-01');
  assert.strictEqual(C.parseVisitDeepLink('', '#visit=EXAMPLE-POOL-01'), 'EXAMPLE-POOL-01');
  assert.strictEqual(C.parseVisitDeepLink('?visit=' + encodeURIComponent('SITE 02'), ''), 'SITE 02');
  const visits = [
    { visit_id: 'VEXAMPLE', label: 'EXAMPLE-POOL-01' },
    { visit_id: 'VOTHER', label: 'SITE-02' },
  ];
  assert.strictEqual(C.resolveVisitDeepLink('EXAMPLE-POOL-01', visits).visit_id, 'VEXAMPLE');
  assert.strictEqual(C.resolveVisitDeepLink('VOTHER', visits).visit_id, 'VOTHER');
  assert.strictEqual(C.resolveVisitDeepLink('missing', visits), null);
});

test('heatmap back-link uses ../index.html?visit= from docs/pool-heatmap.html', () => {
  assert.strictEqual(typeof C.heatmapVisitBackHref, 'function');
  assert.strictEqual(C.heatmapVisitBackHref('EXAMPLE-POOL-01'), '../index.html?visit=EXAMPLE-POOL-01');
  assert.strictEqual(C.heatmapVisitBackHref('SITE 02'), '../index.html?visit=SITE%2002');
  assert.strictEqual(C.heatmapVisitBackHref(''), '../index.html');
  const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'pool-heatmap.html'), 'utf8');
  assert.match(html, /id="heatmapBackLink"/);
  assert.match(html, /\.\.\/index\.html/);
  assert.ok(!/href="\.\/index\.html/.test(html), 'docs/pool-heatmap.html must not link to ./index.html');
  assert.match(html, /Back to Site Visit/);
  assert.match(html, /Use Modeled Defaults/);
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.match(app, /persistHeatmapHandoff|fieldDataApp\.heatmapHandoff/);
  assert.match(app, /parseVisitDeepLink|visit=/);
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  assert.match(sw, /fd-shell-0\.1\.11-draft-b1/);
  assert.match(sw, /docs\/pool-heatmap\.html/);
  assert.match(sw, /docs\/Pool_Shock_Site_Field_Testing_Guide\.pdf/);
});

if (!process.exitCode) console.log('\n' + passed + ' tests passed');
