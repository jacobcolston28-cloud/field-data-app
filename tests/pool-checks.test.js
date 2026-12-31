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

test('app version is 0.1.7-draft', () => {
  assert.strictEqual(C.APP_VERSION, '0.1.10-draft');
});
test('field guide PDF path is the offline docs hook', () => {
  assert.strictEqual(C.FIELD_GUIDE_PDF, 'docs/Pool_Shock_Site_Field_Testing_Guide.pdf');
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
  assert.match(q.warning, /98\.0 ft \(29\.87 m\)|90.?100 ft \(27.?30 m\)|95.?100 ft/);
  assert.match(q.warning, /20.?30 ft/);
  assert.match(q.warning, /25 ft \(7\.6/);
});

test('dual remote probes within 2 percent qualify and enable the tied-together record', () => {
  const st = stateFrom([
    { field: 'ref.gec_to_remote_ft', value: 98, unit: 'ft' },
    { field: 'ref.r1_r2_spacing_ft', value: 25, unit: 'ft' },
    { field: 'ref.v_r1_v', value: 1.200, unit: 'V' },
    { field: 'ref.v_r2_v', value: 1.188, unit: 'V' },
    { field: 'ref.tied_together', value: 'Y' },
  ]);
  const q = C.remoteRodCheck(st);
  assert.ok(q.diff_pct.ok);
  assert.ok(q.diff_pct.v <= 2.0, 'diff ' + q.diff_pct.v);
  assert.strictEqual(q.qualified, true);
  assert.strictEqual(q.tie_enabled, true);
  assert.strictEqual(q.tied, true);
  assert.strictEqual(q.lower_bound, false);
  assert.match(C.fmtFt(25), /25\.0 ft \(7\.62 m\)/);
});

test('dual remote probes over 2 percent stay unqualified and warn to relocate', () => {
  const st = stateFrom([
    { field: 'ref.gec_to_remote_ft', value: 98, unit: 'ft' },
    { field: 'ref.r1_r2_spacing_ft', value: 25, unit: 'ft' },
    { field: 'ref.v_r1_v', value: 1.200, unit: 'V' },
    { field: 'ref.v_r2_v', value: 1.100, unit: 'V' },
    { field: 'ref.nearby_neighbor_rods', value: 'Y' },
  ]);
  const q = C.remoteRodCheck(st);
  assert.ok(q.diff_pct.ok);
  assert.ok(q.diff_pct.v > 2.0);
  assert.strictEqual(q.qualified, false);
  assert.strictEqual(q.tie_enabled, false);
  assert.strictEqual(q.lower_bound, true);
  assert.match(q.warning, /relocate|further out/i);
  assert.match(q.warning, /13.?34%/);
  assert.match(q.warning, /25 ft \(7\.6/);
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
    'ref.r1_r2_spacing_ft', 'ref.v_r1_v', 'ref.v_r2_v', 'ref.tied_together',
    'ref.neighbor_spacing_ft', 'ref.nearby_neighbor_rods',
    'iso.utility.status', 'iso.coax.status', 'iso.pipe.status',
    'equip.shunt_box.model', 'tap.T2k.r_meas_ohm']) {
    assert.ok(keys.indexOf(k) >= 0, 'missing ' + k);
  }
});

test('rotary shunt catalog maps the 0-9 cam switch and defaults to rotary', () => {
  assert.strictEqual(C.DEFAULT_SHUNT_MODEL, 'rotary');
  assert.ok(C.SHUNT_MODELS.some(m => m.code === 'rotary' && /Rotary Switch/.test(m.label)));
  assert.ok(C.SHUNT_MODELS.some(m => m.code === 'banana' && /Banana-Plug LV1/.test(m.label)));
  const pos = {};
  for (const p of C.ROTARY_POSITIONS) pos[p.pos] = p;
  assert.match(pos[0].label, /OPEN.*Voc|Voc.*OPEN/i);
  assert.strictEqual(pos[1].nominal, 200);
  assert.strictEqual(pos[2].nominal, 500);
  assert.strictEqual(pos[3].nominal, 1000);
  assert.strictEqual(pos[4].nominal, 2000);
  assert.strictEqual(pos[5].nominal, 3000);
  assert.strictEqual(pos[6].nominal, 10000);
  assert.strictEqual(pos[7].nominal, 20000);
  assert.ok(pos[7].pool_target);
  assert.match(pos[8].label, /EXT R|J14/);
  assert.match(pos[9].label, /OPEN.*spare|spare/i);
  assert.match(C.ROTARY_HOOKUP_NOTE, /J1 IN/);
  assert.match(C.ROTARY_HOOKUP_NOTE, /J2 SOURCE COM/);
  assert.match(C.ROTARY_HOOKUP_NOTE, /J4 FUSED OUT/);
  assert.match(C.ROTARY_HOOKUP_NOTE, /J6 SHUNT IN/);
  assert.match(C.ROTARY_HOOKUP_NOTE, /J5 COM/);
  assert.match(C.ROTARY_HOOKUP_NOTE, /J14\/J15 EXT R/);
});

