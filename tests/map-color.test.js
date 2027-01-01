/* Normal-mode heat map colors use absolute water-to-surface voltage. DRAFT.
   Run: NODE_PATH=/tmp/fda-verify/node_modules node tests/map-color.test.js */
'use strict';
const assert = require('assert');
const puppeteer = require('puppeteer-core');

const BASE = process.env.HEATMAP_BASE || 'http://127.0.0.1:8765';
let passed = 0;
function ok(name) { passed++; console.log('ok  ' + name); }

function hotBand(rgb) {
  const r = rgb[0], g = rgb[1], b = rgb[2];
  if (r > 180 && g > 140 && b < 80) return 'amber';
  if (r > 200 && g > 160 && b < 60) return 'yellow';
  if (r > 180 && g < 90 && b < 90) return 'red';
  if (r > 90 && r < 160 && g < 50 && b < 50) return 'darkred';
  return 'cool';
}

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
    await page.waitForSelector('#top');
    await new Promise(r => setTimeout(r, 400));

    async function show(opts) {
      await page.evaluate((opts) => {
        const set = (name, value) => { const el = document.querySelector('input[name="' + name + '"][value="' + value + '"]'); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); };
        set('pool', opts.pool || 'G');
        set('bond', 'ring');
        set('deck', opts.deck || 'concrete');
        set('water', 'fresh');
        set('scn', 'ISO');
        document.getElementById('rail').checked = false;
        document.getElementById('soilState').value = 'GA';
        document.getElementById('soilState').dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('soilZone').value = opts.zone || 'GA-PIEDMONT';
        document.getElementById('soilZone').dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('soilSeason').value = 'normal';
        document.getElementById('soilSeason').dispatchEvent(new Event('change', { bubbles: true }));
        if (opts.deck) set('deck', opts.deck);
      }, opts);
      await new Promise(r => setTimeout(r, 350));
    }

    async function scan() {
      return page.evaluate(() => {
        const off = field && field.off;
        const ctx = off.getContext('2d');
        const img = ctx.getImageData(0, 0, off.width, off.height).data;
        const bands = {};
        let maxV = 0;
        for (let i = 0; i < field.darr.length; i++) if (field.darr[i] > maxV) maxV = field.darr[i];
        for (let i = 0; i < img.length; i += 4) {
          const rgb = [img[i], img[i + 1], img[i + 2]];
          let band = 'cool';
          if (rgb[0] > 180 && rgb[1] > 140 && rgb[2] < 80) band = 'amber';
          else if (rgb[0] > 200 && rgb[1] > 150 && rgb[2] < 70) band = 'yellow';
          else if (rgb[0] > 160 && rgb[1] < 100 && rgb[2] < 100) band = 'red';
          bands[band] = (bands[band] || 0) + 1;
        }
        hover = { x: 21.5, y: 0 };
        updateProbe();
        const probe = window.__probeSample;
        const far = { x: 48, y: 0 };
        const farV = waterSurfaceDelta(current, far.x, far.y);
        const farMA = pointMilliamp(farV, activeTouchRow());
        return {
          kase: document.getElementById('kpis').getAttribute('data-case'),
          meter: Number(document.getElementById('kpis').getAttribute('data-meter')),
          bands: bands,
          maxV: maxV,
          probe: probe,
          probeText: document.getElementById('probe').textContent,
          farV: farV,
          farBand: heatPaint(farV, farMA).band,
          top: window.__topMap,
        };
      });
    }

    for (const spec of [
      { name: 'C18', zone: 'GA-COASTAL-PLAIN', deck: 'concrete', meter: 0.4532 },
      { name: 'C01', zone: 'GA-PIEDMONT', deck: 'concrete', meter: 0.471 },
      { name: 'C10', zone: 'GA-PIEDMONT', deck: 'paver', meter: 0.4758 },
    ]) {
      await show(spec);
      const got = await scan();
      assert.strictEqual(got.kase, spec.name);
      assert.ok(Math.abs(got.meter - spec.meter) < 1e-6, spec.name + ' meter');
      assert.ok(!got.bands.amber && !got.bands.yellow && !got.bands.red, spec.name + ' has a hot pixel: ' + JSON.stringify(got.bands));
      assert.ok(got.maxV <= 0.5 + 1e-6, spec.name + ' max delta ' + got.maxV);
      assert.ok(got.probe && Math.abs(got.probe.volts - spec.meter) / spec.meter < 0.01, spec.name + ' probe ' + (got.probe && got.probe.volts));
      assert.strictEqual(got.probe.band, 'cool');
      ok(spec.name + ' stays cool and the 3 ft probe matches the readout');
    }

    await show({ zone: 'GA-PIEDMONT', deck: 'concrete', pool: 'P' });
    const c03 = await scan();
    assert.strictEqual(c03.kase, 'C03');
    assert.ok(Math.abs(c03.meter - 1.049) < 1e-6);
    assert.ok(c03.probe && Math.abs(c03.probe.volts - 1.049) / 1.049 < 0.01, 'C03 probe ' + (c03.probe && c03.probe.volts));
    assert.strictEqual(c03.farBand, 'red');
    assert.ok(c03.farV > 1, 'C03 far field ' + c03.farV);
    ok('C03 far field is red and the 3 ft probe matches the readout');

    await show({ pool: 'S', deck: 'paver', zone: 'GA-PIEDMONT' });
    const steel = await page.evaluate(() => ({
      top: window.__topMap,
      tag: document.getElementById('secTag').textContent,
      cards: document.getElementById('kpis').innerText,
      banner: document.getElementById('steelBan').innerText,
    }));
    assert.strictEqual(steel.top.gray, true);
    assert.strictEqual(steel.top.steelRevision, true);
    assert.match(steel.tag, /under revision/);
    assert.match(steel.cards, /No valid steel-wall result yet/);
    assert.match(steel.banner, /Steel-wall results under revision/);
    ok('steel-wall map is grayed out under the revision hatch');
  } finally {
    await browser.close();
  }
  console.log('\n' + passed + ' tests passed');
})().catch(err => { console.error(err); process.exit(1); });
