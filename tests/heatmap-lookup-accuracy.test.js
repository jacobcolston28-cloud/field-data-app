/* Headless accuracy checks for lookup-driven heat map cards. DRAFT. */
'use strict';
const assert = require('assert');
const puppeteer = require('puppeteer-core');

const BASE = process.env.HEATMAP_BASE || 'http://127.0.0.1:8765';
let passed = 0;
function ok(name) { passed++; console.log('ok  ' + name); }

(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage();
    await page.goto(BASE + '/docs/pool-heatmap.html', { waitUntil: 'load', timeout: 60000 });
    await page.waitForSelector('#kpis');
    await new Promise(r => setTimeout(r, 300));

    async function setState(opts) {
      await page.evaluate((opts) => {
        const setRadio = (name, value) => {
          const el = document.querySelector('input[name="' + name + '"][value="' + value + '"]');
          if (el) { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); }
        };
        if (opts.pool) setRadio('pool', opts.pool);
        if (opts.bond) setRadio('bond', opts.bond);
        if (opts.deck) setRadio('deck', opts.deck);
        if (opts.water) setRadio('water', opts.water);
        setRadio('scn', 'ISO');
        document.getElementById('rail').checked = !!opts.rail;
        document.getElementById('rail').dispatchEvent(new Event('change', { bubbles: true }));
        if (opts.season) { document.getElementById('season').value = opts.season; document.getElementById('season').dispatchEvent(new Event('change', { bubbles: true })); }
        if (opts.soilSeason) { document.getElementById('soilSeason').value = opts.soilSeason; document.getElementById('soilSeason').dispatchEvent(new Event('change', { bubbles: true })); }
        if (opts.shunt) { document.getElementById('touchShunt').value = opts.shunt; document.getElementById('touchShunt').dispatchEvent(new Event('change', { bubbles: true })); }
        if (opts.cust != null) { document.getElementById('custKind').value = 'nev'; document.getElementById('cust').value = String(opts.cust); document.getElementById('cust').dispatchEvent(new Event('input', { bubbles: true })); }
        if (opts.state) { document.getElementById('soilState').value = opts.state; document.getElementById('soilState').dispatchEvent(new Event('change', { bubbles: true })); }
      }, opts);
      await new Promise(r => setTimeout(r, 80));
      return page.evaluate(() => ({
        kpis: document.getElementById('kpis').innerText,
        meter: document.getElementById('kpis').getAttribute('data-meter'),
        lookup: document.getElementById('touchReadout').innerText,
        zone: document.getElementById('soilZone').value,
        result: window.__lookupResult,
      }));
    }

    const c01 = await setState({ pool: 'G', bond: 'ring', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'normal', shunt: '20000', cust: 0 });
    assert.strictEqual(c01.result.case, 'C01');
    assert.strictEqual(Number(c01.meter), 0.471);
    assert.match(c01.kpis, /0\.471/);
    assert.match(c01.lookup, /0\.4471/);
    ok('C01 card matches lookup 0.471 V / 0.4471 mA');

    for (const shunt of ['20000', '500', '300', '200']) {
      const row = await setState({ pool: 'G', bond: 'ring', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'normal', shunt, cust: 0 });
      const field = { '20000': 'meter_20k_V', '500': 'meter_500ohm_V', '300': 'meter_300ohm_V', '200': 'meter_200ohm_V' }[shunt];
      assert.strictEqual(Number(row.meter), row.result.row[field]);
      assert.match(row.lookup, new RegExp(String(row.result.meter_V)));
    }
    ok('card/lookup parity across all 4 shunts');

    const scaled = await setState({ pool: 'G', bond: 'ring', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'normal', shunt: '20000', cust: 0.5 });
    const once = Math.round(0.471 * ((3.12 + 0.5) / 3.12) * 10000) / 10000;
    assert.strictEqual(scaled.result.meter_V, once);
    assert.ok(scaled.result.meter_V < 0.471 * Math.pow((3.12 + 0.5) / 3.12, 2) - 0.01);
    ok('NEV amplitude is scaled once');

    const c03 = await setState({ pool: 'P', bond: 'ring', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'normal', shunt: '20000', cust: 0 });
    assert.strictEqual(Number(c03.meter), 1.049);
    ok('C03 card shows 1.049 V');

    const c10 = await setState({ pool: 'G', bond: 'ring', deck: 'paver', water: 'fresh', season: 'typ', soilSeason: 'normal', shunt: '20000', cust: 0 });
    assert.strictEqual(Number(c10.meter), 0.4758);
    ok('C10 card shows 0.4758 V');

    const c06 = await setState({ pool: 'G', bond: 'wwm_bond', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'normal', shunt: '20000', cust: 0 });
    assert.match(c06.lookup, /0 V/);
    assert.match(c06.lookup, /below solver noise \(U\)/);
    assert.ok(!/NaN|undefined|above 1 mA/.test(c06.lookup));
    assert.ok(!/ma high/.test(await page.$eval('#touchReadout', el => el.innerHTML)));
    ok('C06 shows 0 V and below solver noise');

    const fiber = await setState({ pool: 'F', bond: 'ring', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'normal', shunt: '20000', cust: 0 });
    assert.match(fiber.kpis, /Not solved for this combination/);
    assert.match(fiber.lookup, /Not solved for this combination/);
    ok('fiberglass shows not solved');

    const wet = await setState({ pool: 'G', bond: 'ring', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'wet', shunt: '20000', cust: 0, state: 'GA' });
    assert.strictEqual(wet.result.case, 'C11');
    assert.strictEqual(wet.result.row.meter_20k_V, 0.4046);
    ok('wet Piedmont switches to C11');

    const al = await setState({ pool: 'G', bond: 'ring', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'normal', shunt: '20000', cust: 0, state: 'AL' });
    assert.strictEqual(al.zone, '');
    assert.match(al.lookup, /Not solved for this combination/);
    ok('Alabama blank zone shows not solved');

    console.log('\n' + passed + ' tests passed');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err && err.stack || err); process.exit(1); });
