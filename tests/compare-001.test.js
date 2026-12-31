/* DRAFT Model vs Field checks. Run: NODE_PATH=/tmp/fda-verify/node_modules node tests/compare-001.test.js */
'use strict';
const assert = require('assert');
const puppeteer = require('puppeteer-core');
const Compare = require('../compare-model.js');
const R = require('../ring-placement.js');
const batch2 = require('../lookup-batch2.js');
const fault = require('../lookup-fault120.js');
const era = require('../lookup-code-era.js');
const tub = require('../lookup-hottub.js');

const BASE = process.env.HEATMAP_BASE || 'http://127.0.0.1:8765';
let passed = 0;
function ok(name) { passed++; console.log('ok  ' + name); }

function rowOf(rows, pred) {
  const row = rows.find(pred);
  assert.ok(row, 'lookup row missing');
  return row;
}

(async () => {
  const rhoFt = Compare.wennerRho(10, 'ft', 20);
  const expectFt = 2 * Math.PI * 10 * 20;
  assert.ok(Math.abs(rhoFt.rho_ft - expectFt) < 1e-9);
  assert.ok(Math.abs(rhoFt.rho_m - expectFt * 0.3048) < 1e-9);
  const rhoM = Compare.wennerRho(3.048, 'm', 20);
  assert.ok(Math.abs(rhoM.a_ft - 10) < 1e-9);
  assert.ok(Math.abs(rhoM.rho_ft - expectFt) < 1e-6);
  ok('Wenner rho uses spacing in ft and converts meters before rho = 2 pi a R');

  assert.ok(Math.abs(Compare.pctDiff(1, 1.2) - 20) < 1e-9);
  assert.ok(Math.abs(Compare.pctDiff(2, 1) - (-50)) < 1e-9);
  assert.strictEqual(Compare.pctDiff(0, 0), null);
  assert.strictEqual(Compare.flagFor(1, 1.25), 'green');
  assert.strictEqual(Compare.flagFor(1, 0.75), 'green');
  assert.strictEqual(Compare.flagFor(1, 1.4), 'amber');
  assert.strictEqual(Compare.flagFor(1, 1.5), 'amber');
  assert.strictEqual(Compare.flagFor(1, 1.51), 'red');
  assert.strictEqual(Compare.flagFor(1, -1), 'red');
  assert.strictEqual(Compare.flagFor(1, 10), 'red');
  assert.strictEqual(Compare.flagFor(0, 0), 'n/a');
  assert.strictEqual(Compare.flagFor(0, 0.2), 'red');
  ok('percent difference and green amber red flag thresholds');

  const csv = Compare.toCsv([{
    case_id: 'C01',
    touch_point: 'v5_point_3ft_from_water',
    path: 'water_to_deck_hand_on_deck',
    predicted_meter_V: 0.471,
    measured_meter_V: 0.5,
    meter_diff_V: 0.029,
    meter_pct: 6.157,
    meter_flag: 'green',
    predicted_Voc_V: 0.4726,
    measured_Voc_V: '',
    predicted_mA_p5: 0.4471,
    measured_mA: '',
    wenner_a_ft: 10,
    wenner_R_ohm: 20,
    field_rho_ohm_ft: expectFt,
    field_rho_ohm_m: expectFt * 0.3048,
    model_soil: 'not stated in pack',
    water_uS_cm: '',
    water_temp_F: '',
    notes: 'EXAMPLE',
  }]);
  const header = csv.split('\n')[0];
  ['case_id', 'touch_point', 'path', 'predicted_meter_V', 'measured_meter_V', 'meter_diff_V', 'meter_pct', 'meter_flag', 'predicted_Voc_V', 'measured_Voc_V', 'predicted_mA_p5', 'measured_mA', 'wenner_a_ft', 'wenner_R_ohm', 'field_rho_ohm_ft', 'field_rho_ohm_m', 'model_soil', 'water_uS_cm', 'water_temp_F', 'notes'].forEach(col => {
    assert.ok(header.split(',').includes(col), 'missing column ' + col);
  });
  assert.ok(csv.includes('EXAMPLE'));
  assert.ok(!/customer|address|serial/i.test(header));
  ok('CSV export has one row per touch point and the required columns');

  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 1100 });
    await page.goto(BASE + '/docs/pool-heatmap.html', { waitUntil: 'load', timeout: 60000 });
    await page.waitForSelector('#compareTab');
    await page.evaluate(() => localStorage.removeItem('fieldDataApp.modelVsField'));
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#compareTab');

    async function openCompare() {
      await page.click('#compareTab');
      await new Promise(r => setTimeout(r, 200));
    }
    async function predictedText() {
      return page.evaluate(() => document.getElementById('compareSheet').innerText);
    }

    await page.evaluate(() => {
      document.querySelector('input[name="pool"][value="G"]').checked = true;
      document.querySelector('input[name="bond"][value="ring"]').checked = true;
      document.querySelector('input[name="deck"][value="concrete"]').checked = true;
      document.querySelector('input[name="deck"][value="concrete"]').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('faultCase').value = '';
      document.getElementById('buildEra').value = '';
      document.getElementById('missingWaterBond').checked = false;
    });
    await new Promise(r => setTimeout(r, 200));
    await openCompare();
    const c01 = rowOf(R.rows, r => r.case === 'C01' && r.ring_placement === 'as-modeled' && r.point === 'v5_point_3ft_from_water' && r.path === 'water_to_deck_hand_on_deck');
    let text = await predictedText();
    assert.ok(text.includes('C01'), 'C01 case');
    assert.ok(text.includes(String(c01.meter_20k_V)), 'C01 meter');
    assert.ok(text.includes(String(c01.Voc_V)), 'C01 Voc');
    assert.ok(text.includes(String(c01.mA_p5)), 'C01 mA');

    await page.click('button[data-tab="v3"]');
    await page.evaluate(() => {
      document.getElementById('missingWaterBond').checked = true;
      document.getElementById('missingWaterBond').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 200));
    await openCompare();
    const b01 = rowOf(batch2.rows, r => r.case === 'B01' && r.point === 'v5_point_3ft_from_water' && r.path === 'water_to_deck_hand_on_deck');
    text = await predictedText();
    assert.ok(text.includes('B01'));
    assert.ok(text.includes(String(b01.meter_20k_V)));

    await page.click('button[data-tab="v3"]');
    await page.evaluate(() => {
      document.getElementById('missingWaterBond').checked = false;
      document.getElementById('soilZone').value = 'GA-PIEDMONT';
      document.getElementById('soilVariant').value = '3-layer';
      document.getElementById('faultCase').value = 'G_ring_F1_Pump_open_no_GFCI';
      document.getElementById('faultCase').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 250));
    await openCompare();
    const frow = rowOf(fault.rows, r => r.case === 'G_ring_F1_Pump_open_no_GFCI' && r.point === 'in_water_to_deck_3ft_water');
    text = await predictedText();
    assert.ok(text.includes('G_ring_F1_Pump_open_no_GFCI'));
    assert.ok(text.includes(String(frow.meter_20k_V)));
    assert.ok(text.includes('5,906') || text.includes('5906'));

    await page.click('button[data-tab="v3"]');
    const ce = era.rows.find(r => r.case === 'CE01');
    await page.evaluate((build) => {
      document.getElementById('faultCase').value = '';
      document.getElementById('buildEra').value = build;
      document.getElementById('buildEra').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('buildEraCase').value = 'CE01';
      document.getElementById('buildEraCase').dispatchEvent(new Event('change', { bubbles: true }));
    }, ce.build_era);
    await new Promise(r => setTimeout(r, 250));
    await openCompare();
    text = await predictedText();
    assert.ok(text.includes('CE01'));
    assert.ok(text.includes(String(ce.meter_20k_V)));

    await page.click('button[data-tab="tub"]');
    await page.evaluate(() => {
      document.getElementById('hotTubCase').value = 'HT01_Unbonded_Concrete';
      document.getElementById('hotTubCase').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await openCompare();
    const ht = rowOf(tub.rows, r => r.case_id === 'HT01_Unbonded_Concrete' && r.path_id === 'P1');
    text = await predictedText();
    assert.ok(text.includes('HT01_Unbonded_Concrete'));
    assert.ok(text.includes(String(ht.V_meter_20k_RMS_V)));
    ok('predicted rows load for Rev C, Batch 2, fault, code-era, and hot tub');

    await page.click('button[data-tab="v3"]');
    await page.evaluate(() => {
      document.getElementById('buildEra').value = '';
      document.getElementById('faultCase').value = '';
      document.getElementById('missingWaterBond').checked = false;
      document.querySelector('input[name="deck"][value="concrete"]').checked = true;
      document.querySelector('input[name="deck"][value="concrete"]').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 200));
    await openCompare();
    await page.evaluate((meter) => {
      const input = document.querySelector('[data-compare-meter="v5_point_3ft_from_water|water_to_deck_hand_on_deck"]');
      input.value = String(meter);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('compareWennerA').value = '10';
      document.getElementById('compareWennerUnit').value = 'ft';
      document.getElementById('compareWennerR').value = '20';
      document.getElementById('compareWennerR').dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('compareNotes').value = 'EXAMPLE field notes';
      document.getElementById('compareLabel').value = 'EXAMPLE site comparison';
    }, c01.meter_20k_V * 1.2);
    await new Promise(r => setTimeout(r, 150));
    text = await predictedText();
    assert.ok(text.includes('green') || text.includes('within 25%'));
    assert.match(text, /1,?256\.6|1256\.6|1,256/);
    const summary = await page.evaluate(() => document.getElementById('compareSummary').innerText);
    assert.match(summary, /green|within/i);

    await page.click('#compareSave');
    await page.evaluate(() => {
      document.getElementById('compareLabel').value = 'EXAMPLE second comparison';
      document.getElementById('compareNotes').value = 'EXAMPLE second notes';
    });
    await page.click('#compareSave');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('fieldDataApp.modelVsField') || 'null'));
    assert.ok(saved && saved.comparisons && saved.comparisons.length >= 2);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#compareTab');
    await openCompare();
    const restored = await page.evaluate(() => ({
      label: document.getElementById('compareLabel').value,
      notes: document.getElementById('compareNotes').value,
      options: document.getElementById('compareSaved').options.length,
      meter: document.querySelector('[data-compare-meter="v5_point_3ft_from_water|water_to_deck_hand_on_deck"]').value,
    }));
    assert.ok(restored.options >= 2);
    assert.ok(String(restored.notes).includes('EXAMPLE'));
    ok('field entries persist locally and reload');

    const exported = await page.evaluate(() => window.__compareCsv);
    assert.ok(exported.includes('case_id'));
    assert.ok(exported.includes('meter_flag'));
    assert.ok(exported.includes('field_rho_ohm_ft'));
    ok('comparison sheet exports CSV from the filled rows');

    const ui = await page.evaluate(() => document.body.innerText);
    assert.ok(!/\bbot\b|\bClaude\b|\bGrok\b|\bCursor\b/i.test(ui));
    ok('comparison sheet UI has no bot or tool mentions');

    console.log('\n' + passed + ' tests passed');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err && err.stack || err); process.exit(1); });
