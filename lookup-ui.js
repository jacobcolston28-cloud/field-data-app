/* DRAFT lookup UI for Batch 2, 120 V faults, build era, and hot tub. Values come from the lookup packs only. */
(function () {
  'use strict';
  const POINT = {
    v5_point_3ft_from_water: 'v5 point, 3 ft (0.91 m) from water',
    shell_point_3ft_from_shell: '3 ft (0.91 m) from the shell',
    floating_handrail: 'Floating handrail',
    water_to_bonded_metal: 'Water to bonded metal',
    unringed_y_3ft_from_water: 'Unringed side, 3 ft (0.91 m) from water',
    unringed_y_3ft_from_shell: 'Unringed side, 3 ft (0.91 m) from the shell',
    unbonded_ladder: 'Unbonded ladder',
    unbonded_light_niche: 'Unbonded light niche',
    equip_pad_unbonded_pump: 'Unbonded pump on the equipment pad',
    bonded_rail: 'Bonded handrail',
    water_to_bonded_rail: 'Water to bonded rail',
    deck_to_bonded_rail_1ft: 'Deck to bonded rail, 1 ft (0.30 m)',
    deck_to_bonded_rail_1m: 'Deck to bonded rail, 3.28 ft (1 m)',
    deck_edge_step_1m: 'Deck edge 3.28 ft (1 m) step',
    deck_edge_to_lawn_touch: 'Deck edge to lawn touch',
    in_water_to_deck_3ft_shell: 'Water to deck, 3 ft (0.91 m) from the shell',
    in_water_to_deck_3ft_water: 'Water to deck, 3 ft (0.91 m) from water',
    on_deck_to_water_3ft_water: 'On deck, hand in water, 3 ft (0.91 m) from water',
    pump_on_lawn_bonded: 'Bonded pump on the lawn',
    remote_hose_bib_10ft: 'Remote hose bib / fence, 10 ft (3.05 m) out',
    remote_hose_bib_25ft: 'Remote hose bib / fence, 25 ft (7.62 m) out'
  };
  const PATH = {
    water_to_deck_hand_on_deck: 'Water to deck, hand on deck',
    on_deck_hand_in_water: 'On deck, hand in water',
    in_water_hand_to_rail: 'In-water hand-to-rail',
    in_water_hand_to_metal: 'In water, hand to metal',
    on_lawn_hand_on_pump: 'On lawn, hand on pump',
    on_lawn_hand_on_metal: 'On lawn, hand on metal',
    on_deck_hand_on_bonded_rail: 'On deck, hand on bonded rail',
    on_deck_hand_on_metal_rail: 'On deck, hand on metal rail',
    step_1m_deck_to_lawn: 'Step, deck to lawn',
    all: 'All paths'
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch];
    });
  }
  function cleanNote(s) {
    return String(s == null ? '' : s)
      .replace(/\bGA_EARTH_MODEL_V5_REFERENCE\.md\b/gi, 'Georgia earth model reference')
      .replace(/\bga_soil_profiles_v5\.json\b/gi, 'Georgia soil profiles')
      .replace(/\b[\w.-]+\.(csv|md|json|xlsx|jsonl)\b/gi, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+([,;])/g, '$1')
      .trim();
  }
  function deckText(ohmFt) {
    const ft = Number(ohmFt);
    if (!isFinite(ft)) return NOT;
    const m = ft / 3.28;
    const shown = Math.abs(m - Math.round(m)) < 1e-6 ? String(Math.round(m)) : m.toFixed(1);
    return ft + ' Ω·ft (' + shown + ' Ω·m)';
  }
  function checked(name, fallback) {
    const el = document.querySelector('input[name=' + name + ']:checked');
    return el ? el.value : fallback;
  }
  function controls() {
    return {
      pool: checked('pool', 'G'),
      bond: checked('bond', 'ring'),
      deck: checked('deck', 'paver'),
      water: checked('water', 'fresh'),
      scn: checked('scn', 'ISO'),
      season: ($('season') || {}).value || 'typ',
      rail: !!($('rail') && $('rail').checked),
      ringPlacement: ($('ringPlacement') || {}).value || 'as-modeled',
      touchPoint: ($('touchPoint') || {}).value || '',
      touchPath: ($('touchPath') || {}).value || '',
      shunt: ($('touchShunt') || {}).value || '20000',
      soilZone: ($('soilZone') || {}).value || '',
      soilSeason: ($('soilSeason') || {}).value || 'normal',
      soilVariant: ($('soilVariant') || {}).value || '3-layer',
      soilClay: Number(($('soilClay') || {}).value || 2.5),
      soilRock: Number(($('soilRock') || {}).value || 25),
      brokenRing: !!($('brokenRing') && $('brokenRing').checked),
      fracturedRock: !!($('fracturedRock') && $('fracturedRock').checked),
      missingWaterBond: !!($('missingWaterBond') && $('missingWaterBond').checked),
      partialRing: !!($('partialRing') && $('partialRing').checked),
      partialFine: !!($('partialFine') && $('partialFine').checked),
      unbondedMetal: !!($('unbondedMetal') && $('unbondedMetal').checked),
      custKind: ($('custKind') || {}).value || 'nev',
      cust: Number(($('cust') || {}).value || 0),
      nb: Number(($('nb') || {}).value || 28),
      ref: Number(($('ref') || {}).value || 98)
    };
  }
  function fill(sel, values, keep) {
    if (!sel) return;
    const cur = keep && values.indexOf(sel.value) >= 0 ? sel.value : values[0];
    sel.innerHTML = values.map(function (v) {
      return '<option value="' + esc(v) + '">' + esc(POINT[v] || PATH[v] || v) + '</option>';
    }).join('');
    if (cur) sel.value = cur;
  }
  function hideDepths() {
    const variant = ($('soilVariant') || {}).value || '3-layer';
    const zone = ($('soilZone') || {}).value || '';
    const box = $('soilGeomBox');
    if (box) box.style.display = (zone === 'GA-PIEDMONT' && variant !== '3-layer') ? 'block' : 'none';
  }
  window.__hideSoilDepths = hideDepths;

  function faultPack() { return self.FDLookupFault120 || { rows: [], probes: {} }; }
  function eraPack() { return self.FDLookupCodeEra || { rows: [] }; }
  function tubPack() { return self.FDLookupHotTub || { rows: [] }; }

  function faultRows(caseId) {
    return faultPack().rows.filter(function (r) { return r.case === caseId; });
  }
  function faultAllowed() {
    const c = controls();
    return c.soilZone === 'GA-PIEDMONT' && c.soilVariant === '3-layer' && c.scn === 'ISO';
  }
  function renderFault() {
    const sel = $('faultCase');
    const out = $('faultReadout');
    const caseId = sel && sel.value;
    window.__faultMap = null;
    if (!caseId) { if (out) out.textContent = ''; setWaterDeckWarn(0); return false; }
    if (!faultAllowed()) {
      const rows = faultRows(caseId);
      const row = rows[0];
      const c = controls();
      const diffs = [];
      if (c.soilZone !== 'GA-PIEDMONT') diffs.push('soil zone ' + (c.soilZone || 'blank'));
      if (c.soilVariant !== '3-layer') diffs.push('soil layers ' + c.soilVariant);
      if (c.scn !== 'ISO') diffs.push('scenario ' + c.scn);
      const desc = row ? row.description : caseId;
      const message = 'Not solved for these exact conditions - showing reference case ' + desc + ' (' + caseId + ')';
      if (out) out.innerHTML = '<div class="refban"><b>' + message + '</b><br>Differs: ' + diffs.join('; ') + '. Values are for reference, not a result.</div>';
      window.__lookupResult = row ? {
        status: 'reference', reference: true, case: caseId, row: row, scale: 1,
        message: message, note: 'Differs: ' + diffs.join('; ') + '. Values are for reference, not a result.',
        meter_V: row.meter_20k_V, Voc_V: row.Voc_V, mA_p5: row.mA_p5, mA_p50: row.mA_p50,
        Vbody_p5_V: row.Vbody_p5_V, Vbody_p50_V: row.Vbody_p50_V
      } : { status: 'reference', reference: true, message: message, row: { description: caseId, meter_20k_V: 0 } };
      window.__faultMap = row ? buildFaultMap(row, rows) : null;
      if (window.__faultMap) window.__faultMap.reference = true;
      return true;
    }
    const rows = faultRows(caseId);
    if (!rows.length) {
      if (out) out.innerHTML = '<b>DRAFT.</b> Not solved for this combination';
      window.__lookupResult = { status: 'not_solved', message: 'Not solved for this combination' };
      return true;
    }
    const points = [];
    rows.forEach(function (r) { if (points.indexOf(r.point) < 0) points.push(r.point); });
    fill($('touchPoint'), points, true);
    const point = $('touchPoint').value;
    const paths = [];
    rows.filter(function (r) { return r.point === point; }).forEach(function (r) { if (paths.indexOf(r.path) < 0) paths.push(r.path); });
    fill($('touchPath'), paths.length ? paths : [rows[0].path], true);
    const row = rows.find(function (r) { return r.point === $('touchPoint').value && r.path === $('touchPath').value; }) || rows[0];
    const flag = row.estimate_flag;
    const flagNote = flag === 'F' ? 'flag F fine-mesh check' : ('flag ' + flag);
    let html = '<b>DRAFT</b> · ' + esc(row.case) + ' · ' + flagNote + '<br>' +
      esc(row.description) + '<br>' +
      'Pool rise: <b>' + row.V_pool_fault_V + ' V</b> · duration ' + row.duration_ms + ' ms<br>' +
      esc(cleanNote(row.note) || '') + '<br>' +
      'NEC: ' + esc(row.nec_2023) + '<br>' +
      '<b>Selected touch point</b><br>' +
      pointBlock(row);
    html += '<details open><summary>Every touch point</summary>';
    rows.forEach(function (r) {
      html += '<div class="faultpoint" data-point="' + esc(r.point) + '"><b>' + esc(POINT[r.point] || r.point) + '</b><br>' + pointBlock(r) + '</div>';
    });
    html += '</details>';
    if (out) out.innerHTML = html;
    const shunt = String(($('touchShunt') || {}).value || '20000');
    const meterField = { '20000': 'meter_20k_V', '500': 'meter_500ohm_V', '300': 'meter_300ohm_V', '200': 'meter_200ohm_V' }[shunt] || 'meter_20k_V';
    window.__lookupResult = {
      status: flag === 'F' ? 'solved' : 'solved',
      label: flag === 'F' ? 'fine-mesh check' : 'solved',
      case: row.case,
      row: row,
      scale: 1,
      shunt: shunt,
      belowNoise: false,
      meter_V: row[meterField],
      Voc_V: row.Voc_V,
      Vbody_p5_V: row.Vbody_p5_V,
      Vbody_p50_V: row.Vbody_p50_V,
      Vperson_p5_V: row.Vperson_incl_contact_p5_V,
      Vperson_p50_V: row.Vperson_incl_contact_p50_V,
      mA_p5: row.mA_p5,
      mA_p50: row.mA_p50,
      Rbody_p5_ohm: row.Rbody_p5_ohm,
      Rbody_p50_ohm: row.Rbody_p50_ohm
    };
    window.__faultMap = buildFaultMap(row, rows);
    const touchOut = $('touchReadout');
    if (touchOut) touchOut.innerHTML = html;
    renderHypothesis();
    return true;
  }
  function renderHypothesis() {
    const box = $('hypothesisTable');
    if (!box) return;
    const rows = faultPack().hypothesis_rows || [];
    box.innerHTML = '<b>Coupled pool voltage</b><br>' + rows.map(function (r) {
      return esc(r.build) + ' · coupled pool voltage ' + esc(r.coupled_pool_voltage_V) + ' V · meter ' + esc(r.meter_20k_V) + ' V · ' + esc(r.mA_p5) + '/' + esc(r.mA_p50) + ' mA' + (r.note ? ' · ' + esc(r.note) : '');
    }).join('<br>');
  }
  function pointBlock(row) {
    return 'Meter reading on the 20 kΩ shunt: <b>' + row.meter_20k_V + ' V</b><br>' +
      'Open-circuit voltage: <b>' + row.Voc_V + ' V</b><br>' +
      'Voltage across the body: <b>' + row.Vbody_p5_V + ' V</b> at 5% · <b>' + row.Vbody_p50_V + ' V</b> at 50%<br>' +
      'Modeled body current: <b>' + row.mA_p5 + ' mA</b> at 5% · <b>' + row.mA_p50 + ' mA</b> at 50%<br>' +
      'IEC zone: Pending review' +
      (row.sens_body_581_25_mA_p5 ? '<br>Body 581 ohm sensitivity: <b>' + row.sens_body_581_25_mA_p5 + ' mA</b> at 5%' : '') +
      ((row.point === 'bonded_rail' && Number(row.meter_20k_V) === 0) ? '<br>Water to bonded rail stays 0 V. This is not a safe reading.' : '');
  }
  function buildFaultMap(row, rows) {
    const probes = faultPack().probes[row.config] || null;
    if (!probes) return null;
    const vPool = Number(row.V_pool_fault_V);
    const stations = [
      { id: 'v5_3ft_water', label: '3 ft (0.91 m) from water', dist: 3, u: probes.v5_3ft_water },
      { id: 'shell_3ft', label: '3 ft (0.91 m) from the shell', dist: 3.5, u: probes.shell_3ft },
      { id: 'deck_edge_in', label: 'Deck edge, inside', dist: 8, u: probes.deck_edge_in },
      { id: 'lawn_1ft_out', label: 'Lawn, 1 ft (0.30 m) outside the deck', dist: 9, u: probes.lawn_1ft_out },
      { id: 'lawn_step_out', label: 'Lawn step station', dist: 11.28, u: probes.lawn_step_out },
      { id: 'pump_pad_10ft', label: 'Pump pad, 10 ft (3.05 m) off the deck', dist: 18, u: probes.pump_pad_10ft },
      { id: 'remote_10ft', label: 'Remote soil, 10 ft (3.05 m) out', dist: 10, u: probes.remote_10ft },
      { id: 'remote_25ft', label: 'Remote soil, 25 ft (7.62 m) out', dist: 25, u: probes.remote_25ft }
    ];
    const touch = rows.find(function (r) { return r.point === 'in_water_to_deck_3ft_water'; }) || row;
    const points = stations.map(function (s) {
      const dV = Math.abs(vPool * (1 - Number(s.u)));
      const mA = (typeof pointMilliamp === 'function') ? pointMilliamp(dV, touch) : 0;
      return { id: s.id, label: s.label, dist: s.dist, u: s.u, dV: dV, mA: mA };
    });
    const max = points.reduce(function (m, p) { return Math.max(m, p.dV); }, 0) || 1;
    points.forEach(function (p) { p.heat = p.dV; });
    const rail = rows.find(function (r) { return r.point === 'bonded_rail'; });
    return {
      case: row.case,
      vPool: vPool,
      waterDV: 0,
      bondedDV: rail ? Number(rail.meter_20k_V) : 0,
      maxDV: max,
      points: points,
      discrete: true
    };
  }
  function heatColor(volts, mA) {
    if (typeof voltageFill === 'function') return voltageFill(volts, mA);
    const painted = (typeof heatPaint === 'function') ? heatPaint(volts, mA) : null;
    if (painted) return 'rgb(' + painted.rgb.join(',') + ')';
    const v = Math.abs(Number(volts) || 0);
    if (v >= 20) return 'rgb(127,29,29)';
    if (Number(mA) > 4) return 'rgb(250,204,21)';
    if (v <= 0.5) return 'rgb(43,159,217)';
    if (v <= 1) return 'rgb(242,183,5)';
    return 'rgb(220,38,38)';
  }
  function setWaterDeckWarn(volts) {
    const el = $('waterDeckWarn');
    if (!el) return;
    if (!(Number(volts) > 1)) {
      el.hidden = true;
      el.textContent = '';
      return;
    }
    el.hidden = false;
    el.innerHTML = '<b>Water-to-deck warning:</b> water-to-deck is ' + Number(volts).toFixed(3) + ' V, above 1 V.';
  }
  window.__drawFaultMap = function () {
    const map = window.__faultMap;
    const canvas = (typeof topC !== 'undefined' && topC) ? topC : document.getElementById('top');
    if (!map || !canvas) return false;
    const c = canvas.getContext('2d');
    if (typeof setupTop === 'function') setupTop();
    if (typeof sx !== 'function' || typeof view === 'undefined') return false;
    c.fillStyle = '#f4f1ea';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = '#1b2430';
    c.font = '700 22px Segoe UI, Arial';
    c.textAlign = 'left';
    c.fillText('WATER-TO-DECK heat map · |V_water − V_surface| · discrete lookup points only', 24, 36);
    c.font = '16px Segoe UI, Arial';
    c.fillText('No interpolated field. Pool water and the bonded rail stay cool. DRAFT.', 24, 62);
    const Lx = 18.5, Ly = 11;
    map.points.slice().sort(function (a, b) { return b.dist - a.dist; }).forEach(function (p) {
      const x = Lx + p.dist;
      c.fillStyle = heatColor(p.dV, p.mA);
      c.fillRect(sx(-x), sy(Ly + p.dist), 2 * x * view.s, 2 * (Ly + p.dist) * view.s);
    });
    c.fillStyle = heatColor(0);
    c.fillRect(sx(-Lx), sy(Ly), 2 * Lx * view.s, 2 * Ly * view.s);
    c.strokeStyle = '#0f4c66';
    c.lineWidth = 2;
    c.strokeRect(sx(-Lx), sy(Ly), 2 * Lx * view.s, 2 * Ly * view.s);
    c.fillStyle = '#fff';
    c.font = '700 18px Segoe UI, Arial';
    c.textAlign = 'center';
    c.fillText('Pool water 0 V', sx(0), sy(0));
    c.fillStyle = heatColor(0);
    c.beginPath();
    c.arc(sx(Lx + 2), sy(0), 12, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#1b2430';
    c.font = '14px Segoe UI, Arial';
    c.textAlign = 'left';
    c.fillText('Bonded rail ' + map.bondedDV + ' V', sx(Lx + 2) + 16, sy(0));
    const deck = map.points.find(function (p) { return p.id === 'v5_3ft_water'; });
    const stationTop = 78;
    const stationLines = map.points.length + ((deck && deck.dV > 1) ? 1 : 0);
    const stationBox = { x: 16, y: stationTop, w: 640, h: 16 + stationLines * 24 + 12 };
    c.fillStyle = '#ffffff';
    c.fillRect(stationBox.x, stationBox.y, stationBox.w, stationBox.h);
    c.strokeStyle = '#d5dbe3';
    c.lineWidth = 1;
    c.strokeRect(stationBox.x, stationBox.y, stationBox.w, stationBox.h);
    let y = stationTop + 22;
    map.points.forEach(function (p) {
      c.fillStyle = heatColor(p.dV, p.mA);
      c.fillRect(28, y - 14, 18, 18);
      c.fillStyle = '#1b2430';
      c.font = '14px Segoe UI, Arial';
      c.textAlign = 'left';
      c.fillText(p.label + ': ' + p.dV.toFixed(3) + ' V · ' + Number(p.mA).toFixed(3) + ' mA', 54, y);
      y += 24;
    });
    setWaterDeckWarn(deck ? deck.dV : 0);
    if (deck && deck.dV > 1) {
      c.fillStyle = '#8f1212';
      c.font = '700 16px Segoe UI, Arial';
      c.textAlign = 'left';
      c.fillText('Water-to-deck warning: ' + deck.dV.toFixed(3) + ' V, above 1 V', 28, y);
    }
    window.__faultStationBox = stationBox;
    const lx = 24, ly = canvas.height - 70, lw = 420, lh = 18;
    const legendBox = { x: lx - 10, y: ly - 10, w: lw + 20, h: lh + 52 };
    c.fillStyle = '#ffffff';
    c.fillRect(legendBox.x, legendBox.y, legendBox.w, legendBox.h);
    window.__faultLegendBox = legendBox;
    [['≤ 0.5 V', 0.4, 3.9], ['≤ 1 V', 0.75, 3.9], ['4 mA', 0.2, 4.1], ['10 mA', 0.2, 10], ['≥ 20 V', 20, 0]].forEach(function (band, i) {
      c.fillStyle = heatColor(band[1], band[2]);
      c.fillRect(lx + i * (lw / 5), ly, lw / 5, lh);
    });
    c.strokeStyle = '#334';
    c.strokeRect(lx, ly, lw, lh);
    c.fillStyle = '#1b2430';
    c.textAlign = 'center';
    ['≤ 0.5 V', '≤ 1 V', '4 mA', '10 mA', '≥ 20 V'].forEach(function (txt, i) {
      c.fillText(txt, lx + (i + 0.5) * (lw / 5), ly + 36);
    });
    c.fillText('|V_water − V_surface| and body current · 4 mA line', lx + lw / 2, ly + 54);
    window.__faultLegend = '4 mA line · yellow above 4 mA · red by 10 mA · dark red at or above 20 V';
    const steelOn = controls().pool === 'S';
    if (steelOn) {
      const ban = $('steelBan');
      if (ban) {
        ban.hidden = false;
        ban.textContent = 'Steel-wall results under revision - steel wall being re-modeled as bonded metal; values shown are not valid for decisions.';
      }
      if (window.__lookupResult) {
        window.__lookupResult.steelRevision = true;
        window.__lookupResult.reference = true;
      }
      map.reference = true;
    }
    if ((map.reference || steelOn) && typeof drawReferenceOverlay === 'function') drawReferenceOverlay(canvas);
    if ($('topTag')) $('topTag').textContent = 'WATER-TO-DECK · discrete lookup points';
    window.__topMap = { solved: true, fault: true, reference: !!map.reference, waterLabel: 'discrete lookup points, not an interpolated field' };
    return true;
  };

  function eraBuilds() {
    const builds = [];
    eraPack().rows.forEach(function (r) { if (builds.indexOf(r.build_era) < 0) builds.push(r.build_era); });
    return builds;
  }
  let eraUserCase = '';
  let eraSyncKey = '';
  function eraCaseLabel(rows, cs) {
    const row = rows.find(function (r) { return r.case === cs; });
    return (row && row.description) ? row.description : cs;
  }
  function pickEraCase(cases, rows) {
    const c = controls();
    const poolWord = { G: 'gunite', P: 'polymer', S: 'steel', F: 'fiberglass' }[c.pool] || '';
    let best = cases[0];
    let bestScore = -999;
    cases.forEach(function (cs) {
      const row = rows.find(function (r) { return r.case === cs; }) || {};
      const text = String(row.description || '').toLowerCase();
      let score = 0;
      if (poolWord && text.indexOf(poolWord) >= 0) score += 4;
      if (c.pool === 'S' && /steel/.test(text)) score += 4;
      if (c.deck === 'paver' && /paver/.test(text)) score += 2;
      if (c.deck === 'concrete' && /paver/.test(text)) score -= 2;
      if (c.bond === 'ring' && /ring/.test(text)) score += 1;
      if ((c.bond === 'grid3' || c.bond === 'paver3' || c.bond === 'wwm_bond') && /grid|mesh|slab/.test(text)) score += 1;
      if (score > bestScore) { bestScore = score; best = cs; }
    });
    return best;
  }
  function renderEra() {
    const build = ($('buildEra') || {}).value || '';
    const out = $('buildEraReadout');
    if (!build) { if (out) out.textContent = ''; eraUserCase = ''; eraSyncKey = ''; return false; }
    const rows = eraPack().rows.filter(function (r) { return r.build_era === build; });
    const cases = [];
    rows.forEach(function (r) { if (cases.indexOf(r.case) < 0) cases.push(r.case); });
    const caseSel = $('buildEraCase');
    const c = controls();
    const key = [build, c.pool, c.bond, c.deck].join('|');
    const keyChanged = key !== eraSyncKey;
    eraSyncKey = key;
    if (caseSel) {
      const matched = pickEraCase(cases, rows);
      const current = caseSel.value;
      const keep = (!keyChanged && cases.indexOf(current) >= 0) ? current : matched;
      caseSel.innerHTML = cases.map(function (cs) { return '<option value="' + esc(cs) + '">' + esc(eraCaseLabel(rows, cs)) + '</option>'; }).join('');
      caseSel.value = keep;
    }
    const cs = caseSel ? caseSel.value : cases[0];
    const caseRows = rows.filter(function (r) { return r.case === cs; });
    const points = [];
    caseRows.forEach(function (r) { if (points.indexOf(r.point) < 0) points.push(r.point); });
    fill($('touchPoint'), points, true);
    const paths = [];
    caseRows.filter(function (r) { return r.point === $('touchPoint').value; }).forEach(function (r) { if (paths.indexOf(r.path) < 0) paths.push(r.path); });
    fill($('touchPath'), paths.length ? paths : [caseRows[0].path], true);
    const row = caseRows.find(function (r) { return r.point === $('touchPoint').value && (r.path === $('touchPath').value || r.path === 'all'); }) || caseRows[0];
    const below = row.case === 'C06' || (row.estimate_flag === 'U' && Number(row.meter_20k_V) === 0);
    const bounding = row.estimate_flag === 'B' || row.case === 'CE07';
    let html = '<b>DRAFT</b> · ' + esc(row.case) + ' · flag ' + esc(row.estimate_flag);
    if (bounding) html += ' · <b>BOUNDING</b>';
    if (row.case === 'CE07') html += ' · CE07 fiberglass at 50% is BOUNDING';
    html += '<br>' + esc(row.description) + '<br>';
    if (below) html += 'Meter reading: <b>0 V</b><br>below solver noise<br>Body resistance, IEC 60479-1:2018: hand on deck <b>731 Ω</b> at 5% · <b>1,281 Ω</b> at 50%; hand in water <b>881 Ω</b> at 5% · <b>1,631 Ω</b> at 50%<br>';
    else {
      html += 'Meter reading on the 20 kΩ shunt: <b>' + row.meter_20k_V + ' V</b><br>' +
        'Open-circuit voltage: <b>' + row.Voc_V + ' V</b><br>' +
        'Voltage across the body: <b>' + row.Vbody_p5_V + ' V</b> at 5% · <b>' + row.Vbody_p50_V + ' V</b> at 50%<br>' +
        'Modeled body current: <b>' + row.mA_p5 + ' mA</b> at 5% · <b>' + row.mA_p50 + ' mA</b> at 50%<br>';
    }
    html += '<div class="flagfull" title="' + esc(row.era_flag) + '"><b>Era flag:</b> ' + esc(row.era_flag) + '</div>' +
      '<div class="flagfull" title="' + esc(row.nec_2023) + '"><b>NEC 2023 + TIA 70-23-9:</b> ' + esc(row.nec_2023) + '</div>' +
      '<div>' + esc(cleanNote(row.note) || '') + '</div>';
    if (out) out.innerHTML = html;
    if ($('touchReadout')) $('touchReadout').innerHTML = html;
    window.__lookupResult = {
      status: bounding ? 'bounding' : 'solved',
      label: bounding ? 'bounding only' : (below ? 'below mesh noise' : 'solved'),
      case: row.case,
      row: row,
      scale: 1,
      belowNoise: below,
      meter_V: below ? 0 : row.meter_20k_V,
      Voc_V: below ? 0 : row.Voc_V,
      Vbody_p5_V: below ? 0 : row.Vbody_p5_V,
      Vbody_p50_V: below ? 0 : row.Vbody_p50_V,
      mA_p5: below ? null : row.mA_p5,
      mA_p50: below ? null : row.mA_p50,
      Rbody_p5_ohm: row.Rbody_p5_ohm,
      Rbody_p50_ohm: row.Rbody_p50_ohm
    };
    window.__eraFlags = { era: row.era_flag, nec: row.nec_2023, case: row.case };
    const desc = String(row.description || '').toLowerCase();
    const poolWord = { G: 'gunite', P: 'polymer', S: 'steel', F: 'fiberglass' }[controls().pool] || '';
    const deckWord = controls().deck === 'paver' ? 'paver' : 'concrete';
    const poolMismatch = poolWord && desc.indexOf(poolWord) < 0 && !(controls().pool === 'S' && /steel/.test(desc));
    const deckMismatch = desc.indexOf('paver') >= 0 ? controls().deck !== 'paver' : (desc.indexOf('concrete') >= 0 && controls().deck !== 'concrete');
    if (poolMismatch || deckMismatch) {
      const message = 'Not solved for these exact conditions - showing reference case ' + row.description + ' (' + row.case + ')';
      window.__lookupResult.reference = true;
      window.__lookupResult.status = 'reference';
      window.__lookupResult.message = message;
      window.__lookupResult.note = 'Displayed case pool or deck differs from the selection. Values are for reference, not a result.';
      if (out) out.innerHTML = '<div class="refban"><b>' + esc(message) + '</b><br>' + esc(window.__lookupResult.note) + '</div>' + out.innerHTML;
    }
    return true;
  }

  function renderBatchPoints() {
    const R = self.FDRingPlacement;
    if (!R || !R.mapBatch2) return;
    const c = controls();
    const probe = R.mapBatch2(Object.assign({}, c, { touchPoint: 'v5_point_3ft_from_water', touchPath: 'water_to_deck_hand_on_deck' }));
    const rows = (R.batchRows && R.batchRows()) || [];
    const hit = R.mapCase(c);
    const cs = (hit && hit.case && String(hit.case).charAt(0) === 'B') ? hit.case : (probe && probe.case);
    if (!cs) return;
    const caseRows = rows.filter(function (r) { return r.case === cs; });
    if (!caseRows.length) return;
    const points = [];
    caseRows.forEach(function (r) { if (points.indexOf(r.point) < 0) points.push(r.point); });
    fill($('touchPoint'), points, true);
    const paths = [];
    caseRows.filter(function (r) { return r.point === $('touchPoint').value; }).forEach(function (r) { if (paths.indexOf(r.path) < 0) paths.push(r.path); });
    fill($('touchPath'), paths.length ? paths : [caseRows[0].path], true);
  }

  function renderHotTub() {
    const rows = tubPack().rows;
    const cases = [];
    rows.forEach(function (r) { if (cases.indexOf(r.case_id) < 0) cases.push(r.case_id); });
    const caseSel = $('hotTubCase');
    const pathSel = $('hotTubPath');
    if (!caseSel || !pathSel) return;
    if (!caseSel.options.length) {
      caseSel.innerHTML = cases.map(function (id) {
        const row = rows.find(function (r) { return r.case_id === id; });
        return '<option value="' + esc(id) + '">' + esc(row.surface_description) + '</option>';
      }).join('');
    }
    const paths = [];
    rows.filter(function (r) { return r.case_id === caseSel.value; }).forEach(function (r) { if (paths.indexOf(r.path_id) < 0) paths.push(r.path_id); });
    const keep = paths.indexOf(pathSel.value) >= 0 ? pathSel.value : paths[0];
    pathSel.innerHTML = paths.map(function (p) {
      const row = rows.find(function (r) { return r.case_id === caseSel.value && r.path_id === p; });
      return '<option value="' + esc(p) + '">' + esc(p + ' · ' + row.path_description) + '</option>';
    }).join('');
    pathSel.value = keep;
    const row = rows.find(function (r) { return r.case_id === caseSel.value && r.path_id === pathSel.value; });
    const out = $('hotTubReadout');
    if (!row || !out) return;
    out.innerHTML = '<b>DRAFT</b> · ' + esc(row.case_id) + ' · ' + esc(row.path_id) + '<br>' +
      esc(row.surface_description) + '<br>' +
      esc(row.path_description) + '<br>' +
      'Distance from spa: <b>' + row.dist_from_spa_ft + ' ft (' + row.dist_from_spa_m + ' m)</b><br>' +
      'Meter reading on the 20 kΩ shunt: <b>' + row.V_meter_20k_RMS_V + ' V</b><br>' +
      'Open-circuit voltage: <b>' + row.V_oc_RMS_V + ' V</b><br>' +
      'Voltage across the body: <b>' + row.V_body_5pct_RMS_V + ' V</b> at 5% · <b>' + row.V_body_50pct_RMS_V + ' V</b> at 50%<br>' +
      'Modeled body current: <b>' + row.I_body_5pct_mA + ' mA</b> at 5% · <b>' + row.I_body_50pct_mA + ' mA</b> at 50% · Pending review<br>' +
      'Flag: DRAFT · ' + esc(row.pedigree) + '<br>' +
      'NEC: VERIFY in NFPA LiNK. ' + esc(tubPack().nec || '');
    window.__hotTubResult = row;
    renderAssumptions();
  }

  const NOT = 'not stated in pack';
  function stated(text, yes, no) {
    const t = String(text || '').toLowerCase();
    if (no && no.some(function (p) { return t.indexOf(p) >= 0; })) return 'Not bonded';
    if (yes && yes.some(function (p) { return t.indexOf(p) >= 0; })) return 'Bonded';
    return NOT;
  }
  function line(label, value, tag) {
    return '<div><b>' + esc(label) + ':</b> ' + esc(value) + (tag ? ' · ' + esc(tag) : '') + '</div>';
  }
  function matrixHtml(items) {
    return items.map(function (it) { return line(it[0], it[1], it[2] || ''); }).join('');
  }
  function pathResistances(rows, p5, p50, contact5, contact50) {
    const seen = {};
    let html = '';
    (rows || []).forEach(function (r) {
      const key = (r.point || r.case_id || '') + ' · ' + (r.path || r.path_id || '');
      if (!key.trim() || seen[key]) return;
      seen[key] = true;
      html += line('Body resistance · ' + key, (r[p5] == null ? NOT : r[p5] + ' Ω') + ' at 5% · ' + (r[p50] == null ? NOT : r[p50] + ' Ω') + ' at 50%', 'handbook_screening');
      if (contact5) html += line('Foot / hand contact · ' + key, (r[contact5] == null ? NOT : r[contact5] + ' Ω') + (contact50 ? ' at 5% · ' + r[contact50] + ' Ω at 50%' : ''), contact50 ? 'calculated' : 'assumed');
    });
    return html || line('Body resistance', NOT);
  }
  function renderAssumptions() {
    const body = $('assumptionsBody');
    if (!body) return;
    const faultId = ($('faultCase') || {}).value || '';
    const eraBuild = ($('buildEra') || {}).value || '';
    const tubOpen = $('hotTubWrap') && $('hotTubWrap').style.display !== 'none';
    let html = '';
    let source = '';
    if (tubOpen && window.__hotTubResult) {
      const row = window.__hotTubResult;
      source = 'Hot tub lookup';
      const desc = row.surface_description + ' ' + row.case_id;
      html += '<div><b>Source:</b> ' + source + ' · ' + esc(row.case_id) + ' · ' + esc(row.path_id) + '</div>';
      html += '<h3>Grounding / bonding</h3>' + matrixHtml([
        ['Pool shell steel', NOT],
        ['Deck steel / mesh', NOT],
        ['#8 ring', NOT],
        ['Equipotential grid', stated(desc, ['bonded_grid', 'bonded equipotential'], ['unbonded'])],
        ['Water bond', 'Bonded', 'markdown: spa water bonded to house EGC / neutral'],
        ['Handrail', NOT],
        ['Ladder', NOT],
        ['Light niche', NOT],
        ['Pump / heater', NOT],
        ['Equipment-grounding conductor', 'Bonded', 'markdown: water bonded to house EGC / neutral'],
        ['Service neutral / NEV source', row.V_source_F0_baseline_totalRMS_NEV_V + ' V RMS', 'CSV V_source_F0_baseline_totalRMS_NEV_V'],
        ['Ground rod', NOT, 'markdown states a 5/8 in x 8 ft driven rod; bond status not stated']
      ]);
      const tubRows = ((self.FDLookupHotTub && self.FDLookupHotTub.rows) || []).filter(function (r) { return r.case_id === row.case_id; });
      const deckRho = {
        HT01_Unbonded_Concrete: '328.1 Ω·ft (100 Ω·m) damp concrete',
        HT02_Bonded_Grid_Concrete: '328.1 Ω·ft (100 Ω·m) concrete pad',
        HT03_Rubber_Mat_Dry: '3.28e9 Ω·ft (1e9 Ω·m) dry rubber',
        HT04_Rubber_Mat_Wet: '0.020 in splash film of 21.3 Ω·ft spa water on rubber',
        HT05_Wood_Deck_Dry: '3.28e8 Ω·ft (1e8 Ω·m) dry wood',
        HT06_Wood_Deck_Damp: '3,280.8 Ω·ft (1,000 Ω·m) damp wood'
      };
      html += '<h3>Impedances</h3>' +
        line('Thevenin V_oc', row.V_oc_RMS_V + ' V', 'calculated') +
        line('Z_s', row.Z_s_FEM_ohm + ' Ω', 'calculated') +
        pathResistances(tubRows, 'R_body_IEC_5pct_ohm', 'R_body_IEC_50pct_ohm', 'R_water_or_rim_extra_ohm') +
        line('20 kΩ meter shunt', '20 kΩ', 'CSV V_meter_20k_RMS_V') +
        line('Soil layer 1', row.soil_L1_ohm_ft + ' Ω·ft (' + row.soil_L1_ohm_m + ' Ω·m); depth 0–2.5 ft (0–0.76 m)', 'handbook_screening') +
        line('Soil layer 2', row.soil_L2_ohm_ft + ' Ω·ft (' + row.soil_L2_ohm_m + ' Ω·m); depth 2.5–10 ft (0.76–3.05 m)', 'handbook_screening') +
        line('Soil layer 3', row.soil_L3_ohm_ft + ' Ω·ft (' + row.soil_L3_ohm_m + ' Ω·m); depth 10–80 ft (3.05–24.4 m)', 'handbook_screening') +
        line('Deck / surface resistivity', deckRho[row.case_id] || NOT, deckRho[row.case_id] ? 'markdown' : '') +
        line('Water conductivity', '1,538 µS/cm, 21.3 Ω·ft (6.50 Ω·m)', 'markdown; fresh spa water');
      html += '<h3>Assumption flags</h3><div>' + esc(row.pedigree) + '</div><div>DRAFT · NEC: VERIFY in NFPA LiNK</div>';
    } else if (faultId) {
      const rows = faultRows(faultId);
      const row = rows.find(function (r) { return r.point === (($('touchPoint') || {}).value); }) || rows[0];
      if (!row) { body.innerHTML = 'Not solved for this combination'; return; }
      source = 'Fault lookup';
      const desc = row.description + ' ' + row.config;
      html += '<div><b>Source:</b> ' + source + ' · ' + esc(row.case) + '</div>';
      html += '<h3>Grounding / bonding</h3>' + matrixHtml([
        ['Pool shell steel', NOT],
        ['Deck steel / mesh', NOT],
        ['#8 ring', /ring/i.test(row.config) ? 'Bonded' : NOT, /ring/i.test(row.config) ? row.ring_placement : ''],
        ['Equipotential grid', /grid3/i.test(row.config) ? 'Bonded' : NOT],
        ['Water bond', 'Bonded', 'number pack: water bonded'],
        ['Handrail', 'Bonded', 'number pack: bonded-rail touch'],
        ['Ladder', NOT],
        ['Light niche', NOT],
        ['Pump / heater', /bonded pump|bonded heater/i.test(desc) ? 'Bonded' : NOT],
        ['Equipment-grounding conductor', row.egc === 'open' ? 'Open (fault)' : (row.egc === 'intact' ? 'Bonded' : NOT)],
        ['Service neutral / NEV source', '120 V L-N RMS', 'number pack; assumed Z_src 0.04 Ω'],
        ['Ground rod', NOT]
      ]);
      html += '<h3>Impedances</h3>' +
        line('Thevenin V_oc', row.Voc_V + ' V', 'calculated') +
        line('Z_s', row.Zs_ohm + ' Ω', 'calculated') +
        pathResistances(rows, 'Rbody_p5_ohm', 'Rbody_p50_ohm', 'Rcontact_p5_ohm', 'Rcontact_p50_ohm') +
        line('20 kΩ meter shunt', '20 kΩ', 'lookup meter_20k_V') +
        line('Soil layer 1', '5,906 Ω·ft (1,800 Ω·m); 0–2.5 ft (0–0.76 m)', 'number pack') +
        line('Soil layer 2', '3,937 Ω·ft (1,200 Ω·m); 2.5–10 ft (0.76–3.05 m)', 'number pack') +
        line('Soil layer 3', '13,123 Ω·ft (4,000 Ω·m); 10–100 ft (3.05–30.5 m)', 'number pack') +
        line('Deck material resistivity', deckText(row.deck_ohm_ft), 'lookup deck resistivity') +
        line('Water conductivity', row.fault === 'F2_LightWater' ? '21.3 Ω·ft (6.5 Ω·m); fault resistance 30 Ω assumed' : NOT, row.fault === 'F2_LightWater' ? 'number pack fresh pool water' : '');
      html += '<h3>Assumption flags</h3>' +
        line('Fault row', row.estimate_flag, row.basis) +
        line('EGC / clearing', cleanNote(row.note) || NOT, /VERIFY|assumed/i.test(row.note || '') ? 'VERIFY or assumed as stated' : '') +
        '<div>NEC: VERIFY in NFPA LiNK where the pack says VERIFY.</div>';
    } else if (eraBuild && window.__lookupResult && window.__lookupResult.row) {
      const row = window.__lookupResult.row;
      const solve = (eraPack().new_solves || []).find(function (s) { return s.case === row.case; });
      source = 'Code-era lookup';
      const text = [row.description, row.era_flag, row.build_era, solve && solve.basis, solve && solve.description].join(' ');
      html += '<div><b>Source:</b> ' + source + ' · ' + esc(row.case) + '</div>';
      html += '<h3>Grounding / bonding</h3>' + matrixHtml([
        ['Pool shell steel', /conductive shell bonded|gunite shell/i.test(text) ? 'Bonded' : (/nonconductive|fiberglass/i.test(text) ? 'Not modeled' : NOT)],
        ['Deck steel / mesh', stated(text, ['tied as perimeter', 'welded wire mesh tied', 'bonded 3 ft'], ['not tied', 'untied', 'deck unbonded', 'unbonded slab'])],
        ['#8 ring', /no ring|#8 ring/i.test(text) ? (/no ring|without.*ring/i.test(text) ? 'Not bonded' : 'Bonded') : NOT, row.ring_placement || ''],
        ['Equipotential grid', stated(text, ['bonded 3 ft', '3 ft grid', 'bonded grid'], ['without grid', 'no grid'])],
        ['Water bond', stated(text, ['water bonded'], ['missing water bond', 'no water bond'])],
        ['Handrail', NOT],
        ['Ladder', NOT],
        ['Light niche', NOT],
        ['Pump / heater', NOT],
        ['Equipment-grounding conductor', NOT],
        ['Service neutral / NEV source', '3.1495 V RMS multi-harmonic NEV', 'code-era pack'],
        ['Ground rod', NOT]
      ]);
      const sig = solve ? solve.sig_water : null;
      html += '<h3>Impedances</h3>' +
        line('Thevenin V_oc', row.Voc_V + ' V', row.estimate_flag === 'B' ? 'bounding; VERIFY' : 'calculated') +
        line('Z_s', row.Zs_ohm + ' Ω', /VERIFY/i.test(row.note || '') ? 'VERIFY' : 'calculated') +
        pathResistances((eraPack().rows || []).filter(function (r) { return r.case === row.case; }), 'Rbody_p5_ohm', 'Rbody_p50_ohm', 'Rcontact_p5_ohm', 'Rcontact_p50_ohm') +
        line('20 kΩ meter shunt', '20 kΩ', 'lookup') +
        line('Soil layer 1', '5,906 Ω·ft (1,800 Ω·m); depth ' + NOT, 'code-era number pack') +
        line('Soil layer 2', '3,937 Ω·ft (1,200 Ω·m); depth ' + NOT, 'code-era number pack') +
        line('Soil layer 3', '13,123 Ω·ft (4,000 Ω·m); depth ' + NOT, 'code-era number pack') +
        line('Deck material resistivity', deckText(row.deck_ohm_ft), 'lookup deck resistivity') +
        line('Water conductivity', sig == null ? NOT : (sig + ' S/m'), sig == null ? '' : 'solve sig_water');
      html += '<h3>Assumption flags</h3>' +
        line('Row flag', row.estimate_flag, row.basis) +
        line('Note', cleanNote(row.note) || NOT) +
        '<div>' + esc(row.era_flag) + '</div><div>' + esc(row.nec_2023) + '</div>';
    } else {
      const hit = window.__lookupResult;
      const row = hit && hit.row;
      if (!row) { body.innerHTML = '<b>DRAFT.</b> Not solved for this combination'; window.__assumptions = body.innerText; return; }
      const batch = String(row.case || '').charAt(0) === 'B';
      const solve = batch ? ((self.FDLookupBatch2 && self.FDLookupBatch2.solves) || []).find(function (s) { return s.case === row.case; }) : null;
      source = batch ? 'Batch 2 lookup' : 'Rev C lookup';
      const text = [row.description, row.basis, row.note, solve && solve.description, solve && solve.basis].join(' ');
      html += '<div><b>Source:</b> ' + source + ' · ' + esc(row.case) + '</div>';
      html += '<h3>Grounding / bonding</h3>' + matrixHtml([
        ['Pool shell steel', NOT],
        ['Deck steel / mesh', NOT],
        ['#8 ring', /#8 ring|ring/i.test(text) ? (/broken|partial/i.test(text) ? 'Not bonded' : 'Bonded') : NOT, row.ring_placement || ''],
        ['Equipotential grid', /grid/i.test(text) ? 'Bonded' : NOT],
        ['Water bond', /missing water bond/i.test(text) ? 'Not bonded' : NOT],
        ['Handrail', /unbonded rail|unbonded handrail/i.test(text) ? 'Not bonded' : NOT],
        ['Ladder', /unbonded rail, ladder/i.test(text) ? 'Not bonded' : NOT],
        ['Light niche', /light niche/i.test(text) ? 'Not bonded' : NOT],
        ['Pump / heater', /pump pad/i.test(text) ? 'Not bonded' : NOT],
        ['Equipment-grounding conductor', NOT],
        ['Service neutral / NEV source', NOT],
        ['Ground rod', NOT]
      ]);
      html += '<h3>Impedances</h3>' +
        line('Thevenin V_oc', row.Voc_V == null ? NOT : row.Voc_V + ' V', row.Voc_V == null ? '' : 'calculated') +
        line('Z_s', row.Zs_ohm == null ? NOT : row.Zs_ohm + ' Ω', row.Zs_ohm == null ? '' : 'calculated') +
        pathResistances(batch ? ((self.FDLookupBatch2 && self.FDLookupBatch2.rows) || []).filter(function (r) { return r.case === row.case; }) : [row], 'Rbody_p5_ohm', 'Rbody_p50_ohm', 'Rcontact_p5_ohm', 'Rcontact_p50_ohm') +
        line('20 kΩ meter shunt', '20 kΩ', 'lookup') +
        line('Soil layers', /ohm-ft/.test(row.description || '') ? row.description : NOT) +
        line('Deck material resistivity', row.deck_ohm_ft == null ? NOT : deckText(row.deck_ohm_ft), row.deck_ohm_ft == null ? '' : 'lookup deck resistivity') +
        line('Water conductivity', solve && solve.sig_water != null ? solve.sig_water + ' S/m' : NOT, solve && solve.sig_water != null ? 'batch2 solve sig_water' : '');
      html += '<h3>Assumption flags</h3>' + line('Row flag', row.estimate_flag || NOT, row.basis || '') + line('Note', cleanNote(row.note) || NOT);
      if (row.estimate_flag === 'B') html += '<div>BOUNDING ONLY</div>';
    }
    body.innerHTML = html;
    window.__assumptions = body.innerText;
  }

  function boot() {
    const faultSel = $('faultCase');
    if (faultSel && faultSel.options.length < 2) {
      const cases = [];
      faultPack().rows.forEach(function (r) { if (cases.indexOf(r.case) < 0) cases.push(r.case); });
      cases.forEach(function (id) {
        const row = faultPack().rows.find(function (r) { return r.case === id; });
        const opt = document.createElement('option');
        opt.value = id;
        opt.textContent = id + ' · ' + row.description;
        opt.title = row.description + ' · ' + row.nec_2023;
        faultSel.appendChild(opt);
      });
    }
    const eraSel = $('buildEra');
    if (eraSel && eraSel.options.length < 2) {
      eraBuilds().forEach(function (b) {
        const opt = document.createElement('option');
        opt.value = b;
        opt.textContent = b;
        opt.title = b;
        eraSel.appendChild(opt);
      });
    }
    const prev = window.__renderTouchLookup;
    let railWas = !!($('rail') && $('rail').checked);
    window.__renderTouchLookup = function () {
      if (window.__redrawing) {
        hideDepths();
        const modeOn = !!(($('buildEra') || {}).value || ($('faultCase') || {}).value);
        const keepPoint = (modeOn && window.__pendingPoint) || (($('touchPoint') || {}).value || '');
        const keepPath = (modeOn && window.__pendingPath) || (($('touchPath') || {}).value || '');
        if (typeof prev === 'function') prev();
        if (($('buildEra') || {}).value) {
          renderEra();
          if (keepPoint && $('touchPoint') && [...$('touchPoint').options].some(o => o.value === keepPoint)) $('touchPoint').value = keepPoint;
          if (keepPath && $('touchPath') && [...$('touchPath').options].some(o => o.value === keepPath)) $('touchPath').value = keepPath;
          renderEra();
        } else if (($('faultCase') || {}).value) {
          renderFault();
          if (keepPoint && $('touchPoint') && [...$('touchPoint').options].some(o => o.value === keepPoint)) $('touchPoint').value = keepPoint;
          if (keepPath && $('touchPath') && [...$('touchPath').options].some(o => o.value === keepPath)) $('touchPath').value = keepPath;
          renderFault();
        }
        renderAssumptions();
        return;
      }
      hideDepths();
      const railNow = !!($('rail') && $('rail').checked);
      const railEdge = railNow !== railWas;
      railWas = railNow;
      const modeOn = !!(($('buildEra') || {}).value || ($('faultCase') || {}).value);
      const keepPoint = railEdge ? '' : ((modeOn && window.__pendingPoint) || (($('touchPoint') || {}).value || ''));
      const keepPath = railEdge ? '' : ((modeOn && window.__pendingPath) || (($('touchPath') || {}).value || ''));
      if (typeof prev === 'function') prev();
      if (($('buildEra') || {}).value) {
        renderEra();
        if (keepPoint && $('touchPoint') && [...$('touchPoint').options].some(o => o.value === keepPoint)) $('touchPoint').value = keepPoint;
        if (keepPath && $('touchPath') && [...$('touchPath').options].some(o => o.value === keepPath)) $('touchPath').value = keepPath;
        renderEra();
      } else if (($('faultCase') || {}).value) {
        renderFault();
        if (keepPoint && $('touchPoint') && [...$('touchPoint').options].some(o => o.value === keepPoint)) $('touchPoint').value = keepPoint;
        if (keepPath && $('touchPath') && [...$('touchPath').options].some(o => o.value === keepPath)) $('touchPath').value = keepPath;
        renderFault();
        if (!window.__redrawing && typeof refresh === 'function') {
          window.__redrawing = true;
          refresh();
          window.__redrawing = false;
        }
      } else {
        window.__faultMap = null;
        setWaterDeckWarn(0);
        renderBatchPoints();
        const railChoseHandrail = !!($('rail') && $('rail').checked && $('touchPoint') && $('touchPoint').value === 'floating_handrail' && keepPoint && keepPoint !== 'floating_handrail');
        if (!railChoseHandrail && keepPoint && $('touchPoint') && [...$('touchPoint').options].some(o => o.value === keepPoint)) $('touchPoint').value = keepPoint;
        renderBatchPoints();
        if (keepPath && $('touchPath') && [...$('touchPath').options].some(o => o.value === keepPath)) $('touchPath').value = keepPath;
        const R = self.FDRingPlacement;
        if (R && R.mapCase) {
          const c = controls();
          c.touchPoint = ($('touchPoint') || {}).value;
          c.touchPath = ($('touchPath') || {}).value;
          const hit = R.mapCase(c);
          if (hit && hit.row && String(hit.case).charAt(0) === 'B') {
            window.__lookupResult = hit;
            const out = $('touchReadout');
            if (out) {
              const bound = hit.bounding ? ' · <b>BOUNDING ONLY</b>' : '';
              out.innerHTML = '<b>DRAFT</b> · ' + esc(hit.case) + ' · flag ' + esc(hit.row.estimate_flag) + bound + '<br>' +
                'Touch point: ' + esc(POINT[hit.row.point] || hit.row.point) + '<br>' +
                'Meter reading on the 20 kΩ shunt: <b>' + hit.meter_V + ' V</b><br>' +
                'Open-circuit voltage: <b>' + hit.Voc_V + ' V</b><br>' +
                'Voltage across the body: <b>' + hit.Vbody_p5_V + ' V</b> at 5% · <b>' + hit.Vbody_p50_V + ' V</b> at 50%<br>' +
                'Modeled body current: <b>' + hit.mA_p5 + ' mA</b> at 5% · <b>' + hit.mA_p50 + ' mA</b> at 50%' + ((/ladder|niche|pump/.test(String(hit.row.point || ''))) ? ' · Pending review' : '') + '<br>' +
                (hit.row.sens_body_581_ohm_mA_p5 ? 'Body 581 ohm sensitivity: <b>' + hit.row.sens_body_581_ohm_mA_p5 + ' mA</b> at 5%<br>' : '') +
                ((hit.row.point === 'unbonded_light_niche' && Number(hit.meter_V) === 0) ? 'Pending review. This 0 V light-niche reading is not a safe reading.<br>' : '') +
                'NEC 2023 680.26: ' + esc(hit.row.nec_2023) + '<br>' +
                'Basis: ' + esc(cleanNote(hit.row.basis)) + (hit.row.note ? '<br>' + esc(cleanNote(hit.row.note)) : '');
            }
          }
        }
      }
      renderAssumptions();
    };
    ['faultCase', 'buildEra', 'buildEraCase', 'missingWaterBond', 'partialRing', 'partialFine', 'unbondedMetal', 'touchPoint', 'touchPath'].forEach(function (id) {
      const el = $(id);
      if (!el) return;
      const save = function () {
        window.__pendingPoint = ($('touchPoint') || {}).value || '';
        window.__pendingPath = ($('touchPath') || {}).value || '';
      };
      el.addEventListener('input', save);
      el.addEventListener('change', function () {
        save();
        if (id === 'buildEraCase') eraUserCase = el.value;
        if (id === 'buildEra') eraUserCase = '';
        window.__renderTouchLookup();
        setTimeout(function () { window.__renderTouchLookup(); }, 0);
      });
    });
    ['hotTubCase', 'hotTubPath'].forEach(function (id) {
      const el = $(id);
      if (el) el.addEventListener('change', renderHotTub);
    });
    document.querySelectorAll('.tabs button').forEach(function (b) {
      b.addEventListener('click', function () {
        const tub = b.dataset.tab === 'tub';
        const wrap = $('hotTubWrap');
        const main = document.querySelector('main');
        const v4 = $('v4wrap');
        if (wrap) wrap.style.display = tub ? 'block' : 'none';
        if (tub) {
          if (main) main.style.display = 'none';
          if (v4) v4.classList.remove('on');
          document.querySelectorAll('.tabs button').forEach(function (x) { x.classList.toggle('on', x === b); });
          renderHotTub();
        } else {
          renderAssumptions();
        }
      });
    });
    renderHotTub();
    renderHypothesis();
    window.__renderTouchLookup();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
