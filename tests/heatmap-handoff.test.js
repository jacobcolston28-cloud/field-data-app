/* Node tests for Pool Heat Map visit handoff. Run: node tests/heatmap-handoff.test.js */
'use strict';
const assert = require('assert');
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

function assertClean(obj, path) {
  if (obj === null || obj === undefined) return;
  if (typeof obj === 'number') {
    assert.ok(isFinite(obj), path + ' is not finite: ' + obj);
    return;
  }
  if (typeof obj !== 'object') {
    assert.notStrictEqual(String(obj), 'NaN', path);
    assert.notStrictEqual(String(obj), 'undefined', path);
    return;
  }
  for (const k of Object.keys(obj)) assertClean(obj[k], path + '.' + k);
}

test('app version is 0.1.5-draft and heatmap path is set', () => {
  assert.strictEqual(C.APP_VERSION, '0.1.5-draft');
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

if (!process.exitCode) console.log('\n' + passed + ' tests passed');
