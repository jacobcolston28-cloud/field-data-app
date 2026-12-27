/* Node tests for pool-shell, 300 ohm sag, remote-rod, and isolator checks.
   Run: node tests/pool-checks.test.js */
'use strict';
const assert = require('assert');
const C = require('../core.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok  ' + name); }
  catch (e) { console.error('FAIL  ' + name); console.error(e && e.stack || e); process.exitCode = 1; }
}

function stateFrom(pairs) {
  return C.buildState(pairs.map((p, i) => Object.assign({
    kind: 'set', seq: i + 1, record_id: 'r' + i, ts: '2026-12-22T12:00:00.000-05:00',
  }, p)));
}

test('app version is 0.1.2-draft', () => {
  assert.strictEqual(C.APP_VERSION, '0.1.2-draft');
});

test('pool shell catalog includes the four field wall types with modeled source ohms', () => {
  assert.ok(Array.isArray(C.POOL_SHELLS) && C.POOL_SHELLS.length === 4);
  const by = {};
  for (const s of C.POOL_SHELLS) by[s.code] = s;
  assert.strictEqual(by.gunite.label, 'Gunite / Shotcrete');
  assert.strictEqual(by.steel_vinyl.label, 'Steel-Wall Vinyl Liner');
  assert.strictEqual(by.polymer_vinyl.label, 'Polymer-Wall Vinyl Liner');
  assert.strictEqual(by.fiberglass.label, 'Fiberglass');
  assert.strictEqual(by.gunite.z_ohm, 39);
  assert.strictEqual(by.steel_vinyl.z_ohm, 44);
  assert.strictEqual(by.polymer_vinyl.z_ohm, 234);
  assert.strictEqual(by.fiberglass.z_ohm, 236);
  assert.strictEqual(C.isHighZShell('polymer_vinyl'), true);
  assert.strictEqual(C.isHighZShell('fiberglass'), true);
  assert.strictEqual(C.isHighZShell('steel_vinyl'), false);
  assert.strictEqual(C.isHighZShell('gunite'), false);
});

