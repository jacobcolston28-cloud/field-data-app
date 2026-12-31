/* Node tests for DRAFT ring-placement readout values. Run: node tests/ring-placement.test.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../core.js');
const R = require('../ring-placement.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok  ' + name); }
  catch (e) { console.error('FAIL  ' + name); console.error(e && e.stack || e); process.exitCode = 1; }
}

function row(caseId, placement, point, pathName) {
  return R.touch_points.find(t => t.case === caseId && t.placement === placement && t.point === point && t.path === pathName);
}

test('app version is 0.1.8-draft', () => {
  assert.strictEqual(C.APP_VERSION, '0.1.8-draft');
});

test('ring placement library is DRAFT and keeps exact JSON touch-point values', () => {
  assert.strictEqual(R.status, 'DRAFT');
  const a = row('C01', 'as-modeled', 'v5_point', 'water_to_deck');
  assert.strictEqual(a.meter_V_20k, 0.44023);
  assert.strictEqual(a.Voc, 0.44172);
  assert.strictEqual(a.Rbody_5, 1051.56);
  assert.strictEqual(a.mA_5, 0.4179);
  assert.strictEqual(a.mA_50, 0.2749);
  const b = row('C01', 'b_soil', 'shell_3ft', 'wet_foot_on_deck');
  assert.strictEqual(b.meter_V_20k, 0.67462);
  assert.strictEqual(b.Voc, 0.67702);
  assert.strictEqual(b.mA_5, 0.6511);
  const c = row('C03', 'as-modeled', 'v5_point', 'water_to_deck');
  assert.strictEqual(c.meter_V_20k, 0.9447);
  assert.strictEqual(c.Voc, 0.96063);
  assert.strictEqual(c.mA_5, 0.422);
  const d = row('C03', 'b_soil', 'shell_3ft', 'water_to_deck');
  assert.strictEqual(d.meter_V_20k, 1.32544);
  assert.strictEqual(d.mA_5, 0.5896);
  const rail = row('C09', 'as-modeled', 'floating_handrail', 'in_water_hand_to_rail');
  assert.strictEqual(rail.meter_V_20k, 0.55601);
  assert.strictEqual(rail.mA_5, 1.1371);
  assert.match(rail.basis, /scaled estimate/);
});

test('heat map exposes ring placement pull-down and readout, cache bumped', () => {
  const heat = fs.readFileSync(path.join(__dirname, '..', 'docs', 'pool-heatmap.html'), 'utf8');
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  assert.match(heat, /id="ringPlacement"/);
  assert.match(heat, /id="touchPoint"/);
  assert.match(heat, /id="touchReadout"/);
  assert.match(heat, /ring-placement\.js/);
  assert.match(heat, /Cast in deck/);
  assert.match(heat, /Below grade in soil/);
  assert.match(heat, /Both rings tied/);
  assert.match(heat, /in-water hand-to-rail|In-water hand-to-rail/);
  assert.ok(!/ring_placement_summary\.md/.test(heat));
  assert.match(sw, /fd-shell-0\.1\.8-draft-b1/);
  assert.match(sw, /ring-placement\.js/);
});

if (!process.exitCode) console.log('\n' + passed + ' tests passed');
