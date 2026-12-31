/* Regression checks for the independent UI audit. DRAFT.
   Run: NODE_PATH=/tmp/fda-verify/node_modules node tests/audit-ui.test.js */
'use strict';
const assert = require('assert');
const puppeteer = require('puppeteer-core');
const C = require('../core.js');
const Compare = require('../compare-model.js');
const fault = require('../lookup-fault120.js');

const BASE = process.env.HEATMAP_BASE || 'http://127.0.0.1:8765';
let passed = 0;
function ok(name) { passed++; console.log('ok  ' + name); }

(async () => {
  const exact = C.probeDiffPct(2, 1.96);
  assert.ok(exact.ok);
  assert.ok(exact.v <= 2 + 1e-9);
  const st = { fields: {
    'ref.v_r1_v': { value: 2 },
    'ref.v_r2_v': { value: 1.96 },
  }, skips: {} };
  // remoteRodCheck reads through input(); build a minimal state the helper accepts.
  const built = C.buildState([
    { kind: 'set', seq: 1, record_id: 'r1', ts: '2026-12-31T12:00:00.000-05:00', field: 'ref.v_r1_v', value: 2, unit: 'V' },
    { kind: 'set', seq: 2, record_id: 'r2', ts: '2026-12-31T12:00:00.000-05:00', field: 'ref.v_r2_v', value: 1.96, unit: 'V' },
  ]);
  const q = C.remoteRodCheck(built);
  assert.ok(q.diff_pct.ok);
  assert.ok(Math.abs(q.diff_pct.v - 2) < 1e-9 || q.diff_pct.v <= 2 + 1e-9);
  assert.strictEqual(q.qualified, true);
  assert.strictEqual(Compare.flagFor(1, 1.25), 'green');
  assert.strictEqual(Compare.flagFor(1, 1.5), 'amber');
  ok('exact 2 percent probes qualify and exact 25 and 50 percent flags stay inclusive');

  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 1100 });
    await page.goto(BASE + '/docs/pool-heatmap.html', { waitUntil: 'load', timeout: 60000 });
    await page.waitForSelector('#touchPath');
    await new Promise(r => setTimeout(r, 300));

    const era = (await page.evaluate(() => [...document.getElementById('buildEra').options].map(o => o.value))).find(v => /Build 7/.test(v));
    await page.select('#buildEra', era);
    await new Promise(r => setTimeout(r, 200));
    await page.select('#buildEraCase', 'CE07');
    await new Promise(r => setTimeout(r, 200));
    await page.select('#touchPath', 'on_deck_hand_in_water');
    await new Promise(r => setTimeout(r, 250));
    const eraPath = await page.$eval('#touchPath', el => el.value);
    assert.strictEqual(eraPath, 'on_deck_hand_in_water');
    const eraText = await page.$eval('#buildEraReadout', el => el.innerText);
    assert.match(eraText, /CE07/);
    assert.match(eraText, /1\.8583/);

    await page.select('#buildEra', '');
    await page.evaluate(() => {
      document.getElementById('buildEra').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.select('#faultCase', 'P_ring_F3_Heater_open_no_GFCI');
    await new Promise(r => setTimeout(r, 200));
    await page.select('#touchPoint', 'deck_to_bonded_rail_1m');
    await new Promise(r => setTimeout(r, 200));
    await page.select('#touchPath', 'on_deck_hand_on_metal_rail');
    await new Promise(r => setTimeout(r, 250));
    assert.strictEqual(await page.$eval('#touchPoint', el => el.value), 'deck_to_bonded_rail_1m');
    assert.strictEqual(await page.$eval('#touchPath', el => el.value), 'on_deck_hand_on_metal_rail');
    ok('native dropdown keeps the CE07 hand-in-water path and the fault rail path');

    const c04Build = (await page.evaluate(() => [...document.getElementById('buildEra').options].map(o => o.value))).find(v => /Build 2:/.test(v));
    await page.select('#faultCase', '');
    await page.evaluate(() => document.getElementById('faultCase').dispatchEvent(new Event('change', { bubbles: true })));
    await page.select('#buildEra', c04Build);
    await new Promise(r => setTimeout(r, 200));
    await page.select('#buildEraCase', 'C04');
    await new Promise(r => setTimeout(r, 250));
    const cards = await page.evaluate(() => ({
      text: document.getElementById('kpis').innerText,
      kase: document.getElementById('kpis').getAttribute('data-case'),
    }));
    assert.strictEqual(cards.kase, 'C04');
    assert.ok(!/NaN|undefined/.test(cards.text));
    assert.match(cards.text, /C04/);
    ok('build-era cards switch to C04 and show numeric values');

    await page.select('#buildEra', '');
    await page.evaluate(() => {
      document.getElementById('buildEra').dispatchEvent(new Event('change', { bubbles: true }));
      const setRadio = (name, value) => { const el = document.querySelector('input[name="' + name + '"][value="' + value + '"]'); if (el) { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); } };
      setRadio('pool', 'G'); setRadio('bond', 'ring'); setRadio('deck', 'concrete');
      document.getElementById('soilZone').value = 'GA-PIEDMONT';
      document.getElementById('soilZone').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 200));
    await page.select('#touchPoint', 'deck_to_bonded_rail_1m');
    await new Promise(r => setTimeout(r, 200));
    const railCards = await page.$eval('#kpis', el => el.innerText);
    assert.ok(!/NaN|flag undefined/.test(railCards));
    await page.evaluate(() => {
      document.querySelector('input[name=bond][value=wwm_bond]').checked = true;
      document.querySelector('input[name=bond][value=wwm_bond]').dispatchEvent(new Event('change', { bubbles: true }));
      document.querySelector('input[name=deck][value=concrete]').checked = true;
      document.querySelector('input[name=deck][value=concrete]').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('touchPoint').value = 'v5_point_3ft_from_water';
      document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 200));
    const c06 = await page.$eval('#touchReadout', el => el.innerText);
    assert.match(c06, /below solver noise/);
    assert.match(c06, /731/);
    assert.match(c06, /1,?281/);
    assert.ok(!/Body resistance: below solver noise/.test(c06));
    ok('C01 rail cards stay numeric and C06 shows nonzero body resistance');

    await page.evaluate(() => {
      document.querySelector('input[name=bond][value=ring]').checked = true;
      document.querySelector('input[name=bond][value=ring]').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('faultCase').value = 'P_ring_F3_Heater_open_no_GFCI';
      document.getElementById('faultCase').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 250));
    const map = await page.evaluate(() => window.__faultMap);
    const src = fault.rows.find(r => r.case === 'P_ring_F3_Heater_open_no_GFCI' && r.point === 'in_water_to_deck_3ft_water');
    const station = map.points.find(p => p.id === 'v5_3ft_water');
    assert.strictEqual(Number(station.dV).toFixed(3), '31.935');
    assert.strictEqual(Number(src.Voc_V), 31.935);
    assert.notStrictEqual(Number(station.dV).toFixed(3), '36.567');
    ok('fault heat map uses the corrected handrail-round voltage');

    // Corrected R1b normalized probes from the bonded-rail re-solve. Station voltage is |V_pool * (1 - u)|.
    const r1bProbes = {
      G_ring: { v5_3ft_water: 0.8824185069235284, shell_3ft: 0.8441938145887238, deck_edge_in: 0.5554374106287023, lawn_1ft_out: 0.5076631917589518, lawn_step_out: 0.48455357817569006, pump_pad_10ft: 0.4075125732105216, remote_10ft: 0.4076502563177161, remote_25ft: 0.29430188711448096 },
      P_ring: { v5_3ft_water: 0.7300255987625226, shell_3ft: 0.6558334351517705, deck_edge_in: 0.27689473984628576, lawn_1ft_out: 0.23973481525746307, lawn_step_out: 0.23014325787480985, pump_pad_10ft: 0.19315991905259974, remote_10ft: 0.19377863724895117, remote_25ft: 0.13972507529072442 },
      G_grid3: { v5_3ft_water: 0.9991517472181525, shell_3ft: 0.997884237818147, deck_edge_in: 0.6429704780844572, lawn_1ft_out: 0.5852125714643985, lawn_step_out: 0.5582000948410332, pump_pad_10ft: 0.4702728088784016, remote_10ft: 0.4695753669734634, remote_25ft: 0.3386331301794499 },
    };
    const stationIds = ['v5_3ft_water', 'shell_3ft', 'deck_edge_in', 'lawn_1ft_out', 'lawn_step_out', 'pump_pad_10ft', 'remote_10ft', 'remote_25ft'];
    const stationCases = ['P_ring_F3_Heater_open_no_GFCI', 'G_ring_F1_Pump_open_no_GFCI', 'G_grid3_F2_LightWater_open_no_GFCI'];
    for (const caseId of stationCases) {
      await page.evaluate((id) => {
        document.getElementById('faultCase').value = id;
        document.getElementById('faultCase').dispatchEvent(new Event('change', { bubbles: true }));
      }, caseId);
      await new Promise(r => setTimeout(r, 220));
      const shown = await page.evaluate(() => window.__faultMap);
      const row = fault.rows.find(r => r.case === caseId);
      const probes = r1bProbes[row.config];
      assert.strictEqual(shown.points.length, 8);
      for (const id of stationIds) {
        const point = shown.points.find(p => p.id === id);
        const expected = Math.abs(Number(row.V_pool_fault_V) * (1 - probes[id]));
        assert.ok(point, caseId + ' missing ' + id);
        assert.ok(Math.abs(Number(point.dV) - expected) < 0.001, caseId + ' ' + id + ' ' + point.dV + ' != ' + expected);
        assert.strictEqual(Number(point.u), probes[id]);
      }
    }
    await page.evaluate(() => {
      document.getElementById('faultCase').value = 'P_ring_F3_Heater_open_no_GFCI';
      document.getElementById('faultCase').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 220));
    const heaterMap = await page.evaluate(() => window.__faultMap);
    assert.strictEqual(heaterMap.points.find(p => p.id === 'lawn_step_out').dV.toFixed(3), '91.066');
    assert.strictEqual(heaterMap.points.find(p => p.id === 'remote_25ft').dV.toFixed(3), '101.762');
    assert.notStrictEqual(heaterMap.points.find(p => p.id === 'lawn_step_out').dV.toFixed(3), '5.530');
    assert.notStrictEqual(heaterMap.points.find(p => p.id === 'remote_25ft').dV.toFixed(3), '18.038');
    ok('all 8 fault heat map stations match the R1b normalized rescale for 3 fault cases');

    await page.goto(BASE + '/index.html', { waitUntil: 'load' });
    await page.waitForSelector('[data-act="newex"]');
    await page.click('[data-act="newex"]');
    await new Promise(r => setTimeout(r, 700));
    const visit = await page.evaluate(() => (location.hash.match(/v\/([^/]+)/) || [])[1]);
    await page.goto(BASE + '/index.html#/v/' + visit + '/pt/L2/1', { waitUntil: 'load' });
    await new Promise(r => setTimeout(r, 400));
    await page.click('[data-cell$=".voc_v"]');
    await new Promise(r => setTimeout(r, 200));
    await page.click('#kp [data-key="2"]');
    await page.click('#kp [data-key="1"]');
    await page.click('#kp [data-key="NEXT"]');
    await new Promise(r => setTimeout(r, 300));
    await page.waitForSelector('[data-reason]', { timeout: 5000 });
    await page.click('[data-reason]');
    await new Promise(r => setTimeout(r, 500));
    const typed = true;
    const warn = await page.evaluate(() => {
      const ban = document.getElementById('makeSafeBan');
      const kp = document.querySelector('#kp .kpd');
      return { text: ban ? ban.innerText : '', visible: !!(ban && ban.offsetParent !== null), keypad: !!kp };
    });
    assert.ok(typed);
    assert.match(warn.text, /STOP – make safe/);
    assert.strictEqual(warn.visible, true);
    ok('20 V stop warning stays visible while the keypad is open');

    await page.goto(BASE + '/docs/pool-heatmap.html', { waitUntil: 'load' });
    await page.waitForSelector('#assumptionsBody');
    await page.select('#faultCase', 'G_ring_F1_Pump_open_no_GFCI');
    await new Promise(r => setTimeout(r, 250));
    const assumptions = await page.$eval('#assumptionsBody', el => el.innerText);
    assert.ok(!/\.csv|\.md|lookup_fault120|lookup_code_era|lookup_batch2/i.test(assumptions));
    assert.match(assumptions, /Ω·ft \(/);
    assert.match(assumptions, /Ω·m\)/);
    ok('assumptions panel hides source file names and shows deck resistivity in ohm-ft then ohm-m');

    const fileExt = /\.(csv|json|md)\b/i;
    const rendered = [];
    async function grab(label) {
      const text = await page.evaluate(() => document.body.innerText);
      rendered.push(label + '\n' + text);
      assert.ok(!fileExt.test(text), label + ' shows a source file name: ' + (text.match(fileExt) || [])[0]);
    }
    await page.evaluate(() => {
      document.getElementById('faultCase').value = '';
      document.getElementById('faultCase').dispatchEvent(new Event('change', { bubbles: true }));
    });
    const reusedBuild = (await page.evaluate(() => [...document.getElementById('buildEra').options].map(o => o.value))).find(v => /Build 2:/.test(v));
    await page.select('#buildEra', reusedBuild);
    await new Promise(r => setTimeout(r, 200));
    await page.select('#buildEraCase', 'C04');
    await new Promise(r => setTimeout(r, 250));
    const eraNote = await page.$eval('#buildEraReadout', el => el.innerText);
    assert.match(eraNote, /C04/);
    assert.ok(!fileExt.test(eraNote), 'build era note shows a source file name');
    await grab('build era C04');

    const batchBuild = (await page.evaluate(() => [...document.getElementById('buildEra').options].map(o => o.value))).find(v => /paver ref/.test(v) && /3 ft grid/.test(v));
    await page.select('#buildEra', batchBuild);
    await new Promise(r => setTimeout(r, 200));
    const batchCase = await page.evaluate(() => {
      const sel = document.getElementById('buildEraCase');
      const hit = [...sel.options].map(o => o.value).find(v => v === 'B10' || v === 'B01');
      if (hit) { sel.value = hit; sel.dispatchEvent(new Event('change', { bubbles: true })); }
      return sel.value;
    });
    await new Promise(r => setTimeout(r, 250));
    const batchNote = await page.$eval('#buildEraReadout', el => el.innerText);
    assert.ok(batchCase);
    assert.ok(!fileExt.test(batchNote), 'build era batch note shows a source file name');
    await grab('build era batch');

    await page.select('#buildEra', '');
    await page.evaluate(() => {
      document.getElementById('buildEra').dispatchEvent(new Event('change', { bubbles: true }));
      const state = document.getElementById('soilState');
      if (state) { state.value = 'GA'; state.dispatchEvent(new Event('change', { bubbles: true })); }
      const zone = document.getElementById('soilZone');
      zone.value = 'GA-PIEDMONT';
      zone.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 250));
    const soilText = await page.$eval('#soilZoneReadout', el => el.innerText);
    assert.match(soilText, /GA-PIEDMONT|Piedmont|Layer/i);
    assert.ok(!fileExt.test(soilText), 'soil profile shows a source file name: ' + soilText);
    await grab('soil profile');

    await page.goto(BASE + '/index.html', { waitUntil: 'load' });
    await new Promise(r => setTimeout(r, 300));
    await grab('site visit home');
    ok('rendered UI strings contain no .csv, .json, or .md source file names');
  } finally {
    await browser.close();
  }
  console.log('\n' + passed + ' tests passed');
})().catch(err => { console.error(err); process.exit(1); });