test('bonding, deck, and water catalogs use US units first', () => {
  const bond = C.POOL_BONDING.map(x => x.label).join(' | ');
  assert.match(bond, /#8 AWG Cu ring only/);
  assert.match(bond, /3 ft \(0\.91 m\) bonded Cu grid/);
  assert.deepStrictEqual(C.POOL_DECK.map(x => x.label), ['Concrete', 'Pavers']);
  assert.deepStrictEqual(C.POOL_WATER.map(x => x.label), ['Fresh', 'Salt']);
});

test('voltage sag from 20 kohm to 300 ohm is a signed percent', () => {
  const sag = C.shuntSagPct(1.200, 0.683);
  assert.ok(sag.ok);
  assert.ok(Math.abs(sag.v - (-43.083)) < 0.05, 'sag ' + sag.v);
  const miss = C.shuntSagPct(1.2, null);
  assert.strictEqual(miss.ok, false);
});

test('pool shell guidance flags 20 kohm above 0.5 V and 1.0 V and warns on high-Z 300 ohm sag', () => {
  const st = stateFrom([
    { field: 'site.pool_shell', value: 'polymer_vinyl' },
    { field: 'pt.L1.1.T20k.vsh_v', value: 1.200, unit: 'V' },
    { field: 'pt.L1.1.shunt300_vsh_v', value: 0.683, unit: 'V' },
  ]);
  const g = C.poolShellGuidance(st, 'L1', '1');
  assert.ok(g.high_z);
  assert.ok(g.sag.ok);
  assert.ok(g.sag.v < -40 && g.sag.v > -45);
  assert.match(g.note, /40.?45%/);
  assert.match(g.note, /234/);
  assert.match(g.note, /236/);
  assert.match(g.note, /steel-wall vinyl/i);
  assert.match(g.note, /gunite/i);
  assert.ok(g.flags.some(f => /0\.5 V/.test(f)));
  assert.ok(g.flags.some(f => /1\.0 V|1 V/.test(f)));
});

test('high-Z shell shows the 300 ohm guidance even before a 300 ohm reading is entered', () => {
  const st = stateFrom([{ field: 'site.pool_shell', value: 'fiberglass' }]);
  const g = C.poolShellGuidance(st);
  assert.ok(g.high_z);
  assert.match(g.note, /300/);
  assert.match(g.note, /fiberglass/i);
});

test('steel-wall vinyl is treated like gunite, not as a high-Z sag shell', () => {
  const st = stateFrom([
    { field: 'site.pool_shell', value: 'steel_vinyl' },
    { field: 'pt.L1.1.T20k.vsh_v', value: 0.40, unit: 'V' },
    { field: 'pt.L1.1.shunt300_vsh_v', value: 0.38, unit: 'V' },
  ]);
  const g = C.poolShellGuidance(st, 'L1', '1');
  assert.strictEqual(g.high_z, false);
  assert.ok(g.sag.ok);
  assert.ok(!g.flags.some(f => /0\.5 V/.test(f)));
});

test('20 kohm at 0.62 V flags the 0.5 V pool target without the 1.0 V homeowner flag', () => {
  const st = stateFrom([{ field: 'pt.L2.3.T20k.vsh_v', value: 0.62, unit: 'V' }]);
  const g = C.poolShellGuidance(st, 'L2', '3');
  assert.ok(g.flags.some(f => /0\.5 V/.test(f)));
  assert.ok(!g.flags.some(f => /1\.0 V|above 1 V/i.test(f)));
});

test('unqualified 95-100 ft remote rod is a lower bound in a suburban neighborhood', () => {
  const st = stateFrom([
    { field: 'ref.gec_to_remote_ft', value: 98, unit: 'ft' },
    { field: 'ref.nearby_neighbor_rods', value: 'Y' },
    { field: 'ref.neighbor_spacing_ft', value: 25, unit: 'ft' },
  ]);
  const q = C.remoteRodCheck(st);
  assert.strictEqual(q.qualified, false);
  assert.strictEqual(q.lower_bound, true);
  assert.match(q.warning, /lower bound/i);
  assert.match(q.warning, /13.?34%/);
  assert.match(q.warning, /5/);
  assert.match(q.warning, /90.?100 ft \(27.?30 m\)|95.?100 ft/);
  assert.match(q.warning, /20.?30 ft/);
});

test('a second remote-rod distance qualifies the 2-point check', () => {
  const st = stateFrom([
    { field: 'ref.gec_to_remote_ft', value: 98, unit: 'ft' },
    { field: 'ref.second_distance_ft', value: 140, unit: 'ft' },
    { field: 'ref.nearby_neighbor_rods', value: 'Y' },
  ]);
  const q = C.remoteRodCheck(st);
  assert.strictEqual(q.qualified, true);
  assert.strictEqual(q.lower_bound, false);
  assert.ok(!q.warning || !/lower bound/i.test(q.warning));
});

test('isolator catalog and bypass note cover earth-dome coupling and coax leak', () => {
  assert.ok(Array.isArray(C.ISOLATOR_CHECKS) && C.ISOLATOR_CHECKS.length >= 3);
  const ids = C.ISOLATOR_CHECKS.map(x => x.id);
  assert.ok(ids.indexOf('utility') >= 0);
  assert.ok(ids.indexOf('coax') >= 0);
  assert.ok(ids.indexOf('pipe') >= 0);
  assert.match(C.ISOLATOR_NOTE, /0\.25 V/);
  assert.match(C.ISOLATOR_NOTE, /98 ft/);
  assert.match(C.ISOLATOR_NOTE, /0\.8/);
  assert.match(C.ISOLATOR_NOTE, /81%/);
  assert.match(C.ISOLATOR_NOTE, /CATV|coax/i);
});

test('isolator check reports fail/pass/skipped with optional readings', () => {
  const st = stateFrom([
    { field: 'iso.utility.status', value: 'pass' },
    { field: 'iso.coax.status', value: 'fail' },
    { field: 'iso.coax.r_ohm', value: 0.8, unit: 'ohm' },
    { field: 'iso.coax.v', value: 0.81, unit: 'V' },
    { field: 'iso.pipe.status', value: 'skipped' },
    { field: 'iso.pipe.reason', value: 'No access to the water bond' },
  ]);
  const rows = C.isolatorResults(st);
  const util = rows.find(r => r.id === 'utility');
  const coax = rows.find(r => r.id === 'coax');
  const pipe = rows.find(r => r.id === 'pipe');
  assert.strictEqual(util.status, 'pass');
  assert.strictEqual(coax.status, 'fail');
  assert.strictEqual(coax.r_ohm, 0.8);
  assert.strictEqual(pipe.status, 'skipped');
  assert.match(pipe.reason, /No access/);
});

test('practice visit seeds anonymized pool-shell, sag, remote-rod, and isolator examples', () => {
  const s = C.exampleVisitSeed({ visitDate: '2026-12-22' });
  const m = {};
  for (const f of s.fields) m[f.field] = f;
  assert.ok(m['site.pool_shell'] && m['site.pool_shell'].value);
  assert.ok(C.POOL_SHELLS.some(x => x.code === m['site.pool_shell'].value));
  assert.ok(m['site.pool_bonding'] && m['site.pool_bonding'].value);
  assert.ok(m['site.deck_type'] && m['site.deck_type'].value);
  assert.ok(m['site.water_type'] && m['site.water_type'].value);
  assert.ok(Number(m['pt.L1.1.shunt300_vsh_v'].value) > 0);
  assert.ok(Number(m['pt.L1.1.T20k.vsh_v'].value) > 0.5);
  assert.ok(m['ref.nearby_neighbor_rods']);
  assert.ok(Number(m['ref.neighbor_spacing_ft'].value) >= 20);
  assert.ok(m['iso.utility.status'] && m['iso.coax.status']);
  const blob = JSON.stringify(s);
  assert.ok(!/\d+\s+\w+\s+(st|street|rd|road|ave)/i.test(blob));
  assert.ok(!/subdivision|homeowner name|customer name/i.test(blob));
  assert.match(String(m['notes.site'].value), /EXAMPLE/i);
});

test('expected export keys include the new pool, reference, and isolator fields', () => {
  const st = C.buildState(C.exampleVisitSeed({ visitDate: '2026-12-22' }).fields.map((f, i) =>
    Object.assign({ kind: 'set', seq: i + 1, record_id: 'r' + i, ts: 't' }, f)));
  const keys = C.expectedKeys(st);
  for (const k of ['site.pool_shell', 'site.pool_bonding', 'site.deck_type', 'site.water_type',
    'ref.second_distance_ft', 'ref.neighbor_spacing_ft', 'ref.nearby_neighbor_rods',
    'iso.utility.status', 'iso.coax.status', 'iso.pipe.status']) {
    assert.ok(keys.indexOf(k) >= 0, 'missing ' + k);
  }
});

if (!process.exitCode) console.log('\n' + passed + ' tests passed');
