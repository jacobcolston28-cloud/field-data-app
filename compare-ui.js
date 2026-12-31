/* DRAFT Model vs Field sheet. Predicted values are lookup rows only. */
(function () {
  'use strict';
  const KEY = 'fieldDataApp.modelVsField';
  const C = self.FDCompare;
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }
  function store() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null') || { activeId: '', comparisons: [] }; }
    catch (e) { return { activeId: '', comparisons: [] }; }
  }
  function writeStore(data) {
    localStorage.setItem(KEY, JSON.stringify(data));
  }
  function controls() {
    const pool = document.querySelector('input[name="pool"]:checked');
    const bond = document.querySelector('input[name="bond"]:checked');
    const deck = document.querySelector('input[name="deck"]:checked');
    const water = document.querySelector('input[name="water"]:checked');
    const scn = document.querySelector('input[name="scn"]:checked');
    return {
      pool: pool ? pool.value : 'G',
      bond: bond ? bond.value : 'ring',
      deck: deck ? deck.value : 'paver',
      water: water ? water.value : 'fresh',
      scn: scn ? scn.value : 'ISO',
      rail: !!($('rail') && $('rail').checked),
      brokenRing: !!($('brokenRing') && $('brokenRing').checked),
      fracturedRock: !!($('fracturedRock') && $('fracturedRock').checked),
      missingWaterBond: !!($('missingWaterBond') && $('missingWaterBond').checked),
      partialRing: !!($('partialRing') && $('partialRing').checked),
      partialFine: !!($('partialFine') && $('partialFine').checked),
      unbondedMetal: !!($('unbondedMetal') && $('unbondedMetal').checked),
      ringPlacement: ($('ringPlacement') || {}).value || 'as-modeled',
      soilZone: ($('soilZone') || {}).value || '',
      soilVariant: ($('soilVariant') || {}).value || '',
      soilSeason: ($('soilSeason') || {}).value || 'normal',
      season: ($('season') || {}).value || 'typ',
      soilClay: ($('soilClay') || {}).value,
      soilRock: ($('soilRock') || {}).value,
      cust: ($('cust') || {}).value || 0,
      custKind: ($('custKind') || {}).value || 'nev'
    };
  }
  function modelSoil(dataset, row) {
    if (dataset === 'hot tub' && row && row.soil_L1_ohm_ft != null) {
      return row.soil_L1_ohm_ft + ' / ' + row.soil_L2_ohm_ft + ' / ' + row.soil_L3_ohm_ft + ' Ω·ft (' +
        row.soil_L1_ohm_m + ' / ' + row.soil_L2_ohm_m + ' / ' + row.soil_L3_ohm_m + ' Ω·m)';
    }
    if (dataset === 'fault' || dataset === 'code era') {
      return '5,906 / 3,937 / 13,123 Ω·ft (1,800 / 1,200 / 4,000 Ω·m)';
    }
    if (dataset === 'batch 2' && row && /ohm-ft/.test(row.description || '')) return row.description;
    return 'not stated in pack';
  }
  function predictedRows() {
    const faultId = ($('faultCase') || {}).value || '';
    const eraBuild = ($('buildEra') || {}).value || '';
    if (window.__compareFromTub && self.FDLookupHotTub) {
      const caseId = ($('hotTubCase') || {}).value || '';
      const rows = self.FDLookupHotTub.rows.filter(function (r) { return r.case_id === caseId; });
      return { dataset: 'hot tub', caseId: caseId, rows: rows.map(function (r) {
        return { case_id: r.case_id, point: r.path_id, path: r.path_id, meter: r.V_meter_20k_RMS_V, voc: r.V_oc_RMS_V, mA5: r.I_body_5pct_mA, mA50: r.I_body_50pct_mA, raw: r };
      }) };
    }
    if (faultId && self.FDLookupFault120) {
      const rows = self.FDLookupFault120.rows.filter(function (r) { return r.case === faultId; });
      return { dataset: 'fault', caseId: faultId, rows: rows.map(function (r) {
        return { case_id: r.case, point: r.point, path: r.path, meter: r.meter_20k_V, voc: r.Voc_V, mA5: r.mA_p5, mA50: r.mA_p50, raw: r };
      }) };
    }
    if (eraBuild && self.FDLookupCodeEra) {
      const caseId = ($('buildEraCase') || {}).value || '';
      const rows = self.FDLookupCodeEra.rows.filter(function (r) { return r.case === caseId; });
      return { dataset: 'code era', caseId: caseId, rows: rows.map(function (r) {
        return { case_id: r.case, point: r.point, path: r.path || 'all', meter: r.meter_20k_V, voc: r.Voc_V, mA5: r.mA_p5, mA50: r.mA_p50, raw: r };
      }) };
    }
    const R = self.FDRingPlacement;
    if (!R || !R.mapCase) return { dataset: '', caseId: '', rows: [] };
    const c = controls();
    c.touchPoint = 'v5_point_3ft_from_water';
    c.touchPath = 'water_to_deck_hand_on_deck';
    const hit = R.mapCase(c);
    if (!hit || !hit.case || hit.status === 'not_solved') return { dataset: 'rev C', caseId: '', rows: [], note: 'Not solved for this combination' };
    const batch = String(hit.case).charAt(0) === 'B';
    const source = batch ? R.batchRows() : R.rows;
    const place = c.ringPlacement || 'as-modeled';
    const rows = source.filter(function (r) { return r.case === hit.case && (!r.ring_placement || r.ring_placement === place || batch); });
    return { dataset: batch ? 'batch 2' : 'rev C', caseId: hit.case, rows: rows.map(function (r) {
      return { case_id: r.case, point: r.point, path: r.path || 'all', meter: r.meter_20k_V, voc: r.Voc_V, mA5: r.mA_p5, mA50: r.mA_p50, raw: r };
    }) };
  }
  function fieldWenner() {
    return C.wennerRho(($('compareWennerA') || {}).value, ($('compareWennerUnit') || {}).value || 'ft', ($('compareWennerR') || {}).value);
  }
  function measuredMap() {
    const out = {};
    document.querySelectorAll('[data-compare-meter]').forEach(function (el) {
      const key = el.getAttribute('data-compare-meter');
      out[key] = out[key] || {};
      out[key].meter = el.value;
    });
    document.querySelectorAll('[data-compare-voc]').forEach(function (el) {
      const key = el.getAttribute('data-compare-voc');
      out[key] = out[key] || {};
      out[key].voc = el.value;
    });
    document.querySelectorAll('[data-compare-ma]').forEach(function (el) {
      const key = el.getAttribute('data-compare-ma');
      out[key] = out[key] || {};
      out[key].mA = el.value;
    });
    return out;
  }
  function fmt(v) {
    if (v == null || v === '') return '';
    const n = Number(v);
    if (!isFinite(n)) return String(v);
    return String(Math.round(n * 1000) / 1000);
  }
  function render() {
    const sheet = $('compareSheet');
    if (!sheet || !C) return;
    const model = predictedRows();
    const measured = measuredMap();
    const wenner = fieldWenner();
    const soil = model.rows[0] ? modelSoil(model.dataset, model.rows[0].raw) : 'not stated in pack';
    const flags = [];
    const csvRows = [];
    let html = '<div><b>DRAFT.</b> Model case ' + esc(model.caseId || 'none') + ' · ' + esc(model.dataset || '') + '</div>';
    if (model.note) html += '<div>' + esc(model.note) + '</div>';
    html += '<div>Model soil rho: <b>' + esc(soil) + '</b></div>';
    if (wenner.ok) {
      html += '<div>Field Wenner apparent rho: <b>' + fmt(wenner.rho_ft) + ' Ω·ft (' + fmt(wenner.rho_m) + ' Ω·m)</b> from ' +
        fmt(wenner.a_ft) + ' ft (' + fmt(wenner.a_m) + ' m)</div>';
    } else {
      html += '<div>Field Wenner apparent rho: enter probe spacing and resistance.</div>';
    }
    html += '<table><thead><tr><th>Touch point</th><th>Path</th><th>Predicted meter V</th><th>Measured meter V</th><th>Diff V</th><th>% diff</th><th>Flag</th><th>Predicted V_oc</th><th>Measured V_oc</th><th>Predicted mA 5% / 50%</th><th>Measured mA</th></tr></thead><tbody>';
    model.rows.forEach(function (r) {
      const key = r.point + '|' + r.path;
      const m = measured[key] || {};
      const meterFlag = C.flagFor(r.meter, m.meter);
      const vocFlag = C.flagFor(r.voc, m.voc);
      const maFlag = C.flagFor(r.mA5, m.mA);
      if (meterFlag) flags.push(meterFlag);
      if (vocFlag) flags.push(vocFlag);
      if (maFlag) flags.push(maFlag);
      const meterPct = C.pctDiff(r.meter, m.meter);
      html += '<tr class="flag-' + esc(meterFlag || 'none') + '"><td>' + esc(r.point) + '</td><td>' + esc(r.path) + '</td><td>' + esc(r.meter) + '</td>' +
        '<td><input data-compare-meter="' + esc(key) + '" value="' + esc(m.meter || '') + '" inputmode="decimal"></td>' +
        '<td>' + esc(fmt(C.diffOf(r.meter, m.meter))) + '</td><td>' + esc(meterPct == null ? '' : fmt(meterPct)) + '</td><td>' + esc(meterFlag) + '</td>' +
        '<td>' + esc(r.voc == null ? '' : r.voc) + '</td><td><input data-compare-voc="' + esc(key) + '" value="' + esc(m.voc || '') + '" inputmode="decimal"></td>' +
        '<td>' + esc(r.mA5 == null ? '' : r.mA5) + ' / ' + esc(r.mA50 == null ? '' : r.mA50) + '</td>' +
        '<td><input data-compare-ma="' + esc(key) + '" value="' + esc(m.mA || '') + '" inputmode="decimal"></td></tr>';
      csvRows.push({
        case_id: r.case_id,
        touch_point: r.point,
        path: r.path,
        predicted_meter_V: r.meter,
        measured_meter_V: m.meter || '',
        meter_diff_V: C.diffOf(r.meter, m.meter),
        meter_pct: meterPct,
        meter_flag: meterFlag,
        predicted_Voc_V: r.voc == null ? '' : r.voc,
        measured_Voc_V: m.voc || '',
        voc_diff_V: C.diffOf(r.voc, m.voc),
        voc_pct: C.pctDiff(r.voc, m.voc),
        voc_flag: vocFlag,
        predicted_mA_p5: r.mA5 == null ? '' : r.mA5,
        predicted_mA_p50: r.mA50 == null ? '' : r.mA50,
        measured_mA: m.mA || '',
        mA_diff: C.diffOf(r.mA5, m.mA),
        mA_pct: C.pctDiff(r.mA5, m.mA),
        mA_flag: maFlag,
        wenner_a_ft: wenner.ok ? wenner.a_ft : '',
        wenner_a_m: wenner.ok ? wenner.a_m : '',
        wenner_R_ohm: ($('compareWennerR') || {}).value || '',
        field_rho_ohm_ft: wenner.ok ? wenner.rho_ft : '',
        field_rho_ohm_m: wenner.ok ? wenner.rho_m : '',
        model_soil: soil,
        water_uS_cm: ($('compareWater') || {}).value || '',
        water_temp_F: ($('compareTempF') || {}).value || '',
        water_temp_C: tempC(),
        notes: ($('compareNotes') || {}).value || '',
        label: ($('compareLabel') || {}).value || ''
      });
    });
    html += '</tbody></table>';
    sheet.innerHTML = html;
    const counts = C.summarize(flags);
    if ($('compareSummary')) {
      const na = flags.filter(function (f) { return f === 'n/a'; }).length;
      $('compareSummary').textContent = 'Within 25% (green): ' + counts.green + ' · 25–50% (amber): ' + counts.amber + ' · over 50% or sign/order miss (red): ' + counts.red + ' · n/a: ' + na;
    }
    window.__compareCsv = C.toCsv(csvRows);
    window.__compareModel = model;
    bindInputs();
  }
  function tempC() {
    const f = Number(($('compareTempF') || {}).value);
    if (!isFinite(f) || ($('compareTempF') || {}).value === '') return '';
    return (f - 32) * 5 / 9;
  }
  function bindInputs() {
    document.querySelectorAll('#compareSheet input').forEach(function (el) {
      el.addEventListener('change', render);
      el.addEventListener('input', render);
    });
  }
  function snapshot() {
    return {
      id: 'cmp-' + Date.now() + '-' + Math.random().toString(16).slice(2),
      label: ($('compareLabel') || {}).value || 'Site comparison',
      notes: ($('compareNotes') || {}).value || '',
      wennerA: ($('compareWennerA') || {}).value || '',
      wennerUnit: ($('compareWennerUnit') || {}).value || 'ft',
      wennerR: ($('compareWennerR') || {}).value || '',
      water: ($('compareWater') || {}).value || '',
      tempF: ($('compareTempF') || {}).value || '',
      measured: measuredMap(),
      caseId: (window.__compareModel || {}).caseId || '',
      dataset: (window.__compareModel || {}).dataset || ''
    };
  }
  function applySaved(item) {
    if (!item) return;
    if ($('compareLabel')) $('compareLabel').value = item.label || '';
    if ($('compareNotes')) $('compareNotes').value = item.notes || '';
    if ($('compareWennerA')) $('compareWennerA').value = item.wennerA || '';
    if ($('compareWennerUnit')) $('compareWennerUnit').value = item.wennerUnit || 'ft';
    if ($('compareWennerR')) $('compareWennerR').value = item.wennerR || '';
    if ($('compareWater')) $('compareWater').value = item.water || '';
    if ($('compareTempF')) $('compareTempF').value = item.tempF || '';
    render();
    Object.keys(item.measured || {}).forEach(function (key) {
      const m = item.measured[key] || {};
      const meter = document.querySelector('[data-compare-meter="' + key + '"]');
      const voc = document.querySelector('[data-compare-voc="' + key + '"]');
      const ma = document.querySelector('[data-compare-ma="' + key + '"]');
      if (meter) meter.value = m.meter || '';
      if (voc) voc.value = m.voc || '';
      if (ma) ma.value = m.mA || '';
    });
    render();
    Object.keys(item.measured || {}).forEach(function (key) {
      const m = item.measured[key] || {};
      const meter = document.querySelector('[data-compare-meter="' + key + '"]');
      const voc = document.querySelector('[data-compare-voc="' + key + '"]');
      const ma = document.querySelector('[data-compare-ma="' + key + '"]');
      if (meter) meter.value = m.meter || '';
      if (voc) voc.value = m.voc || '';
      if (ma) ma.value = m.mA || '';
    });
    render();
  }
  function refreshSavedList() {
    const data = store();
    const sel = $('compareSaved');
    if (!sel) return;
    sel.innerHTML = data.comparisons.map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.label || c.id) + '</option>';
    }).join('');
    if (data.activeId) sel.value = data.activeId;
  }
  function saveCurrent() {
    const data = store();
    const item = snapshot();
    if (!item.id || item.id === '') item.id = 'cmp-' + Date.now();
    const idx = data.comparisons.findIndex(function (c) { return c.id === item.id; });
    if (idx >= 0) data.comparisons[idx] = item;
    else data.comparisons.push(item);
    data.activeId = item.id;
    writeStore(data);
    refreshSavedList();
    if ($('compareSaved')) $('compareSaved').value = item.id;
  }
  function showCompare() {
    const main = document.querySelector('main');
    const v4 = $('v4wrap');
    const tub = $('hotTubWrap');
    const panel = $('compareWrap');
    if (main) main.style.display = 'none';
    if (v4) v4.classList.remove('on');
    if (tub) tub.style.display = 'none';
    if (panel) panel.style.display = 'block';
    document.querySelectorAll('.tabs button').forEach(function (b) { b.classList.toggle('on', b.id === 'compareTab'); });
    refreshSavedList();
    const data = store();
    const active = data.comparisons.find(function (c) { return c.id === data.activeId; });
    render();
    if (active) applySaved(active);
  }
  function hideCompare() {
    if ($('compareWrap')) $('compareWrap').style.display = 'none';
  }
  function boot() {
    document.querySelectorAll('.tabs button').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.dataset.tab === 'tub') window.__compareFromTub = true;
        else if (b.dataset.tab !== 'compare') window.__compareFromTub = false;
        if (b.dataset.tab === 'compare') showCompare();
        else hideCompare();
      });
    });
    ['compareWennerA', 'compareWennerUnit', 'compareWennerR', 'compareWater', 'compareTempF', 'compareNotes', 'compareLabel'].forEach(function (id) {
      const el = $(id);
      if (el) el.addEventListener('input', render);
      if (el) el.addEventListener('change', render);
    });
    if ($('compareSave')) $('compareSave').addEventListener('click', saveCurrent);
    if ($('compareNew')) $('compareNew').addEventListener('click', function () {
      const data = store();
      data.activeId = '';
      writeStore(data);
      if ($('compareLabel')) $('compareLabel').value = 'Site comparison ' + (data.comparisons.length + 1);
      if ($('compareNotes')) $('compareNotes').value = '';
      render();
    });
    if ($('compareSaved')) $('compareSaved').addEventListener('change', function () {
      const data = store();
      data.activeId = $('compareSaved').value;
      writeStore(data);
      applySaved(data.comparisons.find(function (c) { return c.id === data.activeId; }));
    });
    if ($('compareExport')) $('compareExport').addEventListener('click', function () {
      render();
      const blob = new Blob([window.__compareCsv || ''], { type: 'text/csv' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'model-vs-field.csv';
      a.click();
    });
    if ($('compareExample')) $('compareExample').addEventListener('click', function () {
      if ($('compareLabel')) $('compareLabel').value = 'EXAMPLE site comparison';
      if ($('compareNotes')) $('compareNotes').value = 'EXAMPLE / modeled field readings. Not a real site.';
      if ($('compareWennerA')) $('compareWennerA').value = '10';
      if ($('compareWennerUnit')) $('compareWennerUnit').value = 'ft';
      if ($('compareWennerR')) $('compareWennerR').value = '94';
      if ($('compareWater')) $('compareWater').value = '450';
      if ($('compareTempF')) $('compareTempF').value = '78';
      render();
      const model = window.__compareModel || { rows: [] };
      model.rows.forEach(function (r, i) {
        const key = r.point + '|' + r.path;
        const meter = document.querySelector('[data-compare-meter="' + key + '"]');
        const voc = document.querySelector('[data-compare-voc="' + key + '"]');
        const ma = document.querySelector('[data-compare-ma="' + key + '"]');
        const scale = i % 3 === 0 ? 1.1 : (i % 3 === 1 ? 1.35 : 1.8);
        if (meter && r.meter != null) meter.value = String(Math.round(Number(r.meter) * scale * 10000) / 10000);
        if (voc && r.voc != null) voc.value = String(r.voc);
        if (ma && r.mA5 != null) ma.value = String(r.mA5);
      });
      render();
    });
    refreshSavedList();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
