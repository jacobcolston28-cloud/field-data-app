/* Regression checks for solved-case matching and reference fallbacks. DRAFT.
   Run: NODE_PATH=/tmp/fda-verify/node_modules node tests/not-solved.test.js */
'use strict';
const assert = require('assert');
const puppeteer = require('puppeteer-core');
const C = require('../core.js');
const R = require('../ring-placement.js');
const lib = require('../soil-library.js');

const BASE = process.env.HEATMAP_BASE || 'http://127.0.0.1:8765';
let passed = 0;
function ok(name) { passed++; console.log('ok  ' + name); }
function base(extra) {
  return Object.assign({
    pool: 'G', bond: 'ring', deck: 'concrete', water: 'fresh', scn: 'ISO', season: 'typ',
    soilSeason: 'normal', soilZone: 'GA-PIEDMONT', soilVariant: '3-layer', soilClay: 2.5, soilRock: 25,
    ringPlacement: 'as-modeled', touchPoint: 'v5_point_3ft_from_water', touchPath: 'water_to_deck_hand_on_deck',
    shunt: '20000', ref: 98, nb: 28, cust: 0, custKind: 'nev',
  }, extra || {});
}

const zones = ['GA-BLUE-RIDGE', 'GA-COASTAL-PLAIN', 'MI-SAGINAW-VALLEY', 'CA-SACRAMENTO-VALLEY', 'GA-PIEDMONT'];
for (const zone of zones) {
  const choice = C.soilHeatmapChoice(lib, { zone_id: zone, season: 'normal' }, null);
  assert.strictEqual(choice.season, 'typ', zone + ' normal season');
}
assert.strictEqual(R.mapCase(base({ pool: 'G', soilZone: 'GA-COASTAL-PLAIN', soilSeason: 'normal' })).case, 'C18');
assert.strictEqual(R.mapCase(base({ pool: 'P', soilZone: 'GA-BLUE-RIDGE', soilSeason: 'normal' })).case, 'C17');
assert.strictEqual(R.mapCase(base({ pool: 'G', soilZone: 'MI-SAGINAW-VALLEY', soilSeason: 'normal' })).case, 'C19');
assert.strictEqual(R.mapCase(base({ pool: 'G', soilZone: 'CA-SACRAMENTO-VALLEY', soilSeason: 'normal' })).case, 'C20');
ok('Normal season maps to typical for all five modeled zones');

const snapped = R.mapCase(base({ pool: 'P', ref: 100 }));
assert.strictEqual(snapped.case, 'C03');
assert.match(snapped.refNote, /98 ft/);
const steelPaver = R.mapCase(base({ pool: 'S', deck: 'paver' }));
assert.strictEqual(steelPaver.status, 'steel_revision');
assert.notStrictEqual(steelPaver.case, 'C02');
assert.match(steelPaver.note, /No valid steel-wall result yet/);
const fiber = R.mapCase(base({ pool: 'F', deck: 'concrete' }));
assert.strictEqual(fiber.case, 'C03');
assert.strictEqual(fiber.status, 'reference');
const fiberPaver = R.mapCase(base({ pool: 'F', deck: 'paver' }));
assert.strictEqual(fiberPaver.case, 'B03');
const brokenPaver = R.mapCase(base({ bond: 'paver3', deck: 'paver', brokenRing: true }));
assert.notStrictEqual(brokenPaver.case, 'B10');
assert.ok(brokenPaver.status === 'reference' || brokenPaver.case === 'B09' || brokenPaver.case === 'C07');
ok('reference fallback covers steel pavers, fiberglass, and a broken paver grid');

let bare = 0;
const pools = ['G', 'S', 'P', 'F'];
const bonds = ['ring', 'grid3', 'paver3', 'wwm_bond', 'wwm_unb'];
const decks = ['concrete', 'paver'];
for (const pool of pools) for (const bond of bonds) for (const deck of decks) {
  const hit = R.mapCase(base({ pool, bond, deck }));
  if (!hit || hit.status === 'not_solved' || (!hit.row && hit.status !== 'steel_revision')) bare++;
}
assert.strictEqual(bare, 0);
ok('no bare Not solved remains in the pool, bond, and deck combinations');