test('rotary model includes the 2 kohm tap in point calcs; banana model does not', () => {
  const rotary = stateFrom([{ field: 'equip.shunt_box.model', value: 'rotary' }]);
  const banana = stateFrom([{ field: 'equip.shunt_box.model', value: 'banana' }]);
  assert.ok(C.tapsFor(rotary).some(t => t.code === 'T2k' && t.nominal === 2000));
  assert.ok(!C.tapsFor(banana).some(t => t.code === 'T2k'));
  assert.ok(C.pointKeys('L1', '1', rotary).some(k => k.tap === 'T2k'));
  assert.ok(!C.pointKeys('L1', '1', banana).some(k => k.tap === 'T2k'));
});

test('Wenner helper uses rho = 2 pi a R in ohm-ft with ohm-m in parentheses', () => {
  assert.deepStrictEqual(C.WENNER_SPACINGS_FT, [2, 5, 10, 20, 40]);
  const rho = C.wennerRho(10, 20);
  assert.ok(rho.ok);
  const expectFt = 2 * Math.PI * 10 * 20;
  assert.ok(Math.abs(rho.rho_ft - expectFt) < 1e-9);
  assert.ok(Math.abs(rho.rho_m - expectFt * 0.3048) < 1e-9);
  assert.match(C.fmtRho(rho.rho_ft), /Ω·ft|ohm-ft|\u03a9\u00b7ft/);
  assert.match(C.fmtRho(rho.rho_ft), /\(.*\u03a9\u00b7m\)|\(.*ohm-m\)/);
  assert.ok(C.wennerStakeMaxIn(10) <= 10 / 20 * 12 + 1e-9);
  assert.match(C.WENNER_STAKE_NOTE, /b\s*<=\s*a\/20|b ≤ a\/20/);
});

test('location presets include centerline stations and mid-span deck touch points', () => {
  assert.deepStrictEqual(C.CENTERLINE_STATIONS_FT, [1, 2, 3, 5, 8]);
  assert.match(C.MIDSPAN_NOTE, /mid-span/i);
  assert.match(C.MIDSPAN_NOTE, /bonding ties|corners/i);
});

test('practice visit seeds dual-probe, rotary shunt, Wenner, and mid-span examples', () => {
  const s = C.exampleVisitSeed({ visitDate: '2026-12-22' });
  const m = {};
  for (const f of s.fields) m[f.field] = f;
  assert.strictEqual(m['equip.shunt_box.model'].value, 'rotary');
  assert.ok(Number(m['tap.T2k.r_meas_ohm'].value) > 0);
  assert.ok(Number(m['pt.L1.1.T2k.vsh_v'].value) > 0);
  assert.strictEqual(Number(m['ref.r1_r2_spacing_ft'].value), 25);
  assert.ok(Number(m['ref.v_r1_v'].value) > 0);
  assert.ok(Number(m['ref.v_r2_v'].value) > 0);
  assert.strictEqual(m['ref.tied_together'].value, 'Y');
  const st = C.buildState(s.fields.map((f, i) => Object.assign({ kind: 'set', seq: i + 1, record_id: 'r' + i, ts: 't' }, f)));
  const q = C.remoteRodCheck(st);
  assert.strictEqual(q.qualified, true);
  assert.strictEqual(q.tied, true);
  assert.strictEqual(m['gnd.method'].value, 'Wenner');
  for (const line of ['A', 'B']) {
    for (const a of [2, 5, 10, 20, 40]) {
      assert.ok(Number(m['gnd.wenner.' + line + '.' + a + '.r_ohm'].value) > 0, line + ' ' + a);
    }
  }
  assert.ok(m['loc.L1.kind'] && m['loc.L1.kind'].value);
  assert.ok(s.fields.some(f => f.field.indexOf('loc.') === 0 && f.field.endsWith('.kind') && f.value === 'midspan'));
  assert.strictEqual(m['equip.aemc4620.on_hand'].value, 'Y');
});

test('export JSON and CSV keep US customary units first with metric in parentheses', () => {
  const st = C.buildState(C.exampleVisitSeed({ visitDate: '2026-12-22' }).fields.map((f, i) =>
    Object.assign({ kind: 'set', seq: i + 1, record_id: 'r' + i, ts: 't' }, f)));
  const tables = C.exportTables(st, { visit_id: 'VTEST', example: true });
  const spacing = tables.long.find(r => r.field_key === 'ref.r1_r2_spacing_ft');
  assert.ok(spacing);
  assert.match(String(spacing.display || spacing.value), /25(\.0)? ft \(7\.62 m\)/);
  const rhoRow = tables.long.find(r => r.field_key === 'gnd.wenner.A.10.rho');
  assert.ok(rhoRow, 'Wenner apparent resistivity should export');
  assert.match(String(rhoRow.display || rhoRow.value), /\u03a9\u00b7ft|\u03a9.ft/);
  assert.match(String(rhoRow.display || rhoRow.value), /\(.*\u03a9\u00b7m\)|\(.*\u03a9.m\)/);
  const pack = C.exportDisplayMap(st);
  assert.match(pack['ref.r1_r2_spacing_ft'], /ft \(.* m\)/);
});

if (!process.exitCode) console.log('\n' + passed + ' tests passed');
