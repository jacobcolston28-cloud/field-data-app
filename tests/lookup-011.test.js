/* DRAFT checks for 0.1.11 lookup packs. Run: NODE_PATH=/tmp/fda-verify/node_modules node tests/lookup-011.test.js */
'use strict';
const assert = require('assert');
const puppeteer = require('puppeteer-core');
const batch2 = require('../lookup-batch2.js');
const fault = require('../lookup-fault120.js');
const era = require('../lookup-code-era.js');
const tub = require('../lookup-hottub.js');
const R = require('../ring-placement.js');

const BASE = process.env.HEATMAP_BASE || 'http://127.0.0.1:8765';
let passed = 0;
function ok(name) { passed++; console.log('ok  ' + name); }

function rowOf(rows, pred) {
  const row = rows.find(pred);
  assert.ok(row, 'lookup row missing');
  return row;
}

(async () => {
  assert.strictEqual(batch2.rows.length, 86);
  assert.strictEqual(fault.rows.length, 572);
  assert.strictEqual(era.rows.length, 68);
  assert.strictEqual(tub.rows.length, 18);
  assert.strictEqual(R.rows.length, 120);
  ok('lookup packs keep the checked row counts');

  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 1100 });
    await page.goto(BASE + '/docs/pool-heatmap.html', { waitUntil: 'load', timeout: 60000 });
    await page.waitForSelector('#touchReadout');
    await new Promise(r => setTimeout(r, 400));

    async function show(html) {
      return page.evaluate(() => document.getElementById('touchReadout').innerText + '\n' + document.getElementById('faultReadout').innerText + '\n' + document.getElementById('buildEraReadout').innerText);
    }

    const batchCases = [
      { setup: { missing: true, pool: 'G', deck: 'concrete' }, case: 'B01', point: 'v5_point_3ft_from_water', path: 'water_to_deck_hand_on_deck' },
      { setup: { missing: true, pool: 'P', deck: 'concrete' }, case: 'B02', point: 'water_to_bonded_metal', path: 'in_water_hand_to_metal' },
      { setup: { pool: 'G', deck: 'concrete', water: 'salt' }, case: 'B04', point: 'v5_point_3ft_from_water', path: 'water_to_deck_hand_on_deck' },
      { setup: { pool: 'G', deck: 'paver', bond: 'paver3' }, case: 'B10', point: 'v5_point_3ft_from_water', path: 'water_to_deck_hand_on_deck' },
      { setup: { partial: true, pool: 'P', deck: 'concrete' }, case: 'B13', point: 'unringed_y_3ft_from_water', path: 'water_to_deck_hand_on_deck' },
    ];
    for (const item of batchCases) {
      await page.evaluate((setup) => {
        const setRadio = (name, value) => { const el = document.querySelector('input[name="' + name + '"][value="' + value + '"]'); if (el) { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); } };
        document.getElementById('faultCase').value = '';
        document.getElementById('buildEra').value = '';
        document.getElementById('missingWaterBond').checked = !!setup.missing;
        document.getElementById('partialRing').checked = !!setup.partial;
        document.getElementById('partialFine').checked = false;
        document.getElementById('unbondedMetal').checked = false;
        document.getElementById('rail').checked = false;
        document.getElementById('brokenRing').checked = false;
        setRadio('pool', setup.pool || 'G');
        setRadio('bond', setup.bond || 'ring');
        setRadio('deck', setup.deck || 'concrete');
        setRadio('water', setup.water || 'fresh');
        document.getElementById('season').value = 'typ';
        document.getElementById('season').dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('soilState').value = 'GA';
        document.getElementById('soilState').dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('soilZone').value = 'GA-PIEDMONT';
        document.getElementById('soilZone').dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('soilVariant').value = '3-layer';
        document.getElementById('soilVariant').dispatchEvent(new Event('change', { bubbles: true }));
        ['missingWaterBond', 'partialRing', 'partialFine', 'unbondedMetal', 'rail', 'brokenRing'].forEach(id => {
          document.getElementById(id).dispatchEvent(new Event('change', { bubbles: true }));
        });
      }, item.setup);
      await new Promise(r => setTimeout(r, 120));
      await page.evaluate((item) => {
        document.getElementById('touchPoint').value = item.point;
        document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('touchPath').value = item.path;
        document.getElementById('touchPath').dispatchEvent(new Event('change', { bubbles: true }));
      }, item);
      await new Promise(r => setTimeout(r, 120));
      const src = rowOf(batch2.rows, r => r.case === item.case && r.point === item.point && r.path === item.path);
      const text = await page.evaluate(() => document.getElementById('touchReadout').innerText);
      assert.match(text, new RegExp(String(src.meter_20k_V).replace('.', '\\.')));
      assert.match(text, new RegExp(String(src.Voc_V).replace('.', '\\.')));
      if (item.case === 'B02') assert.match(text, /BOUNDING ONLY/);
      const ui = await page.evaluate(() => window.__lookupResult && window.__lookupResult.meter_V);
      assert.strictEqual(Number(ui), Number(src.meter_20k_V));
    }
    ok('five Batch 2 rows match the UI');

    const faultCases = [
      ['G_ring_F1_Pump_open_no_GFCI', 'in_water_to_deck_3ft_water'],
      ['G_grid3_F1_Pump_open_no_GFCI', 'in_water_to_deck_3ft_water'],
      ['P_ring_F2_LightWater_open_no_GFCI', 'deck_edge_to_lawn_touch'],
      ['P_ring_F3_Heater_open_no_GFCI', 'deck_to_bonded_rail_1m'],
      ['P_grid3_F3_Heater_open_with_GFCI', 'remote_hose_bib_10ft'],
    ];
    for (const [caseId, point] of faultCases) {
      await page.evaluate((caseId, point) => {
        document.getElementById('buildEra').value = '';
        document.getElementById('missingWaterBond').checked = false;
        document.getElementById('partialRing').checked = false;
        document.getElementById('soilZone').value = 'GA-PIEDMONT';
        document.getElementById('soilVariant').value = '3-layer';
        document.getElementById('faultCase').value = caseId;
        document.getElementById('faultCase').dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('touchPoint').value = point;
        document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
      }, caseId, point);
      await new Promise(r => setTimeout(r, 140));
      const src = rowOf(fault.rows, r => r.case === caseId && r.point === point);
      const text = await page.evaluate(() => document.getElementById('faultReadout').innerText);
      assert.ok(text.includes(String(src.meter_20k_V)), caseId + ' meter');
      assert.ok(text.includes(String(src.Voc_V)), caseId + ' Voc');
      assert.ok(text.includes(String(src.Vbody_p5_V)), caseId + ' Vbody 5');
      assert.ok(text.includes(String(src.mA_p5)), caseId + ' mA 5');
      assert.ok(text.includes(String(src.Vbody_p50_V)), caseId + ' Vbody 50');
      assert.ok(text.includes(String(src.mA_p50)), caseId + ' mA 50');
    }
    ok('five fault rows match the UI at 5% and 50%');
    const deckFault = fault.rows.find(r => r.case === 'P_ring_F3_Heater_open_no_GFCI' && r.point === 'deck_to_bonded_rail_1m');
    assert.strictEqual(Number(deckFault.mA_p50), 31.437);
    const deckSteady = R.rows.find(r => r.case === 'C01' && r.point === 'deck_to_bonded_rail_1m');
    assert.strictEqual(Number(deckSteady.mA_p5), 0.9665);
    const ce07 = era.rows.find(r => r.case === 'CE07' && r.path === 'on_deck_hand_in_water');
    assert.strictEqual(Number(ce07.mA_p5), 1.8583);
    ok('spot checks: C01 deck-to-rail 0.9665 mA, CE07 1.8583 mA, fault deck-to-rail 31.437 mA');

    await page.evaluate(() => {
      document.getElementById('faultCase').value = 'G_ring_F1_Pump_open_no_GFCI';
      document.getElementById('faultCase').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 160));
    const fmap = await page.evaluate(() => window.__faultMap);
    assert.ok(fmap && fmap.discrete);
    assert.strictEqual(fmap.waterDV, 0);
    assert.strictEqual(fmap.bondedDV, 0);
    const deck = fmap.points.find(p => p.id === 'v5_3ft_water');
    const lawn = fmap.points.find(p => p.id === 'lawn_1ft_out');
    assert.ok(deck.dV > fmap.waterDV);
    assert.ok(lawn.dV > deck.dV);
    assert.ok(lawn.heat > deck.heat);
    ok('fault heat map colors a larger water-to-surface difference hotter');

    const eraCases = ['CE01', 'CE05', 'CE07', 'CE08a', 'C06'];
    for (const caseId of eraCases) {
      const src = era.rows.find(r => r.case === caseId);
      await page.evaluate((build, caseId) => {
        document.getElementById('faultCase').value = '';
        document.getElementById('buildEra').value = build;
        document.getElementById('buildEra').dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('buildEraCase').value = caseId;
        document.getElementById('buildEraCase').dispatchEvent(new Event('change', { bubbles: true }));
      }, src.build_era, caseId);
      await new Promise(r => setTimeout(r, 140));
      const shown = await page.evaluate(() => ({
        text: document.getElementById('buildEraReadout').innerText,
        flags: window.__eraFlags,
      }));
      assert.strictEqual(shown.flags.era, src.era_flag);
      assert.strictEqual(shown.flags.nec, src.nec_2023);
      assert.ok(shown.text.includes(src.era_flag));
      assert.ok(shown.text.includes(src.nec_2023));
      assert.ok(shown.text.includes('NEC: VERIFY in NFPA LiNK'));
      if (caseId === 'C06') {
        assert.match(shown.text, /0 V/);
        assert.match(shown.text, /below solver noise/);
      }
      if (caseId === 'CE07') assert.match(shown.text, /BOUNDING/);
      const meter = caseId === 'C06' ? '0' : String(src.meter_20k_V);
      assert.ok(shown.text.includes(meter));
    }
    ok('five build-era rows show both full NEC flags');

    await page.click('button[data-tab="tub"]');
    await new Promise(r => setTimeout(r, 80));
    const tubCases = [
      ['HT01_Unbonded_Concrete', 'P1'],
      ['HT02_Bonded_Grid_Concrete', 'P2'],
      ['HT04_Rubber_Mat_Wet', 'P3'],
      ['HT05_Wood_Deck_Dry', 'P1'],
      ['HT06_Wood_Deck_Damp', 'P2'],
    ];
    for (const [caseId, pathId] of tubCases) {
      await page.evaluate((caseId, pathId) => {
        document.getElementById('hotTubCase').value = caseId;
        document.getElementById('hotTubCase').dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('hotTubPath').value = pathId;
        document.getElementById('hotTubPath').dispatchEvent(new Event('change', { bubbles: true }));
      }, caseId, pathId);
      await new Promise(r => setTimeout(r, 60));
      const src = rowOf(tub.rows, r => r.case_id === caseId && r.path_id === pathId);
      const text = await page.evaluate(() => document.getElementById('hotTubReadout').innerText);
      assert.ok(text.includes(String(src.V_meter_20k_RMS_V)));
      assert.ok(text.includes(String(src.V_oc_RMS_V)));
      assert.ok(text.includes(String(src.V_body_5pct_RMS_V)));
      assert.ok(text.includes(String(src.I_body_5pct_mA)));
      assert.ok(text.includes(String(src.V_body_50pct_RMS_V)));
      assert.ok(text.includes(String(src.I_body_50pct_mA)));
      assert.match(text, /DRAFT/);
      assert.match(text, /NEC: VERIFY in NFPA LiNK/);
    }
    ok('five hot-tub rows match the UI');

    await page.click('button[data-tab="v3"]');
    await page.evaluate(() => {
      document.getElementById('soilVariant').value = '5-layer';
      document.getElementById('soilVariant').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 80));
    const open = await page.evaluate(() => document.getElementById('soilGeomBox').style.display);
    assert.strictEqual(open, 'block');
    await page.click('#reset');
    await new Promise(r => setTimeout(r, 160));
    const hidden = await page.evaluate(() => ({
      geom: document.getElementById('soilGeomBox').style.display,
      variant: document.getElementById('soilVariant').value,
      meter: window.__lookupResult && window.__lookupResult.meter_V,
    }));
    assert.strictEqual(hidden.geom, 'none');
    assert.strictEqual(hidden.variant, '3-layer');
    assert.strictEqual(hidden.meter, 0.4758);
    ok('Reset from 5-layer hides the depth controls');

    async function panel() {
      return page.evaluate(() => document.getElementById('assumptionsPanel').innerText);
    }
    const batchPanel = [
      { setup: { missing: true, pool: 'G', deck: 'concrete' }, case: 'B01', point: 'v5_point_3ft_from_water', path: 'water_to_deck_hand_on_deck', expect: 'Not bonded' },
      { setup: { missing: true, pool: 'P', deck: 'concrete' }, case: 'B02', point: 'water_to_bonded_metal', path: 'in_water_hand_to_metal', expect: 'BOUNDING ONLY' },
      { setup: { pool: 'G', deck: 'concrete', water: 'salt' }, case: 'B04', point: 'v5_point_3ft_from_water', path: 'water_to_deck_hand_on_deck', expect: '0.55 S/m' },
      { setup: { pool: 'G', deck: 'paver', bond: 'paver3' }, case: 'B10', point: 'v5_point_3ft_from_water', path: 'water_to_deck_hand_on_deck', expect: 'Bonded' },
      { setup: { metal: true, pool: 'G', deck: 'concrete' }, case: 'B14', point: 'unbonded_ladder', path: 'in_water_hand_to_metal', expect: 'Not bonded' },
    ];
    for (const item of batchPanel) {
      await page.evaluate((setup) => {
        document.getElementById('faultCase').value = '';
        document.getElementById('buildEra').value = '';
        document.getElementById('missingWaterBond').checked = !!setup.missing;
        document.getElementById('partialRing').checked = false;
        document.getElementById('unbondedMetal').checked = !!setup.metal;
        const setRadio = (name, value) => { const el = document.querySelector('input[name="' + name + '"][value="' + value + '"]'); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); };
        setRadio('pool', setup.pool); setRadio('bond', setup.bond || 'ring'); setRadio('deck', setup.deck); setRadio('water', setup.water || 'fresh');
        ['missingWaterBond', 'unbondedMetal', 'faultCase', 'buildEra'].forEach(id => document.getElementById(id).dispatchEvent(new Event('change', { bubbles: true })));
      }, item.setup);
      await new Promise(r => setTimeout(r, 120));
      await page.evaluate((item) => {
        document.getElementById('touchPoint').value = item.point;
        document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('touchPath').value = item.path;
        document.getElementById('touchPath').dispatchEvent(new Event('change', { bubbles: true }));
      }, item);
      await new Promise(r => setTimeout(r, 120));
      const src = rowOf(batch2.rows, r => r.case === item.case && r.point === item.point && r.path === item.path);
      const text = await panel();
      assert.ok(text.includes(String(src.Voc_V)), item.case + ' Voc');
      assert.ok(text.includes(String(src.Zs_ohm)), item.case + ' Zs');
      assert.ok(text.includes(String(src.Rbody_p5_ohm)), item.case + ' Rbody');
      assert.ok(text.includes('not stated in pack'), item.case + ' unstated');
      assert.ok(text.includes(item.expect), item.case + ' ' + item.expect);
    }
    ok('assumptions panel matches five Batch 2 rows');

    for (const [caseId, point] of faultCases) {
      await page.evaluate((caseId, point) => {
        document.getElementById('buildEra').value = '';
        document.getElementById('faultCase').value = caseId;
        document.getElementById('faultCase').dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('touchPoint').value = point;
        document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
      }, caseId, point);
      await new Promise(r => setTimeout(r, 180));
      await page.evaluate((point) => {
        document.getElementById('touchPoint').value = point;
        document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
      }, point);
      await new Promise(r => setTimeout(r, 180));
      const src = rowOf(fault.rows, r => r.case === caseId && r.point === point);
      const text = await panel();
      assert.ok(text.includes(String(src.Voc_V)), caseId + ' Voc');
      assert.ok(text.includes(String(src.Zs_ohm)), caseId + ' Zs');
      assert.ok(text.includes(String(src.Rbody_p5_ohm)));
      assert.ok(text.includes(String(src.Rcontact_p5_ohm)));
      assert.ok(text.includes(src.egc === 'open' ? 'Open (fault)' : 'Bonded'));
      assert.ok(text.includes('5,906'));
    }
    ok('assumptions panel matches five fault rows');

    for (const caseId of eraCases) {
      const src = era.rows.find(r => r.case === caseId);
      await page.evaluate((build, caseId) => {
        document.getElementById('faultCase').value = '';
        document.getElementById('buildEra').value = build;
        document.getElementById('buildEra').dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('buildEraCase').value = caseId;
        document.getElementById('buildEraCase').dispatchEvent(new Event('change', { bubbles: true }));
      }, src.build_era, caseId);
      await new Promise(r => setTimeout(r, 140));
      const text = await panel();
      assert.ok(text.includes(String(src.Voc_V)), caseId + ' Voc');
      assert.ok(text.includes(String(src.Zs_ohm)), caseId + ' Zs');
      assert.ok(text.includes(src.era_flag));
      assert.ok(text.includes('not stated in pack'));
      if (caseId === 'CE07') assert.ok(text.includes('VERIFY'));
    }
    ok('assumptions panel matches five build-era rows');

    await page.click('button[data-tab="tub"]');
    for (const [caseId, pathId] of tubCases) {
      await page.evaluate((caseId, pathId) => {
        document.getElementById('hotTubCase').value = caseId;
        document.getElementById('hotTubCase').dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('hotTubPath').value = pathId;
        document.getElementById('hotTubPath').dispatchEvent(new Event('change', { bubbles: true }));
      }, caseId, pathId);
      await new Promise(r => setTimeout(r, 60));
      const src = rowOf(tub.rows, r => r.case_id === caseId && r.path_id === pathId);
      const text = await panel();
      assert.ok(text.includes(String(src.V_oc_RMS_V)));
      assert.ok(text.includes(String(src.Z_s_FEM_ohm)));
      assert.ok(text.includes(String(src.R_body_IEC_5pct_ohm)));
      assert.ok(text.includes(String(src.soil_L1_ohm_ft)));
      assert.ok(text.includes('handbook_screening'));
      assert.ok(text.includes('not stated in pack'));
    }
    ok('assumptions panel matches five hot-tub rows');

    console.log('\n' + passed + ' tests passed');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err && err.stack || err); process.exit(1); });
