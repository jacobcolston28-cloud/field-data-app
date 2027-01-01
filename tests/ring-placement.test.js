/* Node tests for the DRAFT lookup readout. Run: node tests/ring-placement.test.js */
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

function base(extra) {
  return Object.assign({
    pool: 'G', bond: 'ring', deck: 'concrete', water: 'fresh', scn: 'ISO', season: 'typ',
    rail: false, ringPlacement: 'as-modeled', soilZone: 'GA-PIEDMONT', soilVariant: '3-layer',
    custKind: 'nev', cust: 0, nb: 28, ref: 98, shunt: '20000',
    touchPoint: 'v5_point_3ft_from_water', touchPath: 'water_to_deck_hand_on_deck',
  }, extra || {});
}

test('app version is 0.1.12-draft and lookup table has 105 DRAFT rows', () => {
  assert.strictEqual(C.APP_VERSION, '0.1.12-draft');
  assert.strictEqual(R.status, 'DRAFT');
  assert.strictEqual(R.rows.length, 120);
});

test('lookup uses corrected table values, including the lower C09 rail current', () => {
  const c01 = R.mapCase(base());
  assert.strictEqual(c01.status, 'solved');
  assert.strictEqual(c01.row.meter_20k_V, 0.471);
  assert.strictEqual(c01.row.Vbody_p5_V, 0.3144);
  assert.strictEqual(c01.row.Vperson_incl_contact_p5_V, 0.4702);
  const rail = R.mapCase(base({ pool: 'P', rail: true, touchPoint: 'floating_handrail', touchPath: 'in_water_hand_to_rail' }));
  assert.strictEqual(rail.row.mA_p5, 0.7343);
  assert.ok(rail.row.mA_p5 < 1.137);
  assert.strictEqual(rail.status, 'estimate');
  assert.strictEqual(rail.label, 'estimate');
});

test('estimate and scaled labels follow table basis and NEV amplitude only', () => {
  const solved = R.mapCase(base());
  assert.strictEqual(solved.status, 'solved');
  assert.strictEqual(solved.label, 'Richardson headline');
  assert.strictEqual(solved.row.estimate_flag, 'R');
  assert.strictEqual(R.basisText(solved.row), 'Richardson headline');
  const nev = R.mapCase(base({ cust: 0.5 }));
  assert.strictEqual(nev.status, 'scaled');
  assert.strictEqual(nev.label, 'scaled');
  const paver = R.mapCase(base({ deck: 'paver' }));
  assert.strictEqual(paver.case, 'C10');
  assert.strictEqual(paver.status, 'estimate');
  assert.strictEqual(paver.label, 'estimate');
  assert.ok(!/scaled/.test(paver.label));
  const paverNev = R.mapCase(base({ deck: 'paver', cust: 0.5 }));
  assert.strictEqual(paverNev.status, 'estimate_scaled');
  assert.strictEqual(paverNev.label, 'estimate, scaled');
  const vinyl = R.mapCase(base({ pool: 'S' }));
  assert.strictEqual(vinyl.case, 'C02');
  assert.strictEqual(vinyl.label, 'estimate');
  const place = R.mapCase(base({ ringPlacement: 'a_deck' }));
  assert.strictEqual(place.status, 'estimate');
  assert.strictEqual(place.label, 'estimate');
});