(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 1100 });
    await page.goto(BASE + '/docs/pool-heatmap.html', { waitUntil: 'load', timeout: 60000 });
    await page.evaluate(() => { try { localStorage.removeItem('fieldDataApp.heatmapHandoff'); } catch (e) {} });
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#touchPoint');
    await new Promise(r => setTimeout(r, 300));
    await page.evaluate(() => {
      const set = (name, value) => { const el = document.querySelector('input[name="' + name + '"][value="' + value + '"]'); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); };
      set('pool', 'G'); set('bond', 'ring'); set('deck', 'concrete');
    });
    await new Promise(r => setTimeout(r, 250));
    const points = await page.evaluate(() => [...document.getElementById('touchPoint').options].map(o => o.value));
    assert.ok(points.indexOf('unbonded_ladder') < 0);
    assert.ok(points.indexOf('v5_point_3ft_from_water') >= 0);
    const c01Points = R.rows.filter(r => r.case === 'C01').map(r => r.point);
    points.forEach(p => assert.ok(c01Points.indexOf(p) >= 0, 'unexpected point ' + p));
    ok('touch point selector lists only the current case points');

    await page.evaluate(() => {
      document.getElementById('soilState').value = 'GA';
      document.getElementById('soilState').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('soilZone').value = 'GA-COASTAL-PLAIN';
      document.getElementById('soilZone').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('soilSeason').value = 'normal';
      document.getElementById('soilSeason').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 300));
    const coastal = await page.evaluate(() => ({
      season: document.getElementById('season').value,
      kase: document.getElementById('kpis').getAttribute('data-case'),
      text: document.getElementById('kpis').innerText + document.getElementById('touchReadout').innerText,
    }));
    assert.strictEqual(coastal.season, 'typ');
    assert.strictEqual(coastal.kase, 'C18');
    assert.ok(!/Not solved for this combination/.test(coastal.text));
    ok('GA Coastal Plain normal stays on the solved C18 case');

    await page.goto(BASE + '/index.html', { waitUntil: 'load' });
    await page.evaluate(() => { try { localStorage.removeItem('fieldDataApp.heatmapHandoff'); } catch (e) {} });
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('[data-act="newex"]');
    await page.click('[data-act="newex"]');
    await new Promise(r => setTimeout(r, 800));
    await page.goto(BASE + '/docs/pool-heatmap.html', { waitUntil: 'load' });
    await page.waitForSelector('#kpis');
    await new Promise(r => setTimeout(r, 700));
    const hand = await page.evaluate(() => ({
      scn: document.querySelector('input[name=scn]:checked').value,
      ref: document.getElementById('ref').value,
      text: document.getElementById('kpis').innerText + '\n' + (document.getElementById('referenceBan') || {}).innerText + '\n' + (document.getElementById('refSnapNote') || {}).innerText,
      kase: document.getElementById('kpis').getAttribute('data-case'),
    }));
    assert.strictEqual(hand.scn, 'ISO');
    assert.strictEqual(String(hand.ref), '98');
    assert.ok(hand.kase, 'practice visit handoff should open a solved or reference case');
    assert.ok(!/Not solved for this combination/.test(hand.text));
    assert.match(hand.text, /98 ft|snapped|separate|reference case/);
    ok('practice visit handoff keeps measurements separate and opens a solved case');

    await page.goto(BASE + '/docs/pool-heatmap.html', { waitUntil: 'load' });
    await page.evaluate(() => { try { localStorage.removeItem('fieldDataApp.heatmapHandoff'); } catch (e) {} });
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#steelBan');
    await page.evaluate(() => {
      const set = (name, value) => { const el = document.querySelector('input[name="' + name + '"][value="' + value + '"]'); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); };
      set('pool', 'S'); set('bond', 'ring'); set('deck', 'paver'); set('water', 'fresh');
    });
    await new Promise(r => setTimeout(r, 300));
    const steelUi = await page.evaluate(() => ({
      banner: document.getElementById('steelBan').innerText,
      hidden: document.getElementById('steelBan').hidden,
      cards: document.getElementById('kpis').innerText,
      kase: document.getElementById('kpis').getAttribute('data-case'),
      top: window.__topMap,
      result: window.__lookupResult,
    }));
    assert.strictEqual(steelUi.hidden, false);
    assert.match(steelUi.banner, /Steel-wall results under revision - steel wall being re-modeled as bonded metal; values shown are not valid for decisions\./);
    assert.match(steelUi.cards, /No valid steel-wall result yet/);
    assert.ok(!steelUi.kase || steelUi.kase !== 'C02');
    assert.ok(!steelUi.result || steelUi.result.case !== 'C02');
    assert.strictEqual(steelUi.top.reference, true);
    assert.strictEqual(steelUi.top.steelRevision, true);
    await page.evaluate(() => {
      const set = (name, value) => { const el = document.querySelector('input[name="' + name + '"][value="' + value + '"]'); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); };
      set('deck', 'concrete');
      const era = document.getElementById('buildEra');
      if (era && era.options.length > 1) { era.selectedIndex = 1; era.dispatchEvent(new Event('change', { bubbles: true })); }
    });
    await new Promise(r => setTimeout(r, 300));
    const steelEra = await page.evaluate(() => ({
      banner: document.getElementById('steelBan').innerText,
      cards: document.getElementById('kpis').innerText,
      top: window.__topMap,
    }));
    assert.match(steelEra.banner, /Steel-wall results under revision/);
    assert.match(steelEra.cards, /No valid steel-wall result yet/);
    assert.ok(!/0\.4892|C02/.test(steelEra.cards));
    assert.strictEqual(steelEra.top.steelRevision, true);
    ok('steel-wall selection shows the revision banner and does not fall back to C02');
  } finally {
    await browser.close();
  }
  console.log('\n' + passed + ' tests passed');
})().catch(err => { console.error(err); process.exit(1); });
