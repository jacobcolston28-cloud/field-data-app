/* Regression checks for 0.1.12-draft. DRAFT.
   Run: NODE_PATH=/tmp/fda-verify/node_modules node tests/release-012.test.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');

const BASE = process.env.HEATMAP_BASE || 'http://127.0.0.1:8765';
let passed = 0;
function ok(name) { passed++; console.log('ok  ' + name); }

function warm(rgb) {
  return rgb[0] > rgb[2] + 30 && rgb[0] >= 160;
}

(async () => {
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  assert.match(sw, /fd-shell-0\.1\.12-draft-b2/);
  assert.match(sw, /cache:\s*['"]reload['"]/);
  assert.match(sw, /new Request\(/);
  ok('service worker reloads the shell and uses the 0.1.12 cache');

  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 1100 });
    await page.goto(BASE + '/docs/pool-heatmap.html', { waitUntil: 'load', timeout: 60000 });
    await page.waitForSelector('#buildEra');
    await new Promise(r => setTimeout(r, 350));

    await page.evaluate(() => {
      const set = (name, value) => {
        const el = document.querySelector('input[name="' + name + '"][value="' + value + '"]');
        el.checked = true;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      set('pool', 'P');
      set('bond', 'ring');
      set('deck', 'concrete');
    });
    await new Promise(r => setTimeout(r, 350));
    const normal = await page.evaluate(() => {
      const ctx = document.getElementById('top').getContext('2d');
      const x = 21.8, y = 0;
      const dv = Math.abs(current.Vwater - fieldAt(x, y));
      const px = Math.round(sx(x)), py = Math.round(sy(y));
      return {
        meter: document.getElementById('kpis').getAttribute('data-meter'),
        kase: document.getElementById('kpis').getAttribute('data-case'),
        status: document.getElementById('kpis').innerText,
        dv: dv,
        rgb: [...ctx.getImageData(px, py, 1, 1).data],
        footer: (document.getElementById('ver') || {}).textContent || '',
      };
    });
    assert.strictEqual(normal.kase, 'C03');
    assert.strictEqual(Number(normal.meter), 1.049);
    assert.match(normal.status, /Above 1 V/);
    assert.ok(normal.dv > 1, 'C03 deck sample should be above 1 V, got ' + normal.dv);
    assert.ok(warm(normal.rgb), 'C03 deck above 1 V should be warm, got ' + normal.rgb.join(','));
    assert.match(normal.footer, /0\.1\.12-draft/);
    ok('C03 normal map stays at 1.049 V and colors the above-1 V deck warm');

    const currentRule = await page.evaluate(() => {
      const hot = window.__heatPaint(0.2, 4.1);
      const cool = window.__heatPaint(0.4, 3.9);
      return { hot: hot, cool: cool };
    });
    assert.ok(currentRule.hot && currentRule.cool, 'heat painter missing');
    assert.ok(['yellow', 'orange', 'red', 'stop'].indexOf(currentRule.hot.band) >= 0, '4.1 mA should be yellow or hotter, got ' + currentRule.hot.band);
    assert.ok(currentRule.hot.rgb[0] >= 200 && currentRule.hot.rgb[1] >= 120, '4.1 mA color should be yellow or hotter, got ' + currentRule.hot.rgb.join(','));
    assert.strictEqual(currentRule.cool.band, 'cool');
    assert.ok(currentRule.cool.rgb[2] > currentRule.cool.rgb[0], '3.9 mA at 0.4 V should be cool, got ' + currentRule.cool.rgb.join(','));
    ok('4.1 mA is yellow or hotter and 3.9 mA at 0.4 V stays cool');

    const build3 = (await page.evaluate(() => [...document.getElementById('buildEra').options].map(o => o.value)))
      .find(v => /Build 3: #8 ring under paved concrete/.test(v));
    await page.select('#buildEra', build3);
    await new Promise(r => setTimeout(r, 350));
    const era = await page.evaluate(() => ({
      kase: document.getElementById('buildEraCase').value,
      label: document.getElementById('buildEraCase').selectedOptions[0].textContent,
      meter: document.getElementById('kpis').getAttribute('data-meter'),
      status: document.getElementById('kpis').innerText,
      readout: document.getElementById('buildEraReadout').innerText,
    }));
    assert.strictEqual(era.kase, 'C03');
    assert.strictEqual(Number(era.meter), 1.049);
    assert.match(era.status, /Above 1 V/);
    assert.match(era.label, /polymer/i);
    assert.ok(!/^C03$/.test(era.label.trim()));
    assert.match(era.readout, /polymer/i);
    ok('Build 3 keeps the polymer ring case at 1.049 V with the above-1 V warning');

    await page.evaluate(() => {
      const el = document.querySelector('input[name="pool"][value="G"]');
      el.checked = true;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 350));
    const switched = await page.evaluate(() => ({
      kase: document.getElementById('buildEraCase').value,
      label: document.getElementById('buildEraCase').selectedOptions[0].textContent,
      meter: document.getElementById('kpis').getAttribute('data-meter'),
    }));
    assert.strictEqual(switched.kase, 'C01');
    assert.strictEqual(Number(switched.meter), 0.471);
    assert.match(switched.label, /gunite/i);
    ok('changing the pool while Build 3 is selected switches the era case');

    await page.select('#buildEra', '');
    await page.evaluate(() => {
      document.getElementById('buildEra').dispatchEvent(new Event('change', { bubbles: true }));
      const set = (name, value) => {
        const el = document.querySelector('input[name="' + name + '"][value="' + value + '"]');
        el.checked = true;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      set('pool', 'P');
      set('bond', 'ring');
      set('deck', 'concrete');
      document.getElementById('faultCase').value = 'P_ring_F3_Heater_open_no_GFCI';
      document.getElementById('faultCase').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 400));
    const fault = await page.evaluate(() => {
      const ctx = document.getElementById('top').getContext('2d');
      const map = window.__faultMap;
      const deck = map.points.find(p => p.id === 'v5_3ft_water');
      const lawn = map.points.find(p => p.id === 'lawn_step_out');
      const remote = map.points.find(p => p.id === 'remote_25ft');
      const px = Math.round(sx(0));
      const py = Math.round(sy(11 + 1.6));
      const warn = document.getElementById('waterDeckWarn');
      return {
        deck: deck.dV,
        lawn: lawn.dV,
        remote: remote.dV,
        rgb: [...ctx.getImageData(px, py, 1, 1).data],
        warn: warn ? warn.innerText : '',
        warnVisible: !!(warn && warn.offsetParent !== null && warn.innerText),
        deckMA: deck.mA,
        legend: window.__faultLegend || '',
      };
    });
    assert.strictEqual(Number(fault.deck).toFixed(3), '31.935');
    assert.strictEqual(Number(fault.lawn).toFixed(3), '91.066');
    assert.strictEqual(Number(fault.remote).toFixed(3), '101.762');
    assert.ok(fault.rgb[0] < 230 || fault.rgb[1] < 220, 'fault deck band should be filled, got ' + fault.rgb.join(','));
    assert.ok(fault.rgb[0] > fault.rgb[2] + 20, '31.935 V deck should be red, got ' + fault.rgb.join(','));
    assert.ok(fault.rgb[0] < 200, 'above 20 V should use the darker stop red, got ' + fault.rgb.join(','));
    assert.match(fault.warn, /water-to-deck/i);
    assert.match(fault.warn, /above 1 V/i);
    assert.strictEqual(fault.warnVisible, true);
    assert.ok(Number(fault.deckMA) > 4, 'fault deck station should show body current');
    assert.match(String(fault.legend), /4 mA/);
    ok('polymer heater fault map fills warm bands and warns above 1 V');

    await page.goto(BASE + '/index.html', { waitUntil: 'load' });
    await page.waitForSelector('#ver');
    const footer = await page.$eval('#ver', el => el.textContent);
    assert.match(footer, /0\.1\.12-draft/);
    ok('site visit footer shows 0.1.12-draft');

    await page.goto(BASE + '/docs/pool-heatmap.html', { waitUntil: 'load', timeout: 60000 });
    await page.waitForSelector('#secTag');
    await new Promise(r => setTimeout(r, 300));
    const pools = [
      { value: 'G', label: 'Gunite / Shotcrete', shell: 'Conductive shell' },
      { value: 'S', label: 'Steel-Wall Vinyl Liner', shell: 'Conductive shell' },
      { value: 'P', label: 'Polymer-Wall Vinyl Liner', shell: 'Insulating shell' },
      { value: 'F', label: 'Fiberglass', shell: 'Insulating shell' },
    ];
    for (const pool of pools) {
      await page.evaluate((value) => {
        document.getElementById('faultCase').value = '';
        document.getElementById('faultCase').dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('buildEra').value = '';
        document.getElementById('buildEra').dispatchEvent(new Event('change', { bubbles: true }));
        const el = document.querySelector('input[name="pool"][value="' + value + '"]');
        el.checked = true;
        el.dispatchEvent(new Event('change', { bubbles: true }));
        const bond = document.querySelector('input[name="bond"][value="ring"]');
        bond.checked = true;
        bond.dispatchEvent(new Event('change', { bubbles: true }));
        const deck = document.querySelector('input[name="deck"][value="concrete"]');
        deck.checked = true;
        deck.dispatchEvent(new Event('change', { bubbles: true }));
      }, pool.value);
      await new Promise(r => setTimeout(r, 280));
      const cut = await page.evaluate(() => ({
        tag: document.getElementById('secTag').textContent,
        pool: window.__sectionPool || null,
        shell: window.__sectionShell || '',
      }));
      assert.match(cut.tag, new RegExp(pool.label));
      assert.strictEqual(cut.shell, pool.shell);
      assert.strictEqual(cut.pool, pool.value);
    }
    ok('cutaway label and shell follow all 4 pool types');

    await page.evaluate(() => {
      const set = (name, value) => {
        const el = document.querySelector('input[name="' + name + '"][value="' + value + '"]');
        el.checked = true;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      set('pool', 'P');
      set('bond', 'ring');
      set('deck', 'concrete');
      document.getElementById('faultCase').value = 'P_ring_F3_Heater_open_no_GFCI';
      document.getElementById('faultCase').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 350));
    const legend = await page.evaluate(() => {
      const canvas = document.getElementById('top');
      const ctx = canvas.getContext('2d');
      const box = window.__faultStationBox;
      const bar = window.__faultLegendBox;
      const sample = (x, y) => [...ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data];
      return {
        tag: document.getElementById('secTag').textContent,
        shell: window.__sectionShell || '',
        box: box,
        bar: bar,
        stationBg: box ? sample(box.x + 4, box.y + 4) : null,
        legendBg: bar ? sample(bar.x + 4, bar.y + 4) : null,
        overlap: !!(box && bar && box.y + box.h > bar.y && box.x < bar.x + bar.w && box.x + box.w > bar.x),
      };
    });
    assert.match(legend.tag, /Polymer-Wall Vinyl Liner/);
    assert.strictEqual(legend.shell, 'Insulating shell');
    assert.ok(legend.box && legend.stationBg, 'fault station list has no background box');
    assert.ok(legend.stationBg[0] > 245 && legend.stationBg[1] > 245 && legend.stationBg[2] > 245, 'station list background should be white, got ' + legend.stationBg.join(','));
    assert.ok(legend.bar && legend.legendBg, 'fault color legend has no background box');
    assert.strictEqual(legend.overlap, false);
    ok('fault station list sits on a white panel and does not cover the color legend');
  } finally {
    await browser.close();
  }
  console.log('\n' + passed + ' tests passed');
})().catch(err => { console.error(err); process.exit(1); });