test('cycling controls yields a matching table row, an estimate, a scaled value, or Not solved', () => {
  const pools = ['G', 'S', 'P', 'F'];
  const bonds = ['ring', 'grid3', 'paver3', 'wwm_bond', 'wwm_unb'];
  const decks = ['concrete', 'paver'];
  const waters = ['fresh', 'salt'];
  const scns = ['ISO', 'H180', 'S1', 'S2', 'S4', 'S5'];
  const seasons = ['typ', 'low', 'dry', 'wet'];
  let checked = 0;
  for (const pool of pools) for (const bond of bonds) for (const deck of decks) for (const water of waters) {
    for (const scn of scns) for (const season of seasons) {
      const result = R.mapCase(base({ pool, bond, deck, water, scn, season }));
      checked++;
      if (result.status === 'not_solved') {
        assert.fail('bare Not solved for ' + [pool, bond, deck, water, scn, season].join('/'));
      }
      if (pool === 'S' && result.status === 'steel_revision') {
        assert.notStrictEqual(result.case, 'C02');
        assert.match(result.note, /No valid steel-wall result yet/);
        continue;
      }
      assert.ok(result.status === 'solved' || result.status === 'estimate' || result.status === 'scaled' || result.status === 'estimate_scaled' || result.status === 'bounding' || result.status === 'reference');
      if (result.status === 'reference') {
        assert.match(result.message, /Not solved for these exact conditions - showing reference case/);
        assert.match(result.note, /reference, not a result/);
      }
      assert.ok(result.row);
      const table = R.rows.concat(R.batchRows());
      const hit = table.find(r => r.case === result.row.case && r.ring_placement === result.row.ring_placement && r.point === result.row.point && r.path === result.row.path);
      assert.ok(hit, 'readout row must exist in the table');
      assert.strictEqual(result.row.meter_20k_V, hit.meter_20k_V);
      assert.strictEqual(result.meter_V, hit.meter_20k_V);
      if (result.status === 'reference') continue;
      if (hit.estimate_flag === 'E') assert.strictEqual(result.label, 'estimate');
      else if (hit.estimate_flag === 'U') assert.ok(/below mesh noise/.test(result.label));
      else if (hit.estimate_flag === 'R') assert.ok(/Richardson headline/.test(result.label));
      else if (hit.estimate_flag === 'B') assert.strictEqual(result.label, 'bounding only');
      else assert.ok(result.label === 'solved' || result.label === 'scaled');
    }
  }
  assert.ok(checked > 100);
  const scaled = R.mapCase(base({ cust: 0.5 }));
  assert.strictEqual(scaled.status, 'scaled');
  assert.strictEqual(scaled.label, 'scaled');
  assert.ok(scaled.meter_V > scaled.row.meter_20k_V);
  assert.strictEqual(scaled.Rbody_p5_ohm, scaled.row.Rbody_p5_ohm);
  const shunt = R.mapCase(base({ shunt: '300' }));
  assert.strictEqual(shunt.meter_V, shunt.row.meter_300ohm_V);
});

test('heat map readout follows live controls and cache is bumped', () => {
  const heat = fs.readFileSync(path.join(__dirname, '..', 'docs', 'pool-heatmap.html'), 'utf8');
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  assert.match(heat, /id="ringPlacement"/);
  assert.match(heat, /id="touchShunt"/);
  assert.match(heat, /Voltage across body \+ contact/);
  assert.match(heat, /Not solved for these exact conditions - showing reference case/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'ring-placement.js'), 'utf8'), /Not solved for these exact conditions - showing reference case/);
  assert.match(heat, /result\.label/);
  assert.match(heat, /labeled estimate/);
  assert.match(heat, /S = solved, R = Richardson-extrapolated, E = estimate, U = below mesh noise/);
  assert.match(heat, /Changing geometry, shell, deck or soil needs a new solve; only the NEV amplitude is scaled/);
  assert.match(heat, /Basis:/);
  assert.match(heat, /name=deck/);
  assert.match(heat, /mapCase/);
  assert.match(sw, /fd-shell-0\.1\.12-draft-b4/);
});

test('r1 table labels C08 floating rail solved and C15 Meets', () => {
  const rail = R.mapCase(base({ pool: 'G', rail: true, touchPoint: 'floating_handrail', touchPath: 'in_water_hand_to_rail' }));
  assert.strictEqual(rail.case, 'C08');
  assert.strictEqual(rail.row.estimate_flag, 'S');
  assert.strictEqual(rail.label, 'solved');
  assert.match(rail.row.basis, /finest local mesh solve/);
  assert.strictEqual(rail.row.mA_p5, 0.4986);
  const c15 = R.rows.filter(r => r.case === 'C15');
  assert.strictEqual(c15.length, 4);
  c15.forEach(r => assert.strictEqual(r.nec_2023, 'Meets NEC 2023 680.26(B)(2)(a) paved-perimeter method (bonded grid/mesh)'));
  const mapped = R.mapCase(base({ bond: 'grid3', fracturedRock: true }));
  assert.strictEqual(mapped.case, 'C15');
  assert.match(mapped.row.nec_2023, /^Meets NEC 2023 680\.26/);
});

