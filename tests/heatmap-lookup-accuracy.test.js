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
        document.getElementById('season').value = opts.season || 'typ';
        document.getElementById('season').dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('soilSeason').value = opts.soilSeason || 'normal';
        document.getElementById('soilSeason').dispatchEvent(new Event('change', { bubbles: true }));
        if (opts.shunt) { document.getElementById('touchShunt').value = opts.shunt; document.getElementById('touchShunt').dispatchEvent(new Event('change', { bubbles: true })); }
        if (opts.cust != null) { document.getElementById('custKind').value = 'nev'; document.getElementById('cust').value = String(opts.cust); document.getElementById('cust').dispatchEvent(new Event('input', { bubbles: true })); }
        if (opts.state) {
          document.getElementById('soilState').value = opts.state;
          document.getElementById('soilState').dispatchEvent(new Event('change', { bubbles: true }));
          if (opts.state === 'GA') {
            document.getElementById('soilZone').value = 'GA-PIEDMONT';
            document.getElementById('soilZone').dispatchEvent(new Event('change', { bubbles: true }));
          }
        }
        if (opts.deck) setRadio('deck', opts.deck);
      }, opts);
      await new Promise(r => setTimeout(r, 160));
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
    assert.match(c01.lookup, /0\.4299/);
    ok('C01 card matches lookup 0.471 V / 0.4299 mA');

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
    assert.match(fiber.kpis + fiber.lookup, /Not solved for these exact conditions - showing reference case/);
    assert.match(fiber.lookup, /reference, not a result/);
    assert.strictEqual(fiber.result.case, 'C03');
    ok('fiberglass shows the polymer concrete reference case');

    const wet = await setState({ pool: 'G', bond: 'ring', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'wet', shunt: '20000', cust: 0, state: 'GA' });
    assert.strictEqual(wet.result.case, 'C11');
    assert.strictEqual(wet.result.row.meter_20k_V, 0.4046);
    ok('wet Piedmont switches to C11');

    const al = await setState({ pool: 'G', bond: 'ring', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'normal', shunt: '20000', cust: 0, state: 'AL' });
    assert.strictEqual(al.zone, '');
    assert.match(al.lookup, /Not solved for these exact conditions - showing reference case/);
    assert.ok(al.result && al.result.row);
    ok('Alabama blank zone shows a reference case');

    const fiberMap = await setState({ pool: 'F', bond: 'ring', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'normal', shunt: '20000', cust: 0, state: 'GA' });
    const fiberCanvas = await page.evaluate(() => ({ top: window.__topMap, lines: window.__sectionLines, probe: document.getElementById('probe').textContent }));
    assert.strictEqual(fiberCanvas.top.solved, true);
    assert.strictEqual(fiberCanvas.top.reference, true);
    assert.ok(!/NaN/.test(JSON.stringify(fiberCanvas)));
    ok('fiberglass canvas shows the reference case and no NaN');

    const c06map = await setState({ pool: 'G', bond: 'wwm_bond', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'normal', shunt: '20000', cust: 0 });
    const c06canvas = await page.evaluate(() => ({ top: window.__topMap, lines: window.__sectionLines, section: window.__sectionTouch }));
    assert.strictEqual(c06canvas.top.belowNoise, true);
    assert.strictEqual(c06canvas.top.touch, 0);
    assert.match(JSON.stringify(c06canvas), /below solver noise \(U\)/);
    assert.ok(!/NaN/.test(JSON.stringify(c06canvas)));
    ok('C06 canvases show 0 V below solver noise');

    await setState({ pool: 'G', bond: 'ring', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'normal', rail: true, shunt: '20000', cust: 0, state: 'GA' });
    const railCanvas = await page.evaluate(() => window.__sectionTouch);
    assert.match(railCanvas, /0\.2731/);
    ok('C08 rail section uses lookup 0.2731 V');

    await setState({ pool: 'P', bond: 'ring', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'normal', rail: true, shunt: '20000', cust: 0 });
    assert.match(await page.evaluate(() => window.__sectionTouch), /0\.556/);
    ok('C09 rail section uses lookup 0.556 V');

    await page.evaluate(() => {
      document.querySelector('input[name=pool][value=G]').checked = true;
      document.querySelector('input[name=pool][value=G]').dispatchEvent(new Event('change', { bubbles: true }));
      document.querySelector('input[name=deck][value=concrete]').checked = true;
      document.querySelector('input[name=deck][value=concrete]').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('rail').checked = false;
      document.getElementById('rail').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('fracturedRock').checked = true;
      document.getElementById('fracturedRock').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 80));
    await page.evaluate(() => {
      document.getElementById('rail').checked = true;
      document.getElementById('rail').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 80));
    assert.match(await page.evaluate(() => window.__sectionTouch), /0\.227/);
    ok('C14 rail section uses lookup 0.227 V');

    await page.evaluate(() => {
      document.getElementById('rail').checked = false;
      document.getElementById('fracturedRock').checked = false;
      document.getElementById('rail').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('fracturedRock').dispatchEvent(new Event('change', { bubbles: true }));
    });
    const c03water = await setState({ pool: 'P', bond: 'ring', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'normal', rail: false, shunt: '20000', cust: 0 });
    const waterLabel = await page.evaluate(() => window.__topMap.waterLabel);
    assert.strictEqual(Number(c03water.meter), 1.049);
    assert.match(waterLabel, /illustrative field shape only, not a result/);
    ok('C03 water label is not rescaled to the touch value');

    await setState({ pool: 'G', bond: 'ring', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'normal', shunt: '20000', cust: 0 });
    const probe = await page.evaluate(() => {
      const canvas = document.getElementById('top');
      const rect = canvas.getBoundingClientRect();
      canvas.dispatchEvent(new MouseEvent('mousemove', { clientX: rect.left + rect.width * 0.55, clientY: rect.top + rect.height * 0.42, bubbles: true }));
      return document.getElementById('probe').innerText;
    });
    const sagLine = await page.evaluate(() => (window.__sectionLines || []).join(' '));
    assert.match(sagLine, /18\.2% sag/);
    assert.ok(!/NaN/.test(sagLine));
    ok('C01 section sag uses lookup 18.2%');

    await page.evaluate(() => {
      document.getElementById('touchPoint').value = 'shell_point_3ft_from_shell';
      document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 80));
    await page.evaluate(() => {
      document.getElementById('soilState').value = 'MI';
      document.getElementById('soilState').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 80));
    await page.click('#reset');
    await new Promise(r => setTimeout(r, 150));
    const afterMi = await page.evaluate(() => ({
      state: document.getElementById('soilState').value,
      zone: document.getElementById('soilZone').value,
      zones: document.getElementById('soilZone').options.length,
      point: document.getElementById('touchPoint').value,
      meter: window.__lookupResult && window.__lookupResult.meter_V,
      clay: document.getElementById('soilClay').value,
      rock: document.getElementById('soilRock').value,
    }));
    assert.strictEqual(afterMi.state, 'GA');
    assert.strictEqual(afterMi.zone, 'GA-PIEDMONT');
    assert.ok(afterMi.zones > 1);
    assert.strictEqual(afterMi.point, 'v5_point_3ft_from_water');
    assert.strictEqual(afterMi.meter, 0.4758);
    assert.strictEqual(afterMi.clay, '2.5');
    assert.strictEqual(afterMi.rock, '25');
    ok('reset after Michigan restores C10 defaults');

    await page.evaluate(() => {
      document.getElementById('soilState').value = 'AL';
      document.getElementById('soilState').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('touchPoint').value = 'shell_point_3ft_from_shell';
      document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('soilClay').value = '1';
      document.getElementById('soilRock').value = '40';
    });
    await page.click('#reset');
    await new Promise(r => setTimeout(r, 150));
    const afterAl = await page.evaluate(() => ({
      zone: document.getElementById('soilZone').value,
      point: document.getElementById('touchPoint').value,
      meter: window.__lookupResult && window.__lookupResult.meter_V,
      clay: document.getElementById('soilClay').value,
      rock: document.getElementById('soilRock').value,
    }));
    assert.strictEqual(afterAl.zone, 'GA-PIEDMONT');
    assert.strictEqual(afterAl.point, 'v5_point_3ft_from_water');
    assert.strictEqual(afterAl.meter, 0.4758);
    assert.strictEqual(afterAl.clay, '2.5');
    assert.strictEqual(afterAl.rock, '25');
    ok('reset after Alabama, alternate point, and depths restores C10');

    await setState({ pool: 'G', bond: 'ring', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'normal', rail: true, shunt: '20000', cust: 0, state: 'GA' });
    await page.evaluate(() => {
      document.getElementById('touchPoint').value = 'v5_point_3ft_from_water';
      document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 80));
    const c08deck = await page.evaluate(() => window.__lookupResult);
    assert.strictEqual(c08deck.row.meter_20k_V, 0.4624);
    await page.evaluate(() => {
      document.getElementById('touchPoint').value = 'shell_point_3ft_from_shell';
      document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 80));
    assert.strictEqual((await page.evaluate(() => window.__lookupResult)).row.meter_20k_V, 0.5576);
    ok('rail mode can still select C08 deck rows');

    await setState({ pool: 'P', bond: 'ring', deck: 'concrete', water: 'fresh', season: 'typ', soilSeason: 'normal', rail: true, shunt: '20000', cust: 0 });
    await page.evaluate(() => {
      document.getElementById('touchPoint').value = 'v5_point_3ft_from_water';
      document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 80));
    assert.strictEqual((await page.evaluate(() => window.__lookupResult)).row.meter_20k_V, 1.0163);
    await page.evaluate(() => {
      document.getElementById('touchPoint').value = 'shell_point_3ft_from_shell';
      document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 80));
    assert.strictEqual((await page.evaluate(() => window.__lookupResult)).row.meter_20k_V, 1.2036);
    ok('rail mode can still select C09 deck rows');

    await page.evaluate(() => {
      document.getElementById('rail').checked = false;
      document.getElementById('fracturedRock').checked = true;
      document.getElementById('fracturedRock').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 80));
    const rockUi = await page.evaluate(() => ({
      note: document.getElementById('fixedRockNote').style.display,
      clayDisabled: document.getElementById('soilClay').disabled,
      rockDisabled: document.getElementById('soilRock').disabled,
      text: document.getElementById('fixedRockNote').innerText,
    }));
    assert.strictEqual(rockUi.note, 'block');
    assert.strictEqual(rockUi.clayDisabled, true);
    assert.strictEqual(rockUi.rockDisabled, true);
    assert.match(rockUi.text, /2\.5 ft \(0\.76 m\)/);
    assert.match(rockUi.text, /10 ft \(3\.05 m\)/);
    assert.match(rockUi.text, /20 ft \(6\.10 m\)/);
    ok('fractured rock shows fixed interfaces and disables depth controls');

    async function sectionFor(opts) {
      await page.evaluate(() => {
        document.getElementById('fracturedRock').checked = false;
        document.getElementById('fracturedRock').dispatchEvent(new Event('change', { bubbles: true }));
      });
      await setState(opts);
      return page.evaluate(() => window.__sectionTouch);
    }
    let section = await sectionFor({ pool: 'G', bond: 'ring', deck: 'concrete', water: 'fresh', rail: true, state: 'GA' });
    assert.match(section, /Hand-to-rail touch/);
    assert.match(section, /0\.2731/);
    await page.evaluate(() => {
      document.getElementById('touchPoint').value = 'v5_point_3ft_from_water';
      document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 160));
    section = await page.evaluate(() => window.__sectionTouch);
    assert.match(section, /Water-to-deck touch/);
    assert.match(section, /0\.4624/);
    assert.ok(!/Hand-to-rail/.test(section));
    await page.evaluate(() => {
      document.getElementById('touchPoint').value = 'shell_point_3ft_from_shell';
      document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 160));
    assert.match(await page.evaluate(() => window.__sectionTouch), /0\.5576/);
    ok('C08 deck section follows the selected deck row');

    await sectionFor({ pool: 'P', bond: 'ring', deck: 'concrete', water: 'fresh', rail: true, state: 'GA' });
    await page.evaluate(() => {
      document.getElementById('touchPoint').value = 'v5_point_3ft_from_water';
      document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 160));
    assert.match(await page.evaluate(() => window.__sectionTouch), /1\.0163/);
    await page.evaluate(() => {
      document.getElementById('touchPoint').value = 'shell_point_3ft_from_shell';
      document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 160));
    assert.match(await page.evaluate(() => window.__sectionTouch), /1\.2036/);
    await page.evaluate(() => {
      document.getElementById('touchPoint').value = 'floating_handrail';
      document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 160));
    section = await page.evaluate(() => window.__sectionTouch);
    assert.match(section, /Hand-to-rail touch/);
    assert.match(section, /0\.556/);
    ok('C09 deck and rail section values follow the selected point');

    await page.evaluate(() => {
      document.getElementById('rail').checked = false;
      document.getElementById('rail').dispatchEvent(new Event('change', { bubbles: true }));
      document.querySelector('input[name=pool][value=G]').checked = true;
      document.querySelector('input[name=pool][value=G]').dispatchEvent(new Event('change', { bubbles: true }));
      document.querySelector('input[name=deck][value=concrete]').checked = true;
      document.querySelector('input[name=deck][value=concrete]').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('fracturedRock').checked = true;
      document.getElementById('fracturedRock').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('rail').checked = true;
      document.getElementById('rail').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 160));
    assert.match(await page.evaluate(() => window.__sectionTouch), /0\.227/);
    await page.evaluate(() => {
      document.getElementById('touchPoint').value = 'v5_point_3ft_from_water';
      document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 160));
    section = await page.evaluate(() => window.__sectionTouch);
    assert.match(section, /Water-to-deck touch/);
    assert.match(section, /0\.4062/);
    await page.evaluate(() => {
      document.getElementById('touchPoint').value = 'shell_point_3ft_from_shell';
      document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 160));
    assert.match(await page.evaluate(() => window.__sectionTouch), /0\.4977/);
    ok('C14 deck section follows the selected deck row');

    await page.evaluate(() => {
      document.getElementById('rail').checked = false;
      document.getElementById('fracturedRock').checked = false;
      document.getElementById('rail').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('fracturedRock').dispatchEvent(new Event('change', { bubbles: true }));
      document.querySelector('input[name=pool][value=G]').checked = true;
      document.querySelector('input[name=pool][value=G]').dispatchEvent(new Event('change', { bubbles: true }));
      document.querySelector('input[name=deck][value=concrete]').checked = true;
      document.querySelector('input[name=deck][value=concrete]').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('touchPoint').value = 'v5_point_3ft_from_water';
      document.getElementById('touchPoint').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('soilVariant').value = '5-layer';
      document.getElementById('soilVariant').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('soilClay').value = '1';
      document.getElementById('soilClay').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('soilRock').value = '40';
      document.getElementById('soilRock').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('soilVariant').value = '3-layer';
      document.getElementById('soilVariant').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 200));
    const back = await page.evaluate(() => ({
      meter: window.__lookupResult && window.__lookupResult.meter_V,
      clay: document.getElementById('soilClay').value,
      rock: document.getElementById('soilRock').value,
      lookup: document.getElementById('touchReadout').innerText,
    }));
    assert.strictEqual(back.clay, '2.5');
    assert.strictEqual(back.rock, '25');
    assert.strictEqual(back.meter, 0.471);
    assert.match(back.lookup, /0\.471/);
    ok('switching 5-layer back to 3-layer restores C01 0.471 V');

    console.log('\n' + passed + ' tests passed');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err && err.stack || err); process.exit(1); });
