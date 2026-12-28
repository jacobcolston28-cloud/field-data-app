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
  for (const t of C.tapsFor({ fields: { 'equip.shunt_box.model': { value: 'rotary' } } })) {
    assert.ok(Number(m['tap.' + t.code + '.r_meas_ohm'].value) > 0, t.code);
  }
  assert.ok(m['pre.lead_zero_v'] && m['pre.noise_floor_v']);
  assert.strictEqual(m['pre.fuse_ok'].value, 'Y');
  assert.ok(Number(m['clamp.c1.r_ohm'].value) > 0);
  assert.match(String(m['clamp.notes'].value), /EXAMPLE/i);
});

test('practice visit walks every modeled location with complete shunt readings', () => {
  const s = seed();
  const records = s.fields.map((f, i) => Object.assign({ kind: 'set', seq: i + 1, record_id: 'r' + i, ts: '2026-12-22T12:00:00.000-05:00' }, f));
  const state = C.buildState(records);
  const locs = C.locations(state);
  assert.ok(locs.length >= 8, 'expected a full walkthrough set of locations');
  for (const L of locs) {
    assert.match(String(state.fields['loc.' + L + '.desc'].value), /EXAMPLE/i);
    const ds = C.pointsWithData(state, L);
    assert.ok(ds.length >= 1, L + ' has a point');
    for (const d of ds) {
      const c = C.pointCalcs(state, L, d);
      assert.ok(c.voc.ok, L + ' ' + d + ' Voc');
      assert.ok(c.k20.ok, L + ' ' + d + ' K20');
      for (const row of c.taps) {
        assert.ok(row.vsh.ok, L + ' ' + d + ' ' + row.tap.code + ' Vsh');
        assert.ok(row.ima.ok, L + ' ' + d + ' ' + row.tap.code + ' I');
        assert.ok(row.check_pct.ok && Math.abs(row.check_pct.v) <= 5, L + ' ' + d + ' I×R check');
      }
      assert.ok(C.input(state, 'pt.' + L + '.' + d + '.shunt300_vsh_v').ok, L + ' ' + d + ' 300 ohm');
    }
  }
});

test('practice visit uses the Georgia Piedmont modeled walkthrough values', () => {
  const m = fieldMap(seed());
  assert.match(String(m['notes.site'].value), /EXAMPLE \/ MODELED DATA/);
  assert.strictEqual(m['site.condition'].value, 'dry');
  assert.strictEqual(Number(m['site.air_temp_f'].value), 78);
  assert.strictEqual(m['site.weather_go'].value, 'Y');
  assert.strictEqual(Number(m['site.pool_length_ft'].value), 37);
  assert.strictEqual(Number(m['site.pool_width_ft'].value), 22);
  assert.strictEqual(m['site.pool_shell'].value, 'polymer_vinyl');
  assert.strictEqual(m['equip.shunt_box.model'].value, 'rotary');
  assert.strictEqual(Number(m['tap.T200.r_meas_ohm'].value), 200.4);
  assert.strictEqual(Number(m['tap.T500.r_meas_ohm'].value), 499.8);
  assert.strictEqual(Number(m['tap.T1k.r_meas_ohm'].value), 1001);
  assert.strictEqual(Number(m['tap.T2k.r_meas_ohm'].value), 2002);
  assert.strictEqual(Number(m['tap.T3k.r_meas_ohm'].value), 3004);
  assert.strictEqual(Number(m['tap.T10k.r_meas_ohm'].value), 9990);
  assert.strictEqual(Number(m['tap.T20k.r_meas_ohm'].value), 20010);
  assert.strictEqual(Number(m['tap.T300.r_meas_ohm'].value), 300.2);
  assert.strictEqual(Number(m['ref.r1_ft'].value), 100);
  assert.strictEqual(Number(m['ref.r2_ft'].value), 125);
  assert.strictEqual(Number(m['ref.v_r1_v'].value), 2.68);
  assert.strictEqual(Number(m['ref.v_r2_v'].value), 2.65);
  assert.strictEqual(m['ref.tied_together'].value, 'Y');
  const st = C.buildState(seed().fields.map((f, i) => Object.assign({ kind: 'set', seq: i + 1, record_id: 'r' + i, ts: 't' }, f)));
  const q = C.remoteRodCheck(st);
  assert.ok(q.qualified && q.tied);
  assert.ok(Math.abs(q.diff_pct.v - 1.12) < 0.02, 'diff ' + q.diff_pct.v);
  assert.strictEqual(Number(m['pt.L1.1.T20k.vsh_v'].value), 2.70);
  assert.strictEqual(Number(m['pt.L1.1.T20k.i_ma'].value), 0.135);
  assert.strictEqual(Number(m['pt.L2.1.T20k.vsh_v'].value), 0.58);
  assert.strictEqual(Number(m['pt.L3.3.T20k.vsh_v'].value), 1.97);
  assert.strictEqual(Number(m['pt.L3.3.shunt300_vsh_v'].value), 1.13);
  const sag = C.shuntSagPct(1.97, 1.13);
  assert.ok(Math.abs(sag.v + 42.6) < 0.15, 'sag ' + sag.v);
  assert.strictEqual(Number(m['pt.L4.5.T20k.vsh_v'].value), 2.28);
  assert.strictEqual(Number(m['pt.L5.8.T20k.vsh_v'].value), 2.47);
  assert.strictEqual(Number(m['pt.L6.5.5.T20k.vsh_v'].value), 2.15);
  assert.strictEqual(Number(m['pt.L7.1.T20k.vsh_v'].value), 2.35);
  assert.ok(Number(m['pt.L8.1.T20k.vsh_v'].value) < 0.05);
  assert.strictEqual(Number(m['gnd.wenner.A.2.r_ohm'].value), 470);
  assert.strictEqual(Number(m['gnd.wenner.A.5.r_ohm'].value), 178);
  assert.strictEqual(Number(m['gnd.wenner.A.10.r_ohm'].value), 76);
  assert.strictEqual(Number(m['gnd.wenner.A.20.r_ohm'].value), 42);
  assert.strictEqual(Number(m['gnd.wenner.A.40.r_ohm'].value), 36);
  assert.strictEqual(Number(m['gnd.wenner.B.2.r_ohm'].value), 455);
  assert.strictEqual(Number(m['gnd.wenner.B.40.r_ohm'].value), 38);
  const rhoA2 = C.wennerRho(2, 470);
  assert.ok(Math.abs(rhoA2.rho_ft - 5906) < 20, 'top clay rho ' + rhoA2.rho_ft);
  assert.strictEqual(Number(m['clamp.c1.r_ohm'].value), 14.2);
  assert.strictEqual(Number(m['clamp.c1.i_a'].value), 0.38);
  assert.strictEqual(Number(m['clamp.c2.r_ohm'].value), 0.62);
  assert.strictEqual(Number(m['clamp.c3.r_ohm'].value), 0.42);
  assert.strictEqual(Number(m['clamp.c4.r_ohm'].value), 1.15);
  assert.strictEqual(Number(m['clamp.c5.r_ohm'].value), 0.85);
  assert.strictEqual(Number(m['clamp.c5.i_a'].value), 0.14);
  assert.ok(m['iso.utility.status'] && m['iso.coax.status'] && m['iso.pipe.status']);
  const blob = JSON.stringify(seed());
  assert.ok(!/\d+\s+\w+\s+(st|street|rd|road|ave)/i.test(blob));
  assert.match(blob, /EXAMPLE/);
  const done = C.visitCompleteness(st);
  assert.strictEqual(done.ready, true, done.notes.join('; '));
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
