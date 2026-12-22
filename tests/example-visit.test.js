/* Node tests for practice-visit seed data. Run: node tests/example-visit.test.js */
'use strict';
const assert = require('assert');
const C = require('../core.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok  ' + name); }
  catch (e) { console.error('FAIL  ' + name); console.error(e && e.stack || e); process.exitCode = 1; }
}

function seed() {
  assert.strictEqual(typeof C.exampleVisitSeed, 'function', 'core.js must export exampleVisitSeed');
  return C.exampleVisitSeed({ visitDate: '2026-12-22' });
}

function fieldMap(s) {
  const m = {};
  for (const f of s.fields) m[f.field] = f;
  return m;
}

test('exampleVisitSeed returns fields and skips', () => {
  const s = seed();
  assert.ok(Array.isArray(s.fields) && s.fields.length > 20);
  assert.ok(Array.isArray(s.skips));
});

test('practice site code and labels are clearly EXAMPLE', () => {
  const m = fieldMap(seed());
  assert.strictEqual(m['site.site_id'].value, 'EXAMPLE-POOL-01');
  assert.match(String(m['site.job_no'].value), /EXAMPLE/i);
  assert.match(String(m['site.engineer'].value), /EXAMPLE/i);
  assert.match(String(m['notes.site'].value), /EXAMPLE/i);
  assert.match(String(m['notes.site'].value), /practice|not a real/i);
  assert.ok(!/\d+\s+\w+\s+(st|street|rd|road|ave)/i.test(String(m['site.site_id'].value)));
});

test('site chips and visit metadata are filled', () => {
  const m = fieldMap(seed());
  assert.strictEqual(m['site.visit_date'].value, '2026-12-22');
  assert.strictEqual(Number(m['site.visit_no'].value), 1);
  assert.ok(m['site.pool_type'].value);
  assert.ok(m['site.construction_status'].value);
  assert.ok(m['site.condition'].value);
  assert.match(String(m['site.code_edition'].value), /NEC/);
});

test('typical field instruments are marked on hand with EXAMPLE serials', () => {
  const m = fieldMap(seed());
  for (const id of ['fluke87v', 'bm869s_1', 'bm869s_2', 'shunt_box', 'aemc6417']) {
    assert.strictEqual(m['equip.' + id + '.on_hand'].value, 'Y', id + ' on hand');
    assert.match(String(m['equip.' + id + '.serial'].value), /EXAMPLE/i, id + ' serial');
  }
  assert.match(String(m['equip.shunt_box.serial'].value), /NEV-?50/i);
  assert.strictEqual(m['equip.ref_rod.on_hand'].value, 'Y');
  assert.strictEqual(m['equip.tape.on_hand'].value, 'Y');
});

test('reference, taps, pre-checks, and 6417 clamp readings are present', () => {
  const m = fieldMap(seed());
  assert.ok(Number(m['ref.gec_to_remote_ft'].value) > 20);
  assert.strictEqual(m['ref.gec_to_remote_ft'].unit, 'ft');
  assert.ok(Number(m['ref.ref_from_wall_ft'].value) > 0);
  assert.ok(Number(m['ref.rod_depth_in'].value) > 0);
  assert.strictEqual(m['ref.rod_depth_in'].unit, 'in');
  for (const t of C.TAPS) assert.ok(Number(m['tap.' + t.code + '.r_meas_ohm'].value) > 0, t.code);
  assert.ok(m['pre.lead_zero_v'] && m['pre.noise_floor_v']);
  assert.strictEqual(m['pre.fuse_ok'].value, 'Y');
  assert.ok(Number(m['clamp.loop_r_ohm'].value) > 0);
  assert.match(String(m['clamp.notes'].value), /EXAMPLE/i);
});

test('three locations each have a 1-5 ft deck grid of shunt readings', () => {
  const s = seed();
  const records = s.fields.map((f, i) => Object.assign({ kind: 'set', seq: i + 1, record_id: 'r' + i, ts: '2026-12-22T12:00:00.000-05:00' }, f));
  const state = C.buildState(records);
  const locs = C.locations(state);
  assert.deepStrictEqual(locs, ['L1', 'L2', 'L3']);
  for (const L of locs) {
    assert.match(String(state.fields['loc.' + L + '.desc'].value), /EXAMPLE/i);
    assert.ok(C.input(state, 'loc.' + L + '.station_ft').ok);
    assert.ok(C.input(state, 'loc.' + L + '.gec_dist_ft').ok);
    assert.deepStrictEqual(C.pointsWithData(state, L), ['1', '2', '3', '4', '5']);
    for (const d of ['1', '2', '3', '4', '5']) {
      const c = C.pointCalcs(state, L, d);
      assert.ok(c.voc.ok, L + ' ' + d + ' Voc');
      assert.ok(c.k20.ok, L + ' ' + d + ' K20');
      assert.ok(c.k20.v >= 0.90 && c.k20.v <= 1.02, L + ' ' + d + ' K20 in range: ' + c.k20.v);
      for (const row of c.taps) {
        assert.ok(row.vsh.ok, L + ' ' + d + ' ' + row.tap.code + ' Vsh');
        assert.ok(row.ima.ok, L + ' ' + d + ' ' + row.tap.code + ' I');
        assert.ok(row.check_pct.ok && Math.abs(row.check_pct.v) <= 5, L + ' ' + d + ' I×R check');
        assert.strictEqual(row.checks.length, 0, L + ' ' + d + ' ' + row.tap.code + ' checks: ' + row.checks.join('; '));
      }
    }
  }
});

test('needsExampleFill is true only for empty practice visits', () => {
  assert.strictEqual(typeof C.needsExampleFill, 'function');
  const empty = C.buildState([
    { kind: 'set', field: 'site.visit_date', value: '2026-12-08', seq: 1, record_id: 'a', ts: 't' },
    { kind: 'set', field: 'site.visit_no', value: 1, seq: 2, record_id: 'b', ts: 't' },
  ]);
  assert.strictEqual(C.needsExampleFill({ example: true }, empty), true);
  assert.strictEqual(C.needsExampleFill({ example: false }, empty), false);
  const filled = C.buildState(seed().fields.map((f, i) => Object.assign({ kind: 'set', seq: i + 1, record_id: 'r' + i, ts: 't' }, f)));
  assert.strictEqual(C.needsExampleFill({ example: true }, filled), false);
  const partial = C.buildState([
    { kind: 'set', field: 'site.visit_date', value: '2026-12-08', seq: 1, record_id: 'a', ts: 't' },
    { kind: 'set', field: 'site.visit_no', value: 1, seq: 2, record_id: 'b', ts: 't' },
    { kind: 'set', field: 'notes.site', value: 'started typing', seq: 3, record_id: 'c', ts: 't' },
  ]);
  assert.strictEqual(C.needsExampleFill({ example: true }, partial), false);
  const tapped = C.buildState([
    { kind: 'set', field: 'site.visit_date', value: '2026-12-08', seq: 1, record_id: 'a', ts: 't' },
    { kind: 'set', field: 'tap.T20k.r_meas_ohm', value: 19980, seq: 2, record_id: 'b', ts: 't' },
  ]);
  assert.strictEqual(C.needsExampleFill({ example: true }, tapped), false);
});

if (!process.exitCode) console.log('\n' + passed + ' tests passed');