test('audit gates: blank zone, C15 clay/rock, rail plus grid, C07 and C14', () => {
  const blank = R.mapCase(base({ soilZone: '' }));
  assert.strictEqual(blank.status, 'reference');
  assert.ok(blank.row);
  const wet = R.mapCase(base({ soilSeason: 'wet' }));
  assert.strictEqual(wet.case, 'C11');
  assert.strictEqual(wet.row.meter_20k_V, 0.4046);
  const c15ok = R.mapCase(base({ bond: 'grid3', fracturedRock: true, soilClay: 1, soilRock: 40 }));
  assert.strictEqual(c15ok.case, 'C15');
  const c15bad = R.mapCase(base({ bond: 'grid3', soilVariant: '5-layer', soilClay: 1, soilRock: 25 }));
  assert.strictEqual(c15bad.status, 'reference');
  assert.ok(c15bad.row);
  const hidden3 = R.mapCase(base({ bond: 'grid3', soilVariant: '3-layer', soilClay: 1, soilRock: 40 }));
  assert.strictEqual(hidden3.case, 'C04');
  const railGrid = R.mapCase(base({ bond: 'grid3', rail: true, touchPoint: 'floating_handrail', touchPath: 'in_water_hand_to_rail' }));
  assert.strictEqual(railGrid.status, 'reference');
  assert.ok(railGrid.row);
  const c07 = R.mapCase(base({ pool: 'P', brokenRing: true }));
  assert.strictEqual(c07.case, 'C07');
  assert.strictEqual(c07.row.meter_20k_V, 1.9345);
  const c14 = R.mapCase(base({ fracturedRock: true, rail: true, touchPoint: 'floating_handrail', touchPath: 'in_water_hand_to_rail' }));
  assert.strictEqual(c14.case, 'C14');
  assert.strictEqual(c14.row.mA_p5, 0.4162);
  assert.strictEqual(c14.row.mA_p50, 0.3266);
  const reached = new Set();
  const pools = ['G', 'S', 'P'];
  const bonds = ['ring', 'grid3', 'wwm_bond'];
  const decks = ['concrete', 'paver'];
  const seasons = ['typ', 'dry', 'wet'];
  const zones = ['GA-PIEDMONT', 'GA-BLUE-RIDGE', 'GA-COASTAL-PLAIN', 'MI-SAGINAW-VALLEY', 'CA-SACRAMENTO-VALLEY'];
  const places = ['as-modeled', 'a_deck', 'b_soil', 'c_both'];
  const points = ['v5_point_3ft_from_water', 'shell_point_3ft_from_shell', 'floating_handrail', 'water_to_bonded_rail', 'deck_to_bonded_rail_1ft', 'deck_to_bonded_rail_1m'];
  const paths = ['water_to_deck_hand_on_deck', 'on_deck_hand_in_water', 'in_water_hand_to_rail', 'in_water_hand_to_metal', 'on_deck_hand_on_bonded_rail', 'all'];
  for (const pool of pools) for (const bond of bonds) for (const deck of decks) for (const season of seasons) {
    for (const soilZone of zones) for (const ringPlacement of places) for (const rail of [false, true]) {
      for (const brokenRing of [false, true]) for (const fracturedRock of [false, true]) {
        for (const touchPoint of points) for (const touchPath of paths) {
          const hit = R.mapCase(base({ pool, bond, deck, season, soilZone, ringPlacement, rail, brokenRing, fracturedRock, touchPoint, touchPath }));
          if (hit.row) reached.add([hit.row.case, hit.row.ring_placement, hit.row.point, hit.row.path].join('|'));
        }
      }
    }
  }
  const revc = new Set(R.rows.filter(r => r.case !== 'C01_fine').map(r => [r.case, r.ring_placement, r.point, r.path].join('|')));
  revc.forEach(key => assert.ok(reached.has(key), 'missing Rev C row ' + key));
  assert.strictEqual(revc.size, 117);
  const deckRail = R.rows.find(r => r.case === 'C01' && r.point === 'deck_to_bonded_rail_1m');
  assert.strictEqual(deckRail.meter_20k_V, 0.8589);
  assert.strictEqual(deckRail.mA_p5, 0.9665);
  assert.strictEqual(deckRail.mA_p50, 0.5978);
  const scaled = R.mapCase(base({ cust: 0.5 }));
  const once = Math.round(0.471 * ((3.12 + 0.5) / 3.12) * 10000) / 10000;
  assert.strictEqual(scaled.meter_V, once);
  const c06 = R.mapCase(base({ bond: 'wwm_bond' }));
  assert.strictEqual(c06.case, 'C06');
  assert.strictEqual(c06.meter_V, 0);
  assert.strictEqual(c06.belowNoise, true);
  assert.strictEqual(c06.mA_p5, null);
  const hiddenDepth = R.mapCase(base({ soilVariant: '3-layer', soilClay: 1, soilRock: 40 }));
  assert.strictEqual(hiddenDepth.case, 'C01');
  assert.strictEqual(hiddenDepth.row.meter_20k_V, 0.471);
});

if (!process.exitCode) console.log('\n' + passed + ' tests passed');
