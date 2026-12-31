/* DRAFT harmony checks for the field procedure and Model vs Field zero case.
   Run: node tests/harmony-001.test.js */
'use strict';
const assert = require('assert');
const C = require('../core.js');
const Compare = require('../compare-model.js');

let passed = 0;
function ok(name) { passed++; console.log('ok  ' + name); }

const makeSafe = C.makeSafeFlag(20.1);
assert.ok(makeSafe);
assert.match(makeSafe, /STOP – make safe \(above 20 V\): do not connect the shunt box/);
assert.strictEqual(C.makeSafeFlag(20), '');
assert.strictEqual(C.makeSafeFlag(-20.01), makeSafe);
ok('20 V make-safe flag uses the shared stop text');

const diff = C.probeDiffPct(2.00, 1.97);
assert.ok(diff.ok);
assert.ok(Math.abs(diff.v - (Math.abs(2.00 - 1.97) / Math.max(Math.abs(2.00), Math.abs(1.97)) * 100)) < 1e-9);
assert.ok(diff.v <= 2);
const over = C.probeDiffPct(2.00, 1.90);
assert.ok(over.v > 2);
ok('dual-probe difference is |V1 - V2| / max(|V1|, |V2|) x 100');

const fop = C.fopDeviation(10.2, 10.0, 10.4);
assert.ok(fop.ok);
assert.ok(Math.abs(fop.largest_pct - 4) < 1e-9);
assert.strictEqual(fop.within_3pct, false);
const fopOk = C.fopDeviation(10.2, 10.0, 9.8);
assert.ok(Math.abs(fopOk.largest_pct - 2) < 1e-9);
assert.strictEqual(fopOk.within_3pct, true);
ok('fall-of-potential 52/62/72 percent deviation uses the 62 percent reading');

const wenner = C.wennerLineDiff(1000, 1400);
assert.ok(wenner.ok);
assert.ok(Math.abs(wenner.pct - (400 / 1400 * 100)) < 1e-9);
assert.strictEqual(wenner.flag, true);
assert.strictEqual(C.wennerLineDiff(1000, 1200).flag, false);
ok('Wenner Line A vs Line B flags a difference above 25 percent');

const cal = C.clampFlags({ cal_ohm: 4.7, z_ohm: 1.2, i_a: 0.2 });
assert.ok(cal.some(f => /4\.8/.test(f) && /5\.2/.test(f) && /VERIFY/.test(f)));
const noise = C.clampFlags({ cal_ohm: 5.0, z_ohm: 2, i_a: 5.1 });
assert.ok(noise.some(f => /Z not valid/.test(f) && /noise/.test(f)));
const hazard = C.clampFlags({ cal_ohm: 5.0, z_ohm: 12, i_a: 5 });
assert.ok(hazard.some(f => /STOP – hazard/.test(f)));
assert.ok(!C.clampFlags({ cal_ohm: 5.0, z_ohm: 1, i_a: 0.2 }).length);
ok('clamp calibration, noise, and Z times I flags');

assert.strictEqual(Compare.flagFor(0, 0), 'n/a');
assert.strictEqual(Compare.pctDiff(0, 0), null);
assert.notStrictEqual(Compare.flagFor(0, 0), 'green');
assert.strictEqual(Compare.flagFor(0, 0.2), 'red');
ok('zero predicted and zero measured is n/a, not a green 0 percent flag');

assert.strictEqual(C.CLAMP_CHECKS.find(c => c.id === 't1').pass_below, 1.0);
assert.ok(!/2 V complaint|10 V/.test(C.MAKE_SAFE_TEXT + C.TARGET_NOTE));
ok('bond continuity limit stays 1.0 ohm and no 10 V or 2 V limit was added');

console.log('\n' + passed + ' tests passed');
