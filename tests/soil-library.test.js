/* Node tests for the DRAFT soil-zone library and visit/heatmap wiring.
   Run: node tests/soil-library.test.js */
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

function lib() {
  assert.strictEqual(typeof require('../soil-library.js'), 'object');
  return require('../soil-library.js');
}

test('app version is 0.1.7-draft and soil library path is set', () => {
  assert.strictEqual(C.APP_VERSION, '0.1.10-draft');
  assert.strictEqual(C.SOIL_LIBRARY_JS, 'soil-library.js');
});

test('bundled library is DRAFT, covers 50 states and 66 zones, and never says pending math check', () => {
  const L = lib();
  assert.strictEqual(L.status, 'DRAFT');
  assert.ok(!/pending math check/i.test(JSON.stringify(L)));
  assert.strictEqual(C.soilLibraryStates(L).length, 50);
  assert.strictEqual(L.zones.length, 66);
  assert.match(L.disclaimer, /Wenner surveys govern final design/i);
});

test('State filters Zone and GA-PIEDMONT default is the 3-layer model', () => {
  const L = lib();
  const ga = C.soilLibraryZones(L, 'GA');
  assert.ok(ga.some(z => z.zone_id === 'GA-PIEDMONT'));
  assert.ok(ga.every(z => z.state === 'GA'));
  const view = C.soilZoneView(L, 'GA-PIEDMONT', { season: 'normal', variant: '3-layer' });
  assert.strictEqual(view.zone_id, 'GA-PIEDMONT');
  assert.strictEqual(view.layers.length, 3);
  assert.strictEqual(view.variant, '3-layer');
  assert.match(view.layers[0].depth_label, /ft/);
  assert.match(view.layers[0].depth_label, /m/);
  assert.match(view.layers[0].rho_label, /Ω·ft|ohm-ft/);
  assert.match(view.layers[0].rho_label, /Ω·m|ohm-m/);
  assert.ok(['strong', 'thin', 'none', 'screening default'].indexOf(view.confidence) >= 0);
  assert.ok(view.citation);
  assert.strictEqual(view.season, 'normal');
});

test('GA-PIEDMONT exposes optional 4- and 5-layer variants for clay and rock depths', () => {
  const L = lib();
  const four = C.soilZoneView(L, 'GA-PIEDMONT', { season: 'wet', variant: '4-layer', clay_ft: 1, rock_ft: 15 });
  assert.strictEqual(four.layers.length, 4);
  const five = C.soilZoneView(L, 'GA-PIEDMONT', { season: 'dry', variant: '5-layer', clay_ft: 5, rock_ft: 40 });
  assert.strictEqual(five.layers.length, 5);
  assert.strictEqual(C.soilZoneView(L, 'GA-PIEDMONT', {}).variant, '3-layer');
});

test('Wenner readings override library soil and are labeled measured', () => {
  const L = lib();
  const library = C.soilHeatmapChoice(L, { zone_id: 'GA-PIEDMONT', season: 'normal' }, null);
  assert.strictEqual(library.source, 'library');
  const measured = C.soilHeatmapChoice(L, { zone_id: 'GA-PIEDMONT', season: 'normal' }, 5561);
  assert.strictEqual(measured.source, 'measured');
  assert.ok(measured.soil_ohm_ft > 5000);
  assert.match(measured.label, /measured/i);
  assert.match(library.label, /library/i);
});

test('handoff stores selected state, zone, and season', () => {
  const state = C.buildState([
    { kind: 'set', field: 'site.site_id', value: 'EXAMPLE-POOL-01', seq: 1, record_id: 'a', ts: 't' },
    { kind: 'set', field: 'site.soil_state', value: 'GA', seq: 2, record_id: 'b', ts: 't' },
    { kind: 'set', field: 'site.soil_zone', value: 'GA-PIEDMONT', seq: 3, record_id: 'c', ts: 't' },
    { kind: 'set', field: 'site.soil_season', value: 'normal', seq: 4, record_id: 'd', ts: 't' },
  ]);
  const hand = C.buildHeatmapHandoff(state, { visit_id: 'VSOIL', example: true, label: 'EXAMPLE-POOL-01' });
  assert.strictEqual(hand.params.soil_state, 'GA');
  assert.strictEqual(hand.params.soil_zone, 'GA-PIEDMONT');
  assert.strictEqual(hand.params.soil_season, 'normal');
});

test('both apps expose State and Zone pull-downs, DRAFT label, and offline cache', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const heat = fs.readFileSync(path.join(__dirname, '..', 'docs', 'pool-heatmap.html'), 'utf8');
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  assert.match(html, /soil-library\.js/);
  assert.match(app, /site\.soil_state/);
  assert.match(app, /site\.soil_zone/);
  assert.match(app, /<select/);
  assert.match(heat, /id="soilState"/);
  assert.match(heat, /id="soilZone"/);
  assert.match(heat, /soil-library\.js/);
  assert.match(heat, /Wenner surveys govern final design/);
  assert.ok(!/pending math check/i.test(heat));
  assert.ok(!/pending math check/i.test(app));
  assert.match(sw, /fd-shell-0\.1\.10-draft-b1/);
  assert.match(sw, /soil-library\.js/);
});

if (!process.exitCode) console.log('\n' + passed + ' tests passed');
