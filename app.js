/* Field Data app - screens. DRAFT. */
(function () {
  'use strict';
  const C = self.FDCore, D = self.FDDB, Z = self.FDZip;
  const $ = (s, el) => (el || document).querySelector(s);
  const main = () => $('#main');
  const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let V = null;            // { meta, state, records }
  let kp = null;           // open keypad
  let sheet = null;        // open bottom sheet
  let lastSaved = null;
  let afterRender = null, lastHash = null;

  const STEPS = [
    { id: 'site', label: 'Site' }, { id: 'gear', label: 'Gear' }, { id: 'taps', label: 'Taps' },
    { id: 'clamp', label: '6417' }, { id: 'ref', label: 'Reference' }, { id: 'locs', label: 'Locations' },
    { id: 'gnd', label: '4620' }, { id: 'iso', label: 'Isolator' }, { id: 'review', label: 'Review' }, { id: 'export', label: 'Export' },
  ];
  const WHY = {
    site: 'Use a site code, not an address. Record the pool shell, bonding, deck, and water so 20 k\u03a9 and 300 \u03a9 readings can be judged against the right source impedance.',
    gear: 'Check off what is on the truck. Sections that need missing gear are skipped with the reason, and you can still measure anyway. Lead zero and the noise floor tell you what a small reading means.',
    taps: 'Measure each shunt tap once with leads on. Rotary dial: Pos 0 OPEN (Voc); Pos 7 20 kΩ (banana-plug J11); Pos 6 10 kΩ (J10); Pos 5 3 kΩ (J9); Pos 4 2 kΩ (no banana-plug tap); Pos 3 1 kΩ (J8); Pos 2 500 Ω (J7); Pos 1 200 Ω (J6); Pos 8 EXT R (J14/J15, 300 Ω diagnostic shunt); Pos 9 OPEN (spare). Read Voc first with the Fluke 87V alone. Always record the voltage and the measured shunt current (mA) at Pos 7 (20 kΩ), Pos 2 (500 Ω) and Pos 8 (300 Ω). Record the other positions as needed, stepping down from Pos 6 to Pos 1; mark any skipped position with a reason.',
    ref: 'Drive two remote-earth probes, R1 and R2, about 25 ft (7.6 m) apart. Measure each probe voltage independently. Difference = |V_R1 − V_R2| / the larger of |V_R1| and |V_R2| × 100. Tie the probes together only if the difference is 2% or less; otherwise move both farther out and repeat.',
    locs: 'Number the locations in walk order. Use centerline stations at 1, 2, 3, 5, 8 ft (0.30\u20132.44 m) and mid-span deck touch points between bonding ties / corners.',
    loc: 'Pick the deck distance for this point, then read Voc and each tap. Photos are tied to this location.',
    pt: 'Read Voc first with the Fluke alone, then each tap from 20 k\u03a9 down. Flags are warnings only; the reading is always kept.',
    gnd: 'Only if the 4620 is on site. Wenner uses two orthogonal lines at a = 2, 5, 10, 20, 40 ft (0.61–12.19 m). Apparent resistivity is ρ = 2π·a·R in Ω·ft (Ω·m). Fall of potential (IEEE 81-2025): place the current probe 5–10 times the largest dimension of the electrode or grid under test away. Read at 52%, 62% and 72% of that distance; the 52% and 72% readings should be within 3% of the 62% reading. Otherwise move the current probe farther out and repeat. The 62% rule assumes fairly uniform soil and no external ground connections.',
    clamp: 'C1 service GEC; C2 pool pump / heater #8 bonding conductor; C3 metallic water-pipe jumper / intersystem bonding bus; C4 utility pole or pad-transformer ground; C5 CATV / communications shield. Record resistance (Ω) and current (mA) at every station.',
    iso: 'Check the utility neutral isolator and every CATV, coax, telecom, or metallic-pipe bypass. A clean isolator can still leave neighborhood NEV on the bond if a shield or pipe is connected.',
    review: 'One list of everything still open before leaving the site: skipped items, flags, blanks and edits.',
    export: 'Export after every few locations and before you leave. Share the zip to the job folder in Drive.',
  };

  // ---------- routing ----------
  function route() {
    const h = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    return { v: h[0] === 'v' ? h[1] : null, screen: h[0] === 'v' ? (h[2] || 'site') : 'home', a: h[3], b: h[4] };
  }
  function go(path) { location.hash = '#/' + path; }
  async function render() {
    const r = route();
    closeSheet(true);
    const sameScreen = location.hash === lastHash;
    if (!sameScreen) hideToast();
    if (r.v && (!V || V.meta.visit_id !== r.v)) await loadVisit(r.v);
    if (!r.v) V = null;
    if (r.v && !V) { go(''); return; }
    const fn = SCREENS[r.screen] || SCREENS.home;
    $('#hdr-visit').textContent = V ? V.meta.visit_id : 'Visits';
    $('#hdr-site').textContent = V ? (siteVal('site_id') || '') : '';
    const mapLink = $('#heatmap');
    if (mapLink) {
      mapLink.setAttribute('aria-label', 'Open in Pool Heat Map');
      if (V) {
        const hand = persistCurrentHeatmapHandoff();
        mapLink.href = hand ? hand.url : C.HEATMAP_HTML;
      } else mapLink.href = C.HEATMAP_HTML;
    }
    if (V) {
      try { localStorage.setItem('fieldDataApp.lastScreen.' + V.meta.visit_id, r.screen + (r.a ? '/' + r.a : '') + (r.b ? '/' + r.b : '')); } catch (e) { /* quota */ }
    }
    $('#steps').innerHTML = V ? STEPS.map(s => '<button class="step' + (activeStep(r.screen) === s.id ? ' on' : '') + '" data-go="v/' + V.meta.visit_id + '/' + s.id + '">' + esc(s.label) + '</button>').join('') : '';
    $('#steps').hidden = !V || r.screen === 'pt';
    afterRender = null;
    const html = fn(r);
    main().innerHTML = html;
    if (afterRender) afterRender();
    const on = $('#steps .step.on'), bar = $('#steps');
    if (on) bar.scrollLeft = on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2;
    if (location.hash !== lastHash) { window.scrollTo(0, 0); lastHash = location.hash; }
    await restoreTextDrafts();
    sessionStorage.setItem('fd_route', location.hash);
    updateSaved();
  }
  function activeStep(s) { return s === 'loc' || s === 'pt' ? 'locs' : s === 'hist' ? 'review' : s; }

  async function loadVisit(id) {
    const meta = await D.get('visits', id);
    if (!meta) { V = null; return; }
    const records = await D.visitRecords(id);
    V = { meta, records, state: C.buildState(records) };
    if (C.needsExampleFill(meta, V.state)) await applyExampleSeed();
    persistCurrentHeatmapHandoff();
  }
  function visitMetaForHandoff() {
    return Object.assign({}, V.meta, { label: siteVal('site_id') || V.meta.label });
  }
  function persistCurrentHeatmapHandoff() {
    if (!V) return null;
    return C.persistHeatmapHandoff(localStorage, S(), visitMetaForHandoff());
  }
  async function remainingVisitHandoffs() {
    const vs = await D.listVisits();
    const remaining = [];
    for (const meta of vs) {
      const records = await D.visitRecords(meta.visit_id);
      remaining.push({
        meta,
        state: C.buildState(records),
        updatedAt: records.length ? records[records.length - 1].ts : meta.created,
      });
    }
    return remaining;
  }
  async function refreshHeatmapHandoffAfterDelete(deletedId) {
    const current = C.readHeatmapHandoff(localStorage);
    const remaining = await remainingVisitHandoffs();
    if (!remaining.length || (current && current.visitId === deletedId) || (current && current.params && current.params.visit === deletedId)) {
      C.persistHeatmapHandoff(localStorage, null, null, remaining);
    }
  }
  async function rec(fields) {
    const r = await D.append(V.meta.visit_id, fields);
    V.records.push(r);
    V.state = C.buildState(V.records);
    lastSaved = r.ts;
    updateSaved();
    if (fields.field === 'site.site_id') { V.meta.label = fields.value; await D.putVisit(V.meta); }
    persistCurrentHeatmapHandoff();
    return r;
  }
  function updateSaved() {
    const el = $('#saved');
    if (!V) { el.textContent = ''; return; }
    const last = lastSaved || (V.records.length ? V.records[V.records.length - 1].ts : null);
    el.textContent = last ? 'Saved ' + C.fmtET(last).replace(/^[A-Za-z]+ \d+, /, '') : 'Nothing saved yet';
  }

  // ---------- value helpers ----------
  const S = () => V.state;
  function val(key) { const f = S().fields[key]; return f && f.value !== null ? f.value : ''; }
  function siteVal(k) { return V ? val('site.' + k) : ''; }
  function skipOf(key) { return C.skipFor(S(), key); }
  function fmtValue(key, kind) {
    const f = S().fields[key];
    if (!f || f.value === null || f.value === '') return '';
    const v = Number(f.value);
    if (kind === 'volts') return C.fmtV(v);
    if (kind === 'ma') return fmtMA(v);
    if (kind === 'ft') return C.fmtFt(v);
    if (kind === 'in') return C.fmtIn(v);
    if (kind === 'ohm') return v + ' \u03a9';
    if (kind === 'f') return v.toFixed(0) + ' \u00b0F (' + ((v - 32) * 5 / 9).toFixed(1) + ' \u00b0C)';
    if (kind === 'a') return v + ' A';
    if (kind === 'hz') return v + ' Hz';
    return String(f.value);
  }
  const fmtMA = v => (Math.abs(v) < 1 ? v.toFixed(4) : v.toFixed(3)) + ' mA';
  // Plain label for a stored field key, e.g. "L1 · 1 ft · 1 kΩ Vsh"
  function keyLabel(k) {
    const m = /^pt\.(L\d+)\.(\d+)(?:\.(T\w+))?\.?(\w+)?$/.exec(k);
    if (m) {
      const t = C.TAPS.find(x => x.code === m[3]);
      const f = { vsh_v: 'Vsh', i_ma: 'current', voc_v: 'Voc' }[m[4]] || m[4] || 'all readings';
      return m[1] + ' · ' + m[2] + ' ft' + (t ? ' · ' + t.label : '') + ' ' + f;
    }
    const sec = C.SECTIONS.find(x => x.prefix === k); if (sec) return sec.label;
    if (/^pt\.L\d+$/.test(k)) return 'All readings at ' + k.slice(3);
    const s300 = /^pt\.(L\d+)\.(\d+)\.shunt300_(vsh_v|i_ma)$/.exec(k);
    if (s300) return s300[1] + ' · ' + s300[2] + ' ft · 300 \u03a9 ' + (s300[3] === 'i_ma' ? 'current' : 'Vsh');
    return k.replace(/^(\w+)\./, (a, b) => ({ site: 'Site ', equip: 'Gear ', pre: 'Pre-check ', tap: 'Tap ', ref: 'Reference ', loc: 'Location ', gnd: '4620 ', clamp: '6417 ', iso: 'Isolator ', notes: 'Notes ' }[b] || a)).replace(/[._]/g, ' ');
  }
  function editCount(key) { return Math.max(0, (S().history[key] || []).filter(r => r.kind === 'set' || r.kind === 'void').length - 1); }

  // ---------- field widgets ----------
  function numField(key, label, kind, opts) {
    opts = opts || {};
    const sk = skipOf(key);
    const shown = sk ? '<span class="nm">Not measured \u2013 ' + esc(C.skipText(sk)) + '</span>' : (fmtValue(key, kind) || '<span class="blank">tap to enter</span>');
    const ed = editCount(key);
    const note = opts.note ? '<div class="fnote">' + opts.note + '</div>' : '';
    return '<div class="frow' + (sk ? ' skipped' : '') + '"><button class="fbtn" data-num="' + esc(key) + '" data-kind="' + kind + '" data-label="' + esc(label) + '"' + (opts.locked ? ' disabled' : '') + '>' +
      '<span class="flabel">' + esc(label) + '</span><span class="fval">' + shown + '</span></button>' +
      '<button class="fmenu" data-menu="' + esc(key) + '" aria-label="More for ' + esc(label) + '">\u22ef' + (ed ? '<small>' + ed + '</small>' : '') + '</button></div>' + note;
  }
  function textField(key, label, opts) {
    opts = opts || {};
    const sk = skipOf(key);
    return '<label class="tlabel">' + esc(label) + '</label><input class="tin" type="' + (opts.type || 'text') + '" data-text="' + esc(key) + '" value="' + esc(val(key)) + '"' +
      (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : '') + (sk || opts.locked ? ' disabled' : '') + ' autocomplete="off">' +
      (opts.note ? '<div class="fnote">' + opts.note + '</div>' : '');
  }
  function chips(key, label, options, opts) {
    opts = opts || {};
    const cur = val(key);
    return (label ? '<div class="tlabel">' + esc(label) + '</div>' : '') + '<div class="chips">' + options.map(o => {
      const v = typeof o === 'string' ? o : o.v, l = typeof o === 'string' ? o : o.l;
      return '<button class="chip' + (String(cur) === String(v) ? ' on' : '') + '" data-chip="' + esc(key) + '" data-v="' + esc(v) + '"' + (opts.locked ? ' disabled' : '') + '>' + esc(l) + '</button>';
    }).join('') + '</div>';
  }
  function why(id) { return '<p class="why"><b>Why this step:</b> ' + esc(WHY[id]) + '</p>'; }
  function rotaryMapHtml() {
    return '<div class="rotmap">' + C.ROTARY_POSITIONS.map(p =>
      '<div class="rotrow' + (p.pool_target ? ' targettap' : '') + '"><b>Pos ' + p.pos + '</b><span>' + esc(p.label) + (p.pool_target ? ' \u00b7 Pool 0.5 V target' : '') + '</span></div>').join('') + '</div>';
  }
  function sectionBanner(prefix) {
    const sk = skipOf(prefix);
    const sec = C.SECTIONS.find(s => s.prefix === prefix);
    if (sk) return '<div class="banner skip"><div><b>Section skipped.</b> ' + esc(C.skipText(sk)) + (sk.auto ? ' (from the gear checklist)' : '') +
      '</div><button class="btn" data-unskip="' + prefix + '">Measure anyway</button></div>';
    return '<div class="secbar"><button class="btn ghost" data-skip="' + prefix + '" data-skiplabel="' + esc(sec ? sec.label : prefix) + '">Skip this section</button></div>';
  }
  function navBar(prev, next) {
    return '<div class="navbar">' + (prev ? '<button class="btn ghost" data-go="' + prev + '">\u2190 Back</button>' : '<span></span>') +
      (next ? '<button class="btn primary" data-go="' + next + '">Next \u2192</button>' : '<span></span>') + '</div>';
  }
  const vp = s => 'v/' + V.meta.visit_id + '/' + s;

  // ---------- screens ----------
  const SCREENS = {};
  SCREENS.home = function () {
    setTimeout(fillHome, 0);
    return '<h1>Field visits</h1><p class="why">Pool and stray-voltage field readings. Everything is saved on this phone as you type, and works with no signal.</p>' +
      '<button class="btn primary big" data-act="new">+ New visit</button><button class="btn" data-act="newex">+ Practice visit (EXAMPLE data)</button>' +
      fieldGuideButtons() + heatmapButton(false) + '<div id="vlist" class="list"></div><div id="storage" class="small"></div>';
  };
  function fieldGuideButtons() {
    const href = C.FIELD_GUIDE_PDF;
    return '<div class="guidebtns"><a class="btn" href="' + href + '" target="_blank" rel="noopener">Field Guide (PDF)</a>' +
      '<a class="btn ghost" href="' + href + '" download="Pool_Shock_Site_Field_Testing_Guide.pdf">Download Field Guide</a></div>';
  }
  function heatmapButton(withVisit) {
    return '<button class="btn" data-act="heatmap" data-visit="' + (withVisit ? '1' : '0') + '">Open in Pool Heat Map</button>';
  }
  function openHeatmap(withVisit) {
    let url = C.HEATMAP_HTML;
    if (withVisit && V) {
      const hand = persistCurrentHeatmapHandoff();
      url = hand ? hand.url : C.HEATMAP_HTML;
    } else {
      const stored = C.readHeatmapHandoff(localStorage);
      if (stored && stored.params) {
        const qs = Object.keys(stored.params).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(stored.params[k])).join('&');
        url = C.HEATMAP_HTML + (qs ? '?' + qs : '');
      }
    }
    window.open(url, '_blank', 'noopener');
  }
  async function fillHome() {
    await fillEmptyPracticeVisits();
    const vs = await D.listVisits();
    const el = $('#vlist'); if (!el) return;
    el.innerHTML = vs.length ? vs.map(v => '<div class="vrow"><button class="litem" data-go="v/' + v.visit_id + '/site"><b>' + esc(v.label || '(no site code yet)') + '</b><span>' + esc(v.visit_id) + ' \u00b7 started ' + esc(C.fmtET(v.created)) + (v.example ? ' \u00b7 EXAMPLE' : '') + '</span></button><button class="vdel" data-delvisit="' + esc(v.visit_id) + '" aria-label="Delete visit ' + esc(v.label || v.visit_id) + '">Delete</button></div>').join('') : '<p class="small">No visits on this phone yet.</p>';
    const st = $('#storage');
    if (navigator.storage && navigator.storage.estimate) {
      const e = await navigator.storage.estimate();
      const p = navigator.storage.persisted ? await navigator.storage.persisted() : false;
      st.innerHTML = 'Storage: ' + (p ? '<b>persistent</b> (the phone will not clear it on its own)' : '<b>not yet persistent</b> \u2013 install to the home screen and allow it') +
        '. Used ' + ((e.usage || 0) / 1048576).toFixed(1) + ' MB of about ' + ((e.quota || 0) / 1073741824).toFixed(1) + ' GB.';
    }
  }

  SCREENS.site = function () {
    const sid = val('site.site_id');
    const addr = /\d+\s+[A-Za-z]+.*\b(st|street|rd|road|ave|avenue|dr|drive|ln|lane|blvd|ct|court|way|hwy|pkwy|cir|circle|pl|place|trl|trail)\b/i.test(sid);
    return '<h1>Site and visit</h1>' + why('site') + '<p class="small">' + esc(C.PROCEDURE_ORDER) + '</p>' +
      textField('site.site_id', 'Site code', { placeholder: 'e.g. EXAMPLE-01', note: addr ? '<span class="warn">This looks like an address. Use a site code instead.</span>' : '' }) +
      textField('site.job_no', 'Job no.') +
      numField('site.visit_no', 'Visit number at this site', 'count') +
      textField('site.visit_date', 'Visit date', { type: 'date' }) +
      textField('site.engineer', 'Engineer') +
      chips('site.pool_type', 'Pool type', ['Residential in-ground', 'Commercial', 'Spa / hot tub', 'Above-ground', 'Other']) +
      chips('site.pool_shell', 'Pool shell / wall type', C.POOL_SHELLS.map(s => ({ v: s.code, l: s.label }))) +
      chips('site.pool_bonding', 'Bonding', C.POOL_BONDING.map(s => ({ v: s.code, l: s.label }))) +
      chips('site.deck_type', 'Deck type', C.POOL_DECK.map(s => ({ v: s.code, l: s.label }))) +
      chips('site.water_type', 'Pool water', C.POOL_WATER.map(s => ({ v: s.code, l: s.label }))) +
      soilZonePanel() +
      poolGuidanceBanner() +
      chips('site.construction_status', 'Construction (how known)', ['Observed', 'Documented', 'Inferred', 'Unknown']) +
      chips('site.condition', 'Deck condition for this visit', [{ v: 'wet', l: 'Wet' }, { v: 'dry', l: 'Dry' }]) +
      '<div class="fnote">Used for every point unless a point has its own wet or dry setting.</div>' +
      chips('site.weather_go', 'Fair-weather go / no-go', [{ v: 'Y', l: 'Go — fair weather' }, { v: 'N', l: 'No-go' }]) +
      numField('site.air_temp_f', 'Air temperature', 'f') +
      chips('site.rain_lightning', 'Rain or lightning', [{ v: 'N', l: 'None' }, { v: 'Y', l: 'Rain or lightning' }]) +
      numField('site.pool_length_ft', 'Pool length', 'ft') +
      numField('site.pool_width_ft', 'Pool width', 'ft') +
      textField('site.code_edition', 'Code edition in force', { placeholder: 'e.g. NEC 2023' }) +
      chips('site.build_era', 'Build era', C.BUILD_ERAS.map(s => ({ v: s.code, l: s.label }))) +
      chips('site.water_bond', 'Water-bond status', [{ v: 'present', l: 'Present' }, { v: 'absent', l: 'Absent' }, { v: 'unknown', l: 'Unknown' }]) +
      chips('site.unbonded_metal', 'Unbonded metal', [{ v: 'Y', l: 'Yes' }, { v: 'N', l: 'No' }, { v: 'unknown', l: 'Unknown' }]) +
      chips('site.pump_gfci', 'Pump GFCI', [{ v: 'present', l: 'Present' }, { v: 'absent', l: 'Absent' }, { v: 'unknown', l: 'Unknown' }]) +
      '<details><summary>Build era and NEC 680.26</summary><p class="small">Build era and NEC 680.26 (NEC: VERIFY in NFPA LiNK). Pre-2005: no perimeter bonding requirement recorded (NEC: VERIFY in NFPA LiNK). 2005: perimeter bonding introduced (NEC: VERIFY in NFPA LiNK). 2008–2020 and NEC 2023 before TIA 70-23-9: single bare solid #8 AWG copper ring, 18–24 in (450–600 mm) from the inside wall, 4–6 in (100–150 mm) below subgrade; water bond of at least 9 in² (5,800 mm²) from 2008 (NEC: VERIFY in NFPA LiNK). NEC 2023 + TIA 70-23-9: paved perimeter needs a bonded grid or mesh no deeper than 6 in (150 mm) below finished grade, 680.26(B)(2)(a); a #8 ring is allowed only on unpaved areas without direct swimmer access, 18–24 in (450–600 mm) from the inside wall and 4–6 in (100–150 mm) below finished grade, 680.26(B)(2)(b)(1) (NEC: VERIFY in NFPA LiNK). Flag each build against the code of its build era and against current code.</p>' + buildEraFlags() + '</details>' +
      (val('site.pool_type') === 'Spa / hot tub' ? '<p class="small">Spa / hot tub: record dry and wet readings from spa water to the surrounding surface, and from spa water to the rim, steps and any metal. A wet rubber mat or damp wood deck does not isolate.</p><p class="small">Spa pairs: Spa water–surrounding surface; spa water to the rim, steps and any metal.</p>' : '') +
      '<details><summary>Glossary</summary><p class="small">Defined terms: stray voltage = any unwanted voltage during normal operation; NEV = neutral-to-earth voltage; contact voltage = voltage caused by a fault; touch voltage = voltage between the two points a person touches; Voc = open-circuit voltage; Vsh = loaded voltage across the selected shunt.</p></details>' +
      textField('site.address', 'Address (optional, never used in file names)') +
      textField('notes.site', 'Site notes') +
      navBar('', vp('gear')) +
      '<button class="btn danger" data-delvisit="' + esc(V.meta.visit_id) + '">Delete this visit</button>';
  };

  SCREENS.gear = function () {
    let h = '<h1>Equipment and pre-checks</h1>' + why('gear') + '<button class="btn ghost" data-act="allgear">Mark all on hand</button>';
    for (const e of C.EQUIPMENT) {
      const k = 'equip.' + e.id + '.on_hand', cur = val(k);
      h += '<div class="gear"><div class="glabel">' + esc(e.label) + '</div><div class="chips">' +
        '<button class="chip' + (cur === 'Y' ? ' on' : '') + '" data-gear="' + e.id + '" data-v="Y">On hand</button>' +
        '<button class="chip' + (cur === 'N' ? ' on no' : '') + '" data-gear="' + e.id + '" data-v="N">Not on hand</button></div>';
      if (e.serial && cur === 'Y') h += '<div class="two">' + textField('equip.' + e.id + '.serial', 'Serial') + textField('equip.' + e.id + '.cal_due', 'Cal due', { type: 'date' }) + '</div>' + calDueNote(e.id);
      if (e.id === 'shunt_box' && cur === 'Y') {
        const model = C.shuntModel(S());
        h += '<div class="tlabel">Shunt-box model</div><div class="chips">' + C.SHUNT_MODELS.map(m =>
          '<button class="chip' + (model === m.code ? ' on' : '') + '" data-chip="equip.shunt_box.model" data-v="' + m.code + '">' + esc(m.label) + '</button>').join('') + '</div>';
        if (model === 'rotary') h += '<div class="fnote">' + esc(C.ROTARY_HOOKUP_NOTE) + '</div>' + rotaryMapHtml();
      }
      h += '</div>';
    }
    h += '<h2>Section status</h2><div class="list">' + C.SECTIONS.map(s => {
      const sk = skipOf(s.prefix);
      return '<div class="sec ' + (sk ? 'skipped' : 'open') + '"><b>' + esc(s.label) + '</b><span>' + (sk ? 'Skipped \u2013 ' + esc(C.skipText(sk)) : 'Will be measured') + '</span>' +
        (sk ? '<button class="btn small" data-unskip="' + s.prefix + '">Measure anyway</button>' : '') + '</div>';
    }).join('') + '</div>';
    h += '<h2>Pre-checks</h2>' +
      numField('pre.lead_zero_v', 'Leads shorted (lead zero)', 'volts') +
      numField('pre.noise_floor_v', 'Leads open (noise floor)', 'volts') +
      chips('pre.fuse_ok', 'BM869S fuse check (0.44 A, 1000 V)', [{ v: 'Y', l: 'Checked OK' }, { v: 'N', l: 'Not checked' }]);
    return h + navBar(vp('site'), vp('taps'));
  };
  function calDueNote(id) {
    const d = val('equip.' + id + '.cal_due');
    if (!d) return '';
    const vd = val('site.visit_date') || new Date().toISOString().slice(0, 10);
    return d < vd ? '<div class="fnote warn">Calibration due date has passed.</div>' : '';
  }

  SCREENS.taps = function () {
    let h = '<h1>Shunt tap resistances</h1>' + why('taps') + sectionBanner('tap');
    const locked = !!skipOf('tap');
    const rotary = C.shuntModel(S()) === 'rotary';
    if (rotary) h += '<div class="banner"><div>' + esc(C.ROTARY_HOOKUP_NOTE) + '</div></div>' + rotaryMapHtml();
    for (const t of C.tapsFor(S())) {
      const k = 'tap.' + t.code + '.r_meas_ohm', i = C.input(S(), k);
      const pos = rotary && t.pos !== undefined ? 'Pos ' + t.pos + ' \u00b7 ' : '';
      let note = pos + 'Nominal ' + t.nominal + ' \u03a9' + (t.pool_target ? ' \u2013 Pool 0.5 V target tap' : '');
      if (i.ok && Math.abs(i.v - t.nominal) / t.nominal > 0.05) note += ' \u2013 <span class="warn">' + ((i.v - t.nominal) / t.nominal * 100).toFixed(1) + '% from nominal: check the tap and leads.</span>';
      h += numField(k, (t.pool_target ? 'Pos 7 \u00b7 ' : pos) + t.label + ' tap, measured', 'ohm', { note, locked });
    }
    h += numField('tap.T300.r_meas_ohm', (rotary ? 'Pos 8 EXT R (J14/J15) — 300 Ω diagnostic shunt' : '300 Ω diagnostic shunt') + ', measured', 'ohm', { locked, note: 'Used with the 20 kΩ tap to compute voltage sag on high-impedance shells. Nominal 300 Ω. Pos 8 EXT R (J14/J15) — 300 Ω diagnostic shunt.' });
    return h + navBar(vp('gear'), vp('clamp'));
  };

  SCREENS.ref = function () {
    const locked = !!skipOf('ref');
    const rw = C.input(S(), 'ref.ref_from_wall_ft');
    const q = C.remoteRodCheck(S());
    return '<h1>Remote-earth dual-probe</h1>' + why('ref') + sectionBanner('ref') +
      numField('ref.gec_to_remote_ft', 'Distance GEC to remote earth', 'ft', { locked }) +
      numField('ref.r1_ft', 'R1 distance from GEC', 'ft', { locked }) +
      numField('ref.r2_ft', 'R2 distance from GEC', 'ft', { locked }) +
      numField('ref.ref_from_wall_ft', 'Reference electrode from pool wall', 'ft', { locked, note: rw.ok && rw.v < 10 ? 'Under 10 ft (3.05 m) from the pool wall (information only).' : '' }) +
      numField('ref.rod_depth_in', 'Rod depth', 'in', { locked }) +
      numField('ref.probe_r_ohm', 'Probe resistance to earth', 'ohm', { locked }) +
      '<h2>Remote-earth dual-probe</h2>' +
      numField('ref.r1_r2_spacing_ft', 'R1 to R2 spacing', 'ft', { locked, note: 'Target about 25 ft (7.6 m).' }) +
      numField('ref.v_r1_v', 'V_R1 remote voltage', 'volts', { locked }) +
      numField('ref.v_r2_v', 'V_R2 remote voltage', 'volts', { locked }) +
      '<div class="calc">' + (q.diff_pct.ok ? 'Probe difference ' + q.diff_pct.v.toFixed(2) + '% ' + (q.qualified ? '(within 2.0% \u2014 pass)' : '(over 2.0% \u2014 relocate)') : 'Probe difference: ' + q.diff_pct.why) + '</div>' +
      (q.tie_enabled ? chips('ref.tied_together', 'R1 & R2 tied together', [{ v: 'Y', l: 'Tied together in parallel' }, { v: 'N', l: 'Not yet tied' }], { locked }) : '<p class="small">Tie-together stays locked until V_R1 and V_R2 agree within 2%.</p>') +
      chips('ref.nearby_neighbor_rods', 'Nearby neighbor ground rods', [{ v: 'Y', l: 'Yes, neighboring rods' }, { v: 'N', l: 'No / isolated lot' }], { locked }) +
      numField('ref.neighbor_spacing_ft', 'Neighbor ground-rod / side-yard spacing', 'ft', { locked }) +
      numField('ref.lot_spacing_ft', 'Lot spacing', 'ft', { locked }) +
      (q.warning ? '<div class="banner warnban"><div><b>' + (q.lower_bound ? 'Lower bound. ' : '') + '</b>' + esc(q.warning) + '</div></div>' : (q.qualified ? '<div class="banner"><div><b>Dual-probe pass.</b> V_R1 and V_R2 agree within 2%.' + (q.tied ? ' R1 and R2 are recorded as tied together.' : ' Enable the tied-together toggle after jumpering the probes.') + '</div></div>' : '')) +
      textField('ref.notes', 'Reference notes', { locked }) +
      navBar(vp('clamp'), vp('locs'));
  };

  SCREENS.locs = function () {
    const locs = C.locations(S());
    const lastExp = S().exports.length ? S().exports[S().exports.length - 1].seq : 0;
    const newSince = locs.filter(L => V.records.some(r => r.seq > lastExp && r.field && r.field.indexOf('pt.' + L + '.') === 0)).length;
    let h = '<h1>Locations</h1>' + why('locs') + sectionBanner('pt') +
      '<div class="banner"><div>' + esc(C.MIDSPAN_NOTE) + ' Centerline stations: ' + C.CENTERLINE_STATIONS_FT.map(s => C.fmtFt(s)).join(', ') + '.</div></div>';
    if (newSince >= 5) h += '<div class="banner"><div>' + newSince + ' locations have new readings since the last export.</div><button class="btn" data-go="' + vp('export') + '">Export now</button></div>';
    h += '<div class="list">' + locs.map(L => {
      const ds = C.pointsWithData(S(), L);
      const sk = skipOf('pt.' + L);
      const st = C.input(S(), 'loc.' + L + '.station_ft'), gd = C.input(S(), 'loc.' + L + '.gec_dist_ft');
      return '<button class="litem" data-go="' + vp('loc/' + L) + '"><b>' + L + ' ' + esc(val('loc.' + L + '.desc')) + '</b><span>' +
        (st.ok ? 'station ' + C.fmtFt(st.v) : 'no station') + ' \u00b7 ' + (gd.ok ? 'GEC ' + C.fmtFt(gd.v) : 'no GEC distance') + '</span><span>' +
        (sk ? 'Skipped \u2013 ' + esc(C.skipText(sk)) : (ds.length ? 'Distances: ' + ds.map(d => d + ' ft').join(', ') : 'No readings yet')) + '</span></button>';
    }).join('') + '</div><button class="btn primary big" data-act="addloc">+ Add location</button>';
    return h + navBar(vp('ref'), vp('gnd'));
  };

  SCREENS.loc = function (r) {
    const L = r.a, sk = skipOf('pt.' + L);
    const done = C.pointsWithData(S(), L);
    let h = '<h1>Location ' + esc(L) + '</h1>' + why('loc') +
      textField('loc.' + L + '.desc', 'Description', { placeholder: 'e.g. deep end, by ladder' }) +
      chips('loc.' + L + '.kind', 'Touch-point type', [{ v: 'centerline', l: 'Centerline' }, { v: 'midspan', l: 'Mid-span deck touch' }, { v: 'water', l: 'Pool water' }, { v: 'handrail', l: 'Handrail' }, { v: 'ladder', l: 'Ladder' }]) +
      chips('loc.' + L + '.bond_state', 'Ladder or rail bond', [{ v: 'bonded', l: 'Bonded' }, { v: 'not_bonded', l: 'Not bonded' }, { v: 'unknown', l: 'Unknown' }]) +
      '<p class="small">Measurement pairs: Water–remote; Water–deck; Water–handrail; Handrail–deck; Water–ladder; Ladder–deck; Water–light niche; Light niche–deck; Water–skimmer; Water–pump bonding lug; Deck edge–lawn; Pump pad; Spa water–surrounding surface.</p>' +
      chips('loc.' + L + '.pair', 'Measurement pair', ['Water–remote', 'Water–deck', 'Water–handrail', 'Handrail–deck', 'Water–ladder', 'Ladder–deck', 'Water–light niche', 'Light niche–deck', 'Water–skimmer', 'Water–pump bonding lug', 'Deck edge–lawn', 'Pump pad', 'Spa water–surrounding surface']) +
      (val('loc.' + L + '.wet_t20k_v') ? '<div class="fnote">Wet 20 k\u03a9 check: ' + esc(C.fmtV(Number(val('loc.' + L + '.wet_t20k_v')))) + '</div>' : '') +
      (val('loc.' + L + '.kind') === 'midspan' ? '<div class="fnote">' + esc(C.MIDSPAN_NOTE) + '</div>' : '') +
      '<div class="tlabel">Centerline station presets</div><div class="chips">' + C.CENTERLINE_STATIONS_FT.map(s =>
        '<button class="chip' + (String(val('loc.' + L + '.station_ft')) === String(s) ? ' on' : '') + '" data-preset="loc.' + L + '.station_ft" data-v="' + s + '" data-unit="ft">' + s + ' ft<small> (' + (s * 0.3048).toFixed(2) + ' m)</small></button>').join('') + '</div>' +
      numField('loc.' + L + '.station_ft', 'Station along pool wall', 'ft') +
      numField('loc.' + L + '.gec_dist_ft', 'Distance from GEC', 'ft');
    if (sk) h += '<div class="banner skip"><div><b>Readings skipped here.</b> ' + esc(C.skipText(sk)) + '</div><button class="btn" data-unskip="pt.' + L + '">Measure anyway</button></div>';
    else h += conditionChips(L, '', 'Deck condition at this location (optional)') + '<div class="tlabel">Deck distance from the pool wall</div><div class="chips dist">' + Array.from(new Set(['1', '2', '3', '4', '5', '5.5', '8'].concat(done))).sort((a, b) => a - b).map(d =>
      '<button class="chip big' + (done.indexOf(String(d)) >= 0 ? ' on' : '') + '" data-go="' + vp('pt/' + L + '/' + d) + '">' + d + ' ft<small>(' + (Number(d) * 0.3048).toFixed(2) + ' m)</small></button>').join('') + '</div>' +
      '<button class="btn ghost" data-skip="pt.' + L + '" data-skiplabel="all readings at ' + L + '">Skip this location</button>';
    h += photoStrip(L, '') + '<button class="btn" data-photo="' + L + '" data-dist="" data-reading="">\ud83d\udcf7 Location photo</button>' +
      textField('loc.' + L + '.notes', 'Location notes') + navBar(vp('locs'), '');
    return h;
  };

  // Point entry: Voc then each tap Vsh and current, with an inline keypad.
  SCREENS.pt = function (r) {
    const L = r.a, d = r.b, p = 'pt.' + L + '.' + d;
    const keys = C.pointKeys(L, d, S()).concat([
      { key: p + '.shunt300_vsh_v', kind: 'volts', label: (C.shuntModel(S()) === 'rotary' ? 'Pos 8 \u00b7 ' : '') + '300 \u03a9 Vsh' },
      { key: p + '.shunt300_i_ma', kind: 'ma', label: (C.shuntModel(S()) === 'rotary' ? 'Pos 8 \u00b7 ' : '') + '300 \u03a9 current' },
    ]);
    const rotary = C.shuntModel(S()) === 'rotary';
    const c = C.pointCalcs(S(), L, d);
    const g = C.poolShellGuidance(S(), L, d);
    const pSkip = skipOf(p) || skipOf('pt.' + L) || skipOf('pt');
    let sel = (kp && kp.point === p) ? kp.key : null;
    if (!sel) { const sv = JSON.parse(sessionStorage.getItem('fd_kp') || 'null'); if (sv && sv.key && sv.key.indexOf(p + '.') === 0) sel = sv.key; }
    if (!sel) sel = firstOpen(keys);
    const cell = (k, kind) => {
      const sk = skipOf(k), f = S().fields[k];
      const shown = sk ? '<em>skipped</em>' : (f && f.value !== null ? (kind === 'volts' ? C.fmtV(Number(f.value)) : fmtMA(Number(f.value))) : '\u2014');
      const fl = flagLevel(c, k);
      const ed = editCount(k);
      return '<button class="cell' + (k === sel ? ' sel' : '') + (fl ? ' ' + fl : '') + (sk ? ' sk' : '') + '" data-cell="' + esc(k) + '">' + shown + (ed ? '<sup>\u270e' + ed + '</sup>' : '') + '</button>';
    };
    const cond = conditionOf(L, d);
    let h = '<div class="pthead"><b>' + esc(L) + ' \u00b7 ' + d + ' ft (' + (d * 0.3048).toFixed(2) + ' m) from pool wall</b><span>' + esc(cond.v ? cond.v : '') + (cond.v && val('loc.' + L + '.desc') ? ' \u00b7 ' : '') + esc(val('loc.' + L + '.desc')) + '</span></div>';
    if (pSkip) {
      return h + '<div class="banner skip"><div><b>Point skipped.</b> ' + esc(C.skipText(pSkip)) + '</div><button class="btn" data-unskip="' + pSkip.field + '">Measure anyway</button></div>' + navBar(vp('loc/' + L), '');
    }
    h += '<div class="grid"><div class="gh">Tap</div><div class="gh">Vsh</div><div class="gh">Measured shunt current (mA)</div>' +
      '<div class="gl">Voc</div><div class="span2">' + cell(p + '.voc_v', 'volts') + '</div>';
    for (const t of C.tapsFor(S())) h += '<div class="gl' + (t.pool_target ? ' targettap' : '') + '">' + (rotary && t.pos !== undefined ? t.pos + ' \u00b7 ' : '') + t.label + (t.pool_target ? ' \u2605' : '') + '</div>' + cell(p + '.' + t.code + '.vsh_v', 'volts') + cell(p + '.' + t.code + '.i_ma', 'ma');
    h += '<div class="gl">' + (rotary ? '8 \u00b7 ' : '') + '300 \u03a9</div>' + cell(p + '.shunt300_vsh_v', 'volts') + cell(p + '.shunt300_i_ma', 'ma');
    h += '</div>';
    // live checks
    const k20 = c.k20.ok ? 'K20 ' + c.k20.v.toFixed(3) + ' \u2013 ' + c.k20.word : 'K20: ' + c.k20.why;
    const tg = c.target.ok ? c.target.word + (rotary ? ' (Pos 7 \u00b7 20 k\u03a9 pool target)' : ' (20 k\u03a9 tap)') : '';
    const selFlags = flagsForKey(c, sel).concat(g.flags);
    const sagLine = g.sag.ok ? '300 \u03a9 sag from 20 k\u03a9: ' + Math.abs(g.sag.v).toFixed(1) + '% drop' : '';
    const makeSafe = c.voc && c.voc.ok ? C.makeSafeFlag(c.voc.v) : '';
    if (makeSafe) h += '<div class="banner warnban" id="makeSafeBan"><div><b>' + esc(makeSafe) + '</b> Skip loaded taps with reason Unsafe.</div></div>';
    h += '<div class="live"><div>' + esc(k20) + '</div>' + (tg ? '<div>' + esc(tg) + '</div>' : '') + '<div>' + esc(C.TARGET_NOTE) + '</div>' + (sagLine ? '<div>' + esc(sagLine) + '</div>' : '') + rsLine(c, sel) +
      (g.high_z || g.sag.ok ? '<div class="warn">High-Z shell: a 300 \u03a9 shunt can sag ~40\u201345% even when 20 k\u03a9 is above 1.0 V. Steel-wall vinyl behaves like gunite.</div>' : '') +
      (selFlags.length ? '<div class="warn">' + selFlags.map(esc).join('<br>') + '</div>' : '') + '</div>';
    h += '<div class="ptbar"><button class="btn small" data-photo="' + L + '" data-dist="' + d + '" data-reading="' + esc(sel) + '">\ud83d\udcf7 Photo</button>' +
      '<button class="btn small ghost" data-skip="' + p + '" data-skiplabel="point ' + L + ' at ' + d + ' ft">Skip point</button>' +
      '<button class="btn small ghost" data-menu="' + esc(sel) + '">History</button>' +
      '<button class="btn small ghost" data-cond="' + L + '" data-dist="' + d + '">Wet/dry</button>' +
      '<button class="btn small" data-go="' + vp('loc/' + L) + '">Done</button></div><div id="kp"></div>' + photoStrip(L, d);
    if (kp && kp.closed && kp.point === p) h = h.replace('<div id="kp"></div>', '<div class="kclosed">Tap any reading above to enter or change it.</div>');
    afterRender = () => openKeypad(sel, kindOf(sel), labelOf(keys, sel), p, keys);
    return h;
  };
  // Deck condition (wet/dry): point override, else location, else the visit setting. Blank = not set.
  function conditionOf(L, d) {
    const pk = d ? 'pt.' + L + '.' + d + '.condition' : '';
    if (pk && val(pk)) return { v: val(pk), from: 'point' };
    if (val('loc.' + L + '.condition')) return { v: val('loc.' + L + '.condition'), from: 'location' };
    if (val('site.condition')) return { v: val('site.condition'), from: 'visit' };
    return { v: '', from: '' };
  }
  function conditionChips(L, d, label) {
    const key = d ? 'pt.' + L + '.' + d + '.condition' : 'loc.' + L + '.condition';
    const own = val(key), eff = conditionOf(L, d);
    const inh = !own && eff.v ? ' (from ' + eff.from + ': ' + eff.v + ')' : '';
    return '<div class="tlabel">' + esc(label + inh) + '</div><div class="chips">' +
      [{ v: 'wet', l: 'Wet' }, { v: 'dry', l: 'Dry' }].map(o => '<button class="chip' + (own === o.v ? ' on' : '') + '" data-chip="' + key + '" data-v="' + o.v + '">' + o.l + '</button>').join('') +
      (own ? '<button class="chip" data-chip="' + key + '" data-v="">Clear</button>' : '') + '</div>';
  }
  function firstOpen(keys) { for (const x of keys) { const f = S().fields[x.key]; if ((!f || f.value === null) && !skipOf(x.key)) return x.key; } return keys[0].key; }
  function kindOf(k) { return /_ma$/.test(k) ? 'ma' : 'volts'; }
  function labelOf(keys, k) { const x = keys.find(y => y.key === k); return x ? x.label : k; }
  function rowFor(c, k) { const m = /\.(T\w+)\.(vsh_v|i_ma)$/.exec(k); return m ? c.taps.find(t => t.tap.code === m[1]) : null; }
  function flagsForKey(c, k) {
    if (!k) return [];
    if (/voc_v$/.test(k)) return c.voc_flags;
    const r = rowFor(c, k); if (!r) return [];
    return (/vsh_v$/.test(k) ? r.flags_v : r.flags_i).concat(r.checks);
  }
  // red = a check failed (I x R, order, above Voc); amber = range or advisory note only
  function flagLevel(c, k) {
    if (/voc_v$/.test(k)) return c.voc_flags.length ? 'adv' : '';
    const r = rowFor(c, k); if (!r) return '';
    if (r.checks.length) return 'flag';
    return (/vsh_v$/.test(k) ? r.flags_v : r.flags_i).length ? 'adv' : '';
  }
  function rsLine(c, k) {
    const r = rowFor(c, k); if (!r) return '';
    const rs = r.rsrc.ok ? 'Source resistance ' + r.rsrc.v.toFixed(1) + ' \u03a9' : 'Source resistance: ' + r.rsrc.why;
    const ix = r.check_pct.ok ? ' \u00b7 I\u00d7R vs Vsh ' + r.check_pct.v.toFixed(1) + '%' : ' \u00b7 I\u00d7R: ' + r.check_pct.why;
    return '<div>' + esc(r.tap.label + ': ' + rs + ix) + '</div>';
  }
  function photoStrip(L, d) {
    const ph = S().photos.filter(p => p.location === L && String(p.distance_ft || '') === String(d || ''));
    if (!ph.length) return '';
    setTimeout(() => ph.forEach(async p => {
      const el = document.getElementById('th-' + p.value); if (!el || el.src) return;
      const rec = await D.getPhoto(p.value); if (rec && rec.working) el.src = URL.createObjectURL(rec.working);
    }), 0);
    return '<details class="photobox"><summary>' + ph.length + (ph.length === 1 ? ' photo' : ' photos') + ' at this ' + (d ? 'point' : 'location') + '</summary><div class="photos">' + ph.map(p => '<figure><img id="th-' + esc(p.value) + '" alt=""><figcaption>' + esc(p.view) + (p.reading_key ? ' \u00b7 ' + esc(p.reading_key.split('.').slice(3).join(' ')) : '') + '</figcaption></figure>').join('') + '</div></details>';
  }

  SCREENS.gnd = function () {
    const locked = !!skipOf('gnd');
    const sp = C.input(S(), 'gnd.spacing_ft'), pd = C.input(S(), 'gnd.p_dist_ft');
    let pc = 'P/C ratio: ' + (sp.ok && pd.ok && sp.v ? (pd.v / sp.v).toFixed(3) + (Math.abs(pd.v / sp.v - 0.62) > 0.02 ? ' (not near 62%; note the layout)' : ' (near 62%)') : (!sp.ok ? sp.why : pd.why));
    const method = val('gnd.method');
    let h = '<h1>Ground resistance (AEMC 4620)</h1>' + why('gnd') + sectionBanner('gnd') +
      chips('gnd.method', 'Method', ['3-pt 62%', 'Wenner', 'Other'], { locked });
    if (method === 'Wenner') {
      h += '<p class="small">' + esc(C.WENNER_STAKE_NOTE) + ' Two orthogonal lines, Line A and Line B, at a = 2, 5, 10, 20, 40 ft (0.61, 1.52, 3.05, 6.10, 12.19 m). \u03c1 = 2\u03c0\u00b7a\u00b7R.</p>';
      for (const line of ['A', 'B']) {
        h += '<h2>Wenner Line ' + line + '</h2>';
        for (const a of C.WENNER_SPACINGS_FT) {
          const rk = 'gnd.wenner.' + line + '.' + a + '.r_ohm';
          const bk = 'gnd.wenner.' + line + '.' + a + '.b_in';
          const r = C.input(S(), rk);
          const rho = r.ok ? C.wennerRho(a, r.v) : null;
          const maxB = C.wennerStakeMaxIn(a);
          h += numField(rk, 'Line ' + line + ' · a = ' + C.fmtFt(a) + ' · R', 'ohm', { locked, note: rho && rho.ok ? 'ρ = ' + C.fmtRho(rho.rho_ft) : '' }) +
            numField(bk, 'Line ' + line + ' · a = ' + a + ' ft stake depth b', 'in', { locked, note: 'Keep b ≤ a/20 = ' + C.fmtIn(maxB) + '.' });
        }
        h += numField('gnd.wenner.' + line + '.recip_ohm', 'Line ' + line + ' reciprocal reading (optional)', 'ohm', { locked });
      }
      for (const a of C.WENNER_SPACINGS_FT) {
        const ra = C.input(S(), 'gnd.wenner.A.' + a + '.r_ohm');
        const rb = C.input(S(), 'gnd.wenner.B.' + a + '.r_ohm');
        if (ra.ok && rb.ok) {
          const diff = C.wennerLineDiff(C.wennerRho(a, ra.v).rho_ft, C.wennerRho(a, rb.v).rho_ft);
          h += '<div class="calc">a = ' + a + ' ft (' + (a * 0.3048).toFixed(2) + ' m) Line A vs Line B: ' + diff.pct.toFixed(1) + '%' + (diff.flag ? ' — over 25%' : '') + '</div>';
        }
      }
    } else {
      h += '<p class="small">' + esc(C.FOP_TEXT) + '</p>' +
        numField('gnd.spacing_ft', 'Current probe distance (C)', 'ft', { locked }) +
        numField('gnd.p_dist_ft', 'Potential probe distance (P)', 'ft', { locked }) +
        '<div class="calc">' + esc(pc) + '</div>' +
        numField('gnd.r_ohm', 'Resistance', 'ohm', { locked }) +
        numField('gnd.r52_ohm', 'R52 at 52% of current-probe distance', 'ohm', { locked }) +
        numField('gnd.r62_ohm', 'R62 at 62% of current-probe distance', 'ohm', { locked }) +
        numField('gnd.r72_ohm', 'R72 at 72% of current-probe distance', 'ohm', { locked });
      const fop = C.fopDeviation(val('gnd.r52_ohm'), val('gnd.r62_ohm'), val('gnd.r72_ohm'));
      if (fop.ok) h += '<div class="calc">Largest deviation from the 62% reading: ' + fop.largest_pct.toFixed(1) + '% · ' + (fop.within_3pct ? 'within 3%' : 'over 3% — move the current probe farther out and repeat') + '</div>';
    }
    h += numField('gnd.noise_v', 'Noise voltage', 'volts', { locked }) +
      numField('gnd.freq_hz', 'Test frequency', 'hz', { locked }) +
      textField('gnd.notes', 'Probe layout notes', { locked }) + navBar(vp('locs'), vp('iso'));
    return h;
  };
  SCREENS.clamp = function () {
    const locked = !!skipOf('clamp');
    let h = '<h1>Clamp loop (AEMC 6417)</h1>' + why('clamp') + sectionBanner('clamp');
    for (const c of C.CLAMP_CHECKS) {
      const r = C.input(S(), 'clamp.' + c.id + '.r_ohm');
      const pass = c.pass_below && r.ok ? (r.v < c.pass_below ? ' PASS (< ' + c.pass_below.toFixed(1) + ' \u03a9)' : ' over ' + c.pass_below.toFixed(1) + ' \u03a9') : '';
      h += numField('clamp.' + c.id + '.r_ohm', c.label + ' resistance', 'ohm', { locked, note: pass });
      h += numField('clamp.' + c.id + '.i_a', c.label + ' current', 'a', { locked });
      const flags = C.clampFlags({ cal_ohm: val('clamp.cal_ohm'), z_ohm: r.ok ? r.v : '', i_a: val('clamp.' + c.id + '.i_a') });
      if (flags.length) h += '<div class="warn">' + flags.map(esc).join('<br>') + '</div>';
    }
    h += numField('clamp.cal_ohm', '5 Ω calibration loop', 'ohm', { locked, note: 'Flag outside 4.8–5.2 Ω (VERIFY).' }) +
      numField('clamp.loop_r_ohm', 'Loop resistance', 'ohm', { locked }) +
      numField('clamp.current_a', 'Leakage current', 'a', { locked }) +
      textField('clamp.notes', 'Where clamped', { locked }) + navBar(vp('taps'), vp('ref'));
    return h;
  };
  SCREENS.iso = function () {
    const locked = !!skipOf('iso');
    let h = '<h1>Utility isolator and telecom / metallic bypass</h1>' + why('iso') + sectionBanner('iso') +
      '<div class="banner warnban"><div>' + esc(C.ISOLATOR_NOTE) + '</div></div>';
    for (const chk of C.ISOLATOR_CHECKS) {
      const prefix = 'iso.' + chk.id;
      const st = val(prefix + '.status');
      const sk = skipOf(prefix);
      h += '<h2>' + esc(chk.label) + '</h2>';
      if (sk) h += '<div class="banner skip"><div><b>Skipped.</b> ' + esc(C.skipText(sk)) + '</div><button class="btn" data-unskip="' + prefix + '">Measure anyway</button></div>';
      else {
        h += chips(prefix + '.status', 'Result', [{ v: 'pass', l: 'Pass' }, { v: 'fail', l: 'Fail' }, { v: 'skipped', l: 'Skipped' }], { locked }) +
          numField(prefix + '.v', 'Voltage (optional)', 'volts', { locked }) +
          numField(prefix + '.i_ma', 'Current (optional)', 'ma', { locked }) +
          numField(prefix + '.r_ohm', 'Resistance (optional)', 'ohm', { locked }) +
          textField(prefix + '.reason', 'Reason / notes', { locked, placeholder: st === 'fail' || st === 'skipped' ? 'Why this check failed or was skipped' : 'Optional' }) +
          '<button class="btn ghost" data-skip="' + prefix + '" data-skiplabel="' + esc(chk.label) + '">Skip with reason</button>' +
          '<button class="btn" data-photo="ISO" data-dist="" data-reading="' + esc(prefix + '.status') + '">\ud83d\udcf7 Photo of ' + esc(chk.label) + '</button>';
      }
    }
    h += photoStrip('ISO', '') + textField('iso.notes', 'Isolator and bypass notes', { locked }) + navBar(vp('gnd'), vp('review'));
    return h;
  };

  SCREENS.review = function () {
    const st = S();
    const t = C.exportTables(st, { visit_id: V.meta.visit_id, example: V.meta.example });
    const skipped = t.long.filter(r => r.status === 'SKIPPED');
    const flagged = t.points.filter(r => r.check_flags);
    const makeSafeRows = [];
    for (const L of C.locations(st)) for (const d of C.pointsWithData(st, L)) {
      const voc = C.input(st, 'pt.' + L + '.' + d + '.voc_v');
      if (voc.ok && C.makeSafeFlag(voc.v)) makeSafeRows.push(L + ' · ' + d + ' ft');
    }
    const adv = t.points.filter(r => r.flags);
    const blanks = t.long.filter(r => r.status === 'BLANK' && /^(pt|tap|ref)\./.test(r.field_key));
    const edited = Object.keys(st.history).filter(k => editCount(k) > 0);
    const orphan = st.photos.filter(p => !p.reading_key && !p.location);
    const grp = {};
    skipped.forEach(r => { const g = r.skip_reason; (grp[g] = grp[g] || []).push(r); });
    const done = C.visitCompleteness(st);
    let h = '<h1>Review before leaving</h1>' + why('review') +
      '<p class="small">Field checks use calculation set ' + C.CALC_VERSION + ' (DRAFT). They warn only.</p>' +
      (done.ready ? '<div class="banner"><div><b>Export-ready.</b> Site, gear, taps, dual-probe reference, locations, Wenner, clamp, and isolator checks are filled.</div></div>' : '<div class="banner warnban"><div><b>Still open.</b> ' + esc(done.notes.join('; ')) + '</div></div>');
    h += '<h2>Skipped (' + skipped.length + ' fields)</h2>' + (Object.keys(grp).map(g => '<div class="ritem"><b>' + esc(g) + '</b><span>' + grp[g].length + (grp[g].length === 1 ? ' field: ' : ' fields: ') + esc(Array.from(new Set(grp[g].map(r => r.sheet))).join(', ')) + '</span></div>').join('') || '<p class="small">None.</p>');
    const item = (r, txt) => '<button class="ritem" data-go="' + vp('pt/' + r.point_id + '/' + r.distance_ft) + '"><b>' + esc(r.point_id + ' \u00b7 ' + r.distance_ft + ' ft \u00b7 ' + (C.TAPS.find(x => x.code === r.tap) || {}).label) + '</b><span>' + esc(txt) + '</span></button>';
    h += '<h2>Checks to look at (' + flagged.length + ')</h2>' + (flagged.map(r => item(r, r.check_flags)).join('') || '<p class="small">None.</p>');
    if (makeSafeRows.length) h += '<div class="banner warnban"><div><b>' + esc(C.MAKE_SAFE_TEXT) + '</b> ' + esc(makeSafeRows.join(', ')) + '. Skip loaded taps with reason Unsafe. The entered reading is kept.</div></div>';
    h += '<details><summary><b>Range and advisory notes (' + adv.length + ' tap rows)</b></summary>' + adv.map(r => item(r, r.flags)).join('') + '</details>';
    h += '<h2>Edited (' + edited.length + ')</h2>' + (edited.map(k => '<button class="ritem" data-go="' + vp('hist/' + encodeURIComponent(k)) + '"><b>' + esc(keyLabel(k)) + '</b><span>' + editCount(k) + (editCount(k) === 1 ? ' edit' : ' edits') + ', now ' + esc(fmtValue(k, /_ma$/.test(k) ? 'ma' : /_v$/.test(k) ? 'volts' : /_ft$/.test(k) ? 'ft' : '') || val(k)) + '</span></button>').join('') || '<p class="small">None.</p>');
    h += '<h2>Blank readings (' + blanks.length + ')</h2>' + (blanks.slice(0, 40).map(r => '<div class="ritem"><b>' + esc(keyLabel(r.field_key)) + '</b></div>').join('') || '<p class="small">None.</p>');
    const g = C.poolShellGuidance(st);
    const q = C.remoteRodCheck(st);
    const iso = C.isolatorResults(st);
    h += '<h2>Pool shell and 300 \u03a9 sag</h2>' + (g.note || g.flags.length ? '<div class="ritem"><b>' + esc((C.POOL_SHELLS.find(s => s.code === g.shell) || {}).label || 'Shell not recorded') + '</b><span>' + esc([g.sag.ok ? ('sag ' + Math.abs(g.sag.v).toFixed(1) + '% drop') : '', g.flags.join(' · '), g.note].filter(Boolean).join(' — ')) + '</span></div>' : '<p class="small">No shell sag note yet.</p>');
    h += '<h2>Remote-earth dual-probe</h2>' + (q.warning ? '<div class="ritem"><b>' + (q.lower_bound ? 'Lower bound' : 'Unqualified') + '</b><span>' + esc(q.warning) + '</span></div>' : '<p class="small">' + (q.qualified ? 'R1 and R2 agree within 2%' + (q.tied ? ' and are tied together.' : '; tie-together not yet recorded.') : 'No remote-rod warning.') + '</p>');
    h += '<h2>Isolator and bypass</h2>' + iso.map(r => '<div class="ritem"><b>' + esc(r.label) + '</b><span>' + esc((r.status || 'blank') + (r.reason ? ' · ' + r.reason : '') + (r.r_ohm !== null ? ' · ' + r.r_ohm + ' \u03a9' : '') + (r.v !== null ? ' · ' + C.fmtV(r.v) : '')) + '</span></div>').join('');
    h += '<h2>Photos</h2><p class="small">' + st.photos.length + ' photos' + (orphan.length ? ', ' + orphan.length + ' not tied to a location' : '') + '.</p>';
    h += heatmapButton(true);
    return h + navBar(vp('iso'), vp('export'));
  };
  function buildEraFlags() {
    const era = val('site.build_era');
    const bond = val('site.pool_bonding');
    if (!era) return '<p class="small">Select a build era to flag the build against its own era and against current code.</p>';
    let eraFlag = 'Unknown build era: record the era before judging the build.';
    if (era === 'pre2005') eraFlag = 'Against the build era: pre-2005, no perimeter bonding requirement recorded (NEC: VERIFY in NFPA LiNK).';
    else if (era === '2005_2007') eraFlag = 'Against the build era: 2005 perimeter bonding introduced (NEC: VERIFY in NFPA LiNK).';
    else if (era === '2008_2020') eraFlag = 'Against the build era: 2008–2020 ring rule, pending the recorded bond (NEC: VERIFY in NFPA LiNK).';
    else if (era === 'nec2023_tia') eraFlag = 'Against the build era: NEC 2023 + TIA 70-23-9 (NEC: VERIFY in NFPA LiNK).';
    let now = 'Against current code: NEC 2023 + TIA 70-23-9 paved perimeter needs a bonded grid or mesh (NEC: VERIFY in NFPA LiNK).';
    if (bond === 'grid3ft' || bond === 'deck_tied') now = 'Against current code: recorded bond is a grid or tied deck steel. Confirm 680.26(B)(2)(a) (NEC: VERIFY in NFPA LiNK).';
    if (bond === 'ring8') now = 'Against current code: a #8 ring is allowed only on unpaved areas without direct swimmer access (NEC: VERIFY in NFPA LiNK).';
    if (bond === 'none' || bond === 'deck_untied') now = 'Against current code: perimeter bond is missing or deck steel is not tied (NEC: VERIFY in NFPA LiNK).';
    return '<p class="small"><b>Build-era flag:</b> ' + esc(eraFlag) + '</p><p class="small"><b>Current-code flag:</b> ' + esc(now) + '</p>';
  }
  function soilLib() { return self.FDSoilLibrary || { status: 'DRAFT', zones: [], sources: {}, disclaimer: 'Screening template only. Field Wenner surveys govern final design.' }; }
  function selectField(key, label, options, opts) {
    opts = opts || {};
    const cur = val(key);
    return '<label class="tlabel">' + esc(label) + '</label><select class="soilsel" data-select="' + esc(key) + '"' + (opts.disabled ? ' disabled' : '') + '>' +
      '<option value="">' + esc(opts.placeholder || 'Select') + '</option>' +
      options.map(o => '<option value="' + esc(o.v) + '"' + (String(cur) === String(o.v) ? ' selected' : '') + '>' + esc(o.l) + '</option>').join('') +
      '</select>';
  }
  function soilZonePanel() {
    const lib = soilLib();
    const states = C.soilLibraryStates(lib).map(s => ({ v: s.state, l: s.state_name + ' (' + s.state + ')' }));
    const st = val('site.soil_state');
    const zones = C.soilLibraryZones(lib, st).map(z => ({ v: z.zone_id, l: z.zone_id + ' · ' + z.physiographic_province }));
    const zoneId = val('site.soil_zone');
    const season = val('site.soil_season') || 'normal';
    const variant = val('site.soil_variant') || '3-layer';
    const view = zoneId ? C.soilZoneView(lib, zoneId, { season, variant, clay_ft: val('site.soil_clay_ft') || 2.5, rock_ft: val('site.soil_rock_ft') || 25 }) : null;
    const wenner = [];
    for (const row of C.wennerRows(S())) if (row.rho.ok) wenner.push(row.rho.rho_ft);
    const measured = wenner.length ? wenner.slice().sort((a, b) => a - b)[Math.floor(wenner.length / 2)] : null;
    let h = '<h2>Soil zone (DRAFT library)</h2>' +
      '<p class="why"><b>DRAFT.</b> Screening template only. Field Wenner surveys govern final design.</p>' +
      selectField('site.soil_state', 'State', states, { placeholder: 'Select state' }) +
      selectField('site.soil_zone', 'Soil zone', zones, { placeholder: st ? 'Select zone' : 'Select a state first', disabled: !st });
    h += '<div class="tlabel">Season bracket</div><div class="chips">' +
      [{ v: 'dry', l: 'Dry' }, { v: 'normal', l: 'Normal' }, { v: 'wet', l: 'Wet' }].map(o =>
        '<button class="chip' + (season === o.v ? ' on' : '') + '" data-chip="site.soil_season" data-v="' + o.v + '">' + o.l + '</button>').join('') + '</div>';
    if (view && view.has_variants) {
      h += '<div class="tlabel">GA-PIEDMONT layer model</div><div class="chips">' +
        [{ v: '3-layer', l: '3-layer default' }, { v: '4-layer', l: '4-layer optional' }, { v: '5-layer', l: '5-layer optional' }].map(o =>
          '<button class="chip' + (variant === o.v ? ' on' : '') + '" data-chip="site.soil_variant" data-v="' + o.v + '">' + o.l + '</button>').join('') + '</div>';
      if (variant === '4-layer' || variant === '5-layer') {
        h += '<div class="tlabel">Clay thickness</div><div class="chips">' +
          [1, 2.5, 5].map(n => '<button class="chip' + (String(val('site.soil_clay_ft') || 2.5) === String(n) ? ' on' : '') + '" data-chip="site.soil_clay_ft" data-v="' + n + '">' + n + ' ft (' + (n * 0.3048).toFixed(2) + ' m)</button>').join('') + '</div>';
        h += '<div class="tlabel">Depth to rock</div><div class="chips">' +
          [15, 25, 40].map(n => '<button class="chip' + (String(val('site.soil_rock_ft') || 25) === String(n) ? ' on' : '') + '" data-chip="site.soil_rock_ft" data-v="' + n + '">' + n + ' ft (' + (n * 0.3048).toFixed(2) + ' m)</button>').join('') + '</div>';
      }
    }
    if (view) {
      const badgeClass = view.confidence === 'screening default' ? 'screening' : view.confidence;
      h += '<div class="soilcard"><span class="badge draft">DRAFT</span><span class="badge ' + badgeClass + '">' + esc(view.confidence) + '</span>' +
        '<div><b>' + esc(view.zone_id) + '</b> · ' + esc(view.province) + '</div>' +
        '<div class="small">' + esc(view.seasonal_note || view.seasonal_status || '') + '</div>' +
        view.layers.map(ly => '<div class="soillayer"><b>Layer ' + ly.layer_num + ' · ' + esc(ly.soil_rock_type) + '</b>' +
          esc(ly.depth_label) + '<br>' + esc(ly.rho_label) + '<br><span class="small">' + esc(ly.data_status) + ' · ' + esc(ly.citation) + '</span></div>').join('') +
        '<div class="small">Source: ' + esc(view.citation) + '</div></div>';
    }
    if (measured !== null) h += '<div class="banner"><div><b>Measured Wenner overrides library.</b> Median apparent resistivity ' + measured.toFixed(0) + ' Ω·ft (' + (measured * 0.3048).toFixed(0) + ' Ω·m). Library layers stay visible for screening.</div></div>';
    else if (view) h += '<div class="small">Soil source: library screening values. Enter Wenner readings on the 4620 tab to override.</div>';
    return h;
  }
  function poolGuidanceBanner() {
    const g = C.poolShellGuidance(S());
    if (!g.note && !g.flags.length) return '';
    return '<div class="banner warnban"><div>' + (g.flags.length ? '<div class="warn">' + g.flags.map(esc).join('<br>') + '</div>' : '') + (g.note ? '<div>' + esc(g.note) + '</div>' : '') + '</div></div>';
  }

  SCREENS.hist = function (r) {
    const k = decodeURIComponent(r.a);
    const hs = S().history[k] || [];
    return '<h1>History</h1><p><b>' + esc(keyLabel(k)) + '</b></p><div class="list">' + hs.map(x => '<div class="ritem"><b>' + esc(x.kind === 'set' ? (x.value === '' ? '(empty)' : x.value + ' ' + (x.unit || '')) : x.kind.toUpperCase()) + '</b><span>' +
      esc(C.fmtET(x.ts)) + (x.reason ? ' \u00b7 ' + esc(x.reason) : '') + (x.reason_code ? ' \u00b7 ' + esc(C.skipText(x)) : '') + (x.prev_value !== undefined ? ' \u00b7 was ' + esc(x.prev_value) : '') + '</span></div>').join('') +
      '</div><button class="btn" onclick="history.back()">\u2190 Back</button>';
  };

  SCREENS.export = function () {
    const n = S().exports.length;
    return '<h1>Export</h1>' + why('export') +
      '<p>Package ' + (n + 1) + ' for this visit: the log, CSV files laid out for the workbook, JSON, notes, and every photo (full-size original and working copy).</p>' +
      '<button class="btn primary big" data-act="share">Share zip (Drive)</button><button class="btn big" data-act="download">Download zip</button>' +
      '<div id="expout" class="small"></div>' + (n ? '<p class="small">Last export: ' + esc(C.fmtET(S().exports[n - 1].ts)) + ' (' + esc(S().exports[n - 1].value) + ')</p>' : '') +
      heatmapButton(true) + navBar(vp('review'), '');
  };

  // ---------- keypad ----------
  function openKeypad(key, kind, label, point, keys) {
    const host = $('#kp'); if (!host) return;
    const f = S().fields[key];
    const saved = JSON.parse(sessionStorage.getItem('fd_kp') || 'null');
    const lastV = JSON.parse(localStorage.getItem('fd_last_volts') || '{"meter":"Fluke 87V","range":"mV"}');
    const lastI = JSON.parse(localStorage.getItem('fd_last_ma') || '{"meter":"BM869S #1","range":"50mA"}');
    const last = kind === 'ma' ? lastI : lastV;
    const dflt = kind === 'ma' ? { meter: 'BM869S #1', range: '50mA' } : { meter: 'Fluke 87V', range: 'mV' };
    if (kp && kp.point === point && kp.closed) return; // point finished: keypad stays closed until a cell is tapped
    kp = { key, kind, label, point, keys, buf: '', unit: kind === 'ma' ? 'mA' : (last.unit || 'V'),
      meter: (f && f.meter) || last.meter || dflt.meter, range: (f && f.range) || last.range || dflt.range };
    if (saved && saved.key === key) Object.assign(kp, { buf: saved.buf || '', unit: saved.unit || kp.unit, meter: saved.meter || kp.meter, range: saved.range || kp.range });
    drawKeypad();
  }
  // After a reload (e.g. camera hand-off), put back any text that was typed but not yet saved.
  function restoreTextDrafts() {
    document.querySelectorAll('[data-text]').forEach(async el => {
      const d = sessionStorage.getItem('fd_txt_' + el.dataset.text);
      if (d !== null && d !== el.value) { el.value = d; await saveText(el); render(); }
      sessionStorage.removeItem('fd_txt_' + el.dataset.text);
    });
  }
  function drawKeypad() {
    const host = $('#kp'); if (!host || !kp) return;
    const ranges = kp.kind === 'ma' ? C.BM_RANGES : C.FLUKE_RANGES;
    const meters = kp.kind === 'ma' ? ['BM869S #1', 'BM869S #2'] : ['Fluke 87V'];
    const cur = fmtValue(kp.key, kp.kind);
    host.innerHTML = '<div class="kpd"><div class="kdisp"><span class="klab">' + esc(kp.label) + (cur ? ' <small>now ' + esc(cur) + '</small>' : '') + '</span><span class="kbuf">' + (esc(kp.buf) || '<i>0</i>') + ' ' + esc(kp.unit) + '</span></div>' +
      '<div class="kchips">' + meters.map(m => '<button class="kc' + (kp.meter === m ? ' on' : '') + '" data-kmeter="' + esc(m) + '">' + esc(m) + '</button>').join('') +
      ranges.map(r => '<button class="kc' + (kp.range === r.code ? ' on' : '') + '" data-krange="' + r.code + '">' + esc(r.label) + '</button>').join('') + '</div>' +
      '<div class="keys">' + ['7', '8', '9', 'BS', '4', '5', '6', '-', '1', '2', '3', 'U', '0', '.', 'SKIP', 'NEXT'].map(k => {
        const lab = { BS: '\u232b', '-': '\u2212', U: kp.kind === 'ma' ? 'mA' : (kp.unit === 'V' ? 'V/mV' : 'mV/V'), SKIP: 'Skip', NEXT: 'Save \u2192' }[k] || k;
        return '<button class="key k' + k.replace(/[^A-Z0-9]/g, '_') + '" data-key="' + k + '">' + lab + '</button>';
      }).join('') + '</div></div>';
    sessionStorage.setItem('fd_kp', JSON.stringify({ key: kp.key, buf: kp.buf, unit: kp.unit, meter: kp.meter, range: kp.range }));
  }
  async function keyPress(k) {
    if (!kp) return;
    if (/^[0-9]$/.test(k)) kp.buf = kp.buf.length < 10 ? kp.buf + k : kp.buf;
    else if (k === '.') { if (kp.buf.indexOf('.') < 0) kp.buf = (kp.buf.replace('-', '') ? kp.buf : kp.buf + '0') + '.'; }
    else if (k === '-') kp.buf = kp.buf[0] === '-' ? kp.buf.slice(1) : '-' + kp.buf;
    else if (k === 'BS') kp.buf = kp.buf.slice(0, -1);
    else if (k === 'U') { if (kp.kind === 'volts') kp.unit = kp.unit === 'V' ? 'mV' : 'V'; }
    else if (k === 'SKIP') { askSkip(kp.key, kp.label); return; }
    else if (k === 'NEXT') { await commitKeypad(); return; }
    drawKeypad();
  }
  async function commitKeypad() {
    const cur = kp;
    if (cur.buf && cur.buf !== '-' && cur.buf !== '.') {
      let n = Number(cur.buf);
      if (!isFinite(n)) { toast('Not a number'); return; }
      let unit = cur.unit;
      if (cur.kind === 'volts' && unit === 'mV') { n = Number((n / 1000).toPrecision(12)); unit = 'V'; }
      const extra = { meter: cur.meter, range: cur.range, entered: cur.buf + ' ' + cur.unit };
      if (cur.kind === 'volts') localStorage.setItem('fd_last_volts', JSON.stringify({ meter: cur.meter, range: cur.range, unit: cur.unit }));
      if (cur.kind === 'ma') localStorage.setItem('fd_last_ma', JSON.stringify({ meter: cur.meter, range: cur.range }));
      const ok = await setValue(cur.key, n, unit, extra);
      if (!ok) return;
    }
    sessionStorage.removeItem('fd_kp');
    // advance to the next reading in the point
    if (cur.keys) {
      const i = cur.keys.findIndex(x => x.key === cur.key);
      let nxt = null;
      for (let j = i + 1; j < cur.keys.length; j++) if (!skipOf(cur.keys[j].key)) { nxt = cur.keys[j].key; break; }
      if (nxt) { kp = { key: nxt, point: cur.point }; render(); return; }
      kp = { point: 'pt.' + route().a + '.' + route().b, closed: true }; render(); toast('Point complete'); return;
    }
    closeSheet(); render();
  }

  // Save a value. If one is already there, ask why it changed first.
  async function setValue(key, value, unit, extra) {
    const f = S().fields[key];
    const loc = /^(?:pt|loc)\.(L\d+)/.exec(key);
    const dm = /^pt\.L\d+\.(\d+)/.exec(key);
    const base = Object.assign({ kind: 'set', field: key, value, unit: unit || '', screen: route().screen, location: loc ? loc[1] : undefined, distance_ft: dm ? Number(dm[1]) : undefined }, extra || {});
    if (f && f.value !== null && f.value !== '' && String(f.value) !== String(value)) {
      const reason = await askReason(key, f.value, value);
      if (!reason) return false;
      base.reason = reason; base.prev_value = f.value; base.supersedes = f.record_id;
    } else if (f && String(f.value) === String(value)) return true;
    await rec(base);
    return true;
  }

  // ---------- sheets ----------
  function openSheet(html) {
    closeSheet(true);
    const el = document.createElement('div');
    el.className = 'sheetwrap'; el.innerHTML = '<div class="sheet">' + html + '</div>';
    document.body.appendChild(el); sheet = el;
    el.addEventListener('click', e => { if (e.target === el) closeSheet(); });
  }
  function closeSheet(silent) { if (sheet) { sheet.remove(); sheet = null; if (!silent && sheetResolve) { sheetResolve(null); } sheetResolve = null; } }
  let sheetResolve = null;
  function askReason(key, oldv, newv) {
    return new Promise(res => {
      openSheet('<h2>Why change this reading?</h2><p class="small">' + esc(keyLabel(key)) + ': ' + esc(oldv) + ' \u2192 ' + esc(newv) + '. The old value stays in the history.</p>' +
        '<div class="chips">' + C.EDIT_REASONS.map(r => '<button class="chip big" data-reason="' + esc(r) + '">' + esc(r) + '</button>').join('') + '</div>' +
        '<input class="tin" id="reasonnote" placeholder="Note (optional)"><button class="btn ghost" data-act="sheetcancel">Cancel</button>');
      sheetResolve = res;
    });
  }
  function askSkip(target, label) {
    openSheet('<h2>Skip ' + esc(label) + '</h2><p class="small">Skipped is recorded with its reason and is not the same as blank or zero.</p>' +
      '<div class="chips col">' + C.SKIP_REASONS.map(r => '<button class="chip big" data-skipreason="' + r.code + '">' + esc(r.button || r.label) + '</button>').join('') + '</div>' +
      '<input class="tin" id="skipnote" placeholder="Note (e.g. no 4620 on the truck)"><button class="btn ghost" data-act="sheetcancel">Cancel</button>');
    sheet.dataset.target = target;
  }
  function fieldMenu(key) {
    const sk = skipOf(key);
    openSheet('<h2>' + esc(keyLabel(key)) + '</h2><button class="btn big" data-go="' + vp('hist/' + encodeURIComponent(key)) + '">Edit history</button>' +
      (sk && sk.field === key ? '<button class="btn big" data-unskip="' + esc(key) + '">Remove skip (measure)</button>' : '<button class="btn big" data-skip="' + esc(key) + '" data-skiplabel="this reading">Skip with reason</button>') +
      (S().fields[key] && S().fields[key].value !== null ? '<button class="btn big ghost" data-act="void" data-key="' + esc(key) + '">Clear value (kept in history)</button>' : '') +
      '<button class="btn ghost" data-act="sheetcancel">Close</button>');
  }
  function numSheet(key, kind, label) {
    const unit = { ft: 'ft', in: 'in', ohm: '\u03a9', a: 'A', hz: 'Hz', ma: 'mA', volts: 'V', count: '', f: '\u00b0F' }[kind];
    openSheet('<div id="kp"></div>');
    kp = { key, kind, label, buf: '', unit: kind === 'volts' ? 'V' : unit, keys: null };
    const f = S().fields[key];
    if (kind === 'volts' || kind === 'ma') {
      const last = JSON.parse(localStorage.getItem(kind === 'ma' ? 'fd_last_ma' : 'fd_last_volts') || '{}');
      kp.meter = (f && f.meter) || last.meter || (kind === 'ma' ? 'BM869S #1' : 'Fluke 87V');
      kp.range = (f && f.range) || last.range || (kind === 'ma' ? '50mA' : 'mV');
      if (kind === 'volts' && last.unit) kp.unit = last.unit;
    }
    if (kind !== 'volts' && kind !== 'ma') drawSimpleKeypad(); else drawKeypad();
  }
  function drawSimpleKeypad() {
    const host = $('#kp');
    const cur = fmtValue(kp.key, kp.kind);
    host.innerHTML = '<div class="kpd"><div class="kdisp"><span class="klab">' + esc(kp.label) + (cur ? ' <small>now ' + esc(cur) + '</small>' : '') + '</span><span class="kbuf">' + (esc(kp.buf) || '<i>0</i>') + ' ' + esc(kp.unit) + '</span></div>' +
      (kp.kind === 'ft' ? '<div class="small mid">' + (kp.buf && isFinite(Number(kp.buf)) ? '= ' + (Number(kp.buf) * 0.3048).toFixed(2) + ' m' : 'feet') + '</div>' : '') +
      (kp.kind === 'in' ? '<div class="small mid">' + (kp.buf && isFinite(Number(kp.buf)) ? '= ' + (Number(kp.buf) * 25.4).toFixed(1) + ' mm' : 'inches') + '</div>' : '') +
      '<div class="keys">' + ['7', '8', '9', 'BS', '4', '5', '6', '-', '1', '2', '3', 'X', '0', '.', 'SKIP', 'NEXT'].map(k => {
        const lab = { BS: '\u232b', '-': '\u2212', X: 'Cancel', SKIP: 'Skip', NEXT: 'Save' }[k] || k;
        return '<button class="key k' + k.replace(/[^A-Z0-9]/g, '_') + '" data-key="' + k + '">' + lab + '</button>';
      }).join('') + '</div></div>';
  }

  // ---------- photos ----------
  let photoCtx = null;
  function askPhoto(L, d, reading) {
    openSheet('<h2>Photo at ' + esc(L) + (d ? ' \u00b7 ' + d + ' ft' : '') + '</h2><p class="small">Pick what the picture shows. The full-size original and a working copy are both kept.</p><div class="chips col">' +
      ['Location', 'Meter display', 'Electrode', 'Reference', 'Deck surface', 'General'].map(v => '<button class="chip big" data-pview="' + v + '">' + v + '</button>').join('') + '</div><button class="btn ghost" data-act="sheetcancel">Cancel</button>');
    photoCtx = { L, d, reading };
  }
  async function takePhoto(view) {
    photoCtx.view = view;
    sessionStorage.setItem('fd_photo_ctx', JSON.stringify(photoCtx));
    closeSheet(true);
    const inp = $('#camera'); inp.value = ''; inp.click();
  }
  async function onPhotoFile(file) {
    const ctx = photoCtx || JSON.parse(sessionStorage.getItem('fd_photo_ctx') || 'null');
    if (!file || !ctx || !V) return;
    toast('Saving photo\u2026');
    const id = 'P' + String(S().photos.length + 1).padStart(3, '0') + '-' + D.uuid().slice(0, 6);
    const origBytes = new Uint8Array(await file.arrayBuffer());
    let working = file, w = 0, h = 0, ww = 0, wh = 0;
    try {
      const bmp = await createImageBitmap(file);
      w = bmp.width; h = bmp.height;
      const s = Math.min(1, 2048 / Math.max(w, h));
      ww = Math.round(w * s); wh = Math.round(h * s);
      const cv = document.createElement('canvas'); cv.width = ww; cv.height = wh;
      cv.getContext('2d').drawImage(bmp, 0, 0, ww, wh);
      working = await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.82));
    } catch (e) { /* keep the original as the working copy if it cannot be decoded */ }
    const workBytes = new Uint8Array(await working.arrayBuffer());
    const ext = (file.type === 'image/png') ? 'png' : 'jpg';
    await D.putPhoto({ photo_id: id, visit_id: V.meta.visit_id, original: new Blob([origBytes], { type: file.type || 'image/jpeg' }), original_ext: ext, working, width: w, height: h, w_width: ww, w_height: wh });
    const rr = ctx.reading ? S().fields[ctx.reading] : null;
    await rec({ kind: 'photo', field: 'photo.' + id, value: id, location: ctx.L, distance_ft: ctx.d ? Number(ctx.d) : undefined, view: ctx.view,
      reading_key: ctx.reading || '', reading_record_id: rr ? rr.record_id : '', original_bytes: origBytes.length, original_sha256: await C.sha256Hex(origBytes),
      working_bytes: workBytes.length, working_sha256: await C.sha256Hex(workBytes), width: w, height: h, screen: route().screen });
    sessionStorage.removeItem('fd_photo_ctx'); photoCtx = null;
    await render(); toast('Photo saved'); keepTopInView();
  }

  // ---------- export ----------
  async function buildPackage() {
    const st = S(), meta = V.meta, enc = new TextEncoder();
    const n = st.exports.length + 1, ver = 'v' + String(n).padStart(3, '0');
    const t = C.exportTables(st, { visit_id: meta.visit_id, example: meta.example });
    const chain = await C.verifyChain(V.records);
    const files = [];
    const add = (name, text) => files.push({ name, data: typeof text === 'string' ? enc.encode(text) : text });
    add('visit_log.jsonl', V.records.map(r => JSON.stringify(r)).join('\n') + '\n');
    add('import_v1.csv', C.toCSV(C.IMPORT_COLS, C.importRows(st)));
    add('readings_long.csv', C.toCSV(C.LONG_COLS, t.long));
    add('contact_points.csv', C.toCSV(C.POINT_COLS, t.points));
    add('edit_history.csv', C.toCSV(C.EDIT_COLS, t.edits));
    add('skips.csv', C.toCSV(C.SKIP_COLS, t.skips));
    const cur = {};
    for (const k in st.fields) cur[k] = { value: st.fields[k].value, unit: st.fields[k].unit || '', status: C.fieldStatus(st, k), record_id: st.fields[k].record_id, ts: st.fields[k].ts };
    const activeSkips = {};
    for (const k in st.skips) if (st.skips[k].kind === 'skip') activeSkips[k] = { reason: C.skipText(st.skips[k]), auto: !!st.skips[k].auto, ts: st.skips[k].ts };
    add('visit_data.json', JSON.stringify({ visit_id: meta.visit_id, example: !!meta.example, app_version: C.APP_VERSION, calc_version: C.CALC_VERSION, schema_version: C.SCHEMA_VERSION,
      label: 'DRAFT', fields: cur, display: C.exportDisplayMap(st), skips: activeSkips, points: t.points, edits: t.edits }, null, 1));
    const sm = { visit_id: meta.visit_id, note: 'Locations from typed station and deck distance only (guided sketch comes later).', locations: C.locations(st).map(L => ({ point_id: L, station_ft: val('loc.' + L + '.station_ft'), gec_dist_ft: val('loc.' + L + '.gec_dist_ft'), distances_ft: C.pointsWithData(st, L) })), reference: { gec_to_remote_ft: val('ref.gec_to_remote_ft'), ref_from_wall_ft: val('ref.ref_from_wall_ft') } };
    add('site_map.json', JSON.stringify(sm, null, 1));
    let notes = '# Visit notes (DRAFT)\n\nVisit ' + meta.visit_id + '\n\n## Site\n\n' + (val('notes.site') || '(none)') + '\n';
    for (const L of C.locations(st)) notes += '\n## ' + L + ' ' + val('loc.' + L + '.desc') + '\n\n' + (val('loc.' + L + '.notes') || '(none)') + '\n';
    notes += '\n## Isolator and bypass\n\n' + (val('iso.notes') || '(none)') + '\n';
    add('notes.md', notes);
    const prow = [];
    for (const p of st.photos) {
      const ph = await D.getPhoto(p.value);
      if (!ph) continue;
      const base = meta.visit_id + '_' + (p.location || 'site') + (p.distance_ft ? '_' + p.distance_ft + 'ft' : '') + '_' + p.value;
      const ob = new Uint8Array(await ph.original.arrayBuffer()), wb = new Uint8Array(await ph.working.arrayBuffer());
      add('photos/originals/' + base + '.' + (ph.original_ext || 'jpg'), ob);
      add('photos/working/' + base + '_w.jpg', wb);
      prow.push({ photo_id: p.value, seq: p.seq, ts: p.ts, point_id: p.location || '', distance_ft: p.distance_ft || '', view: p.view, reading_key: p.reading_key, reading_record_id: p.reading_record_id,
        original_file: 'photos/originals/' + base + '.' + (ph.original_ext || 'jpg'), original_bytes: ob.length, original_sha256: p.original_sha256, working_file: 'photos/working/' + base + '_w.jpg',
        working_bytes: wb.length, working_sha256: p.working_sha256, width: p.width, height: p.height, caption: '' });
    }
    add('photo_index.csv', C.toCSV(C.PHOTO_COLS, prow));
    const hashes = {};
    for (const f of files) hashes[f.name] = { bytes: f.data.length, sha256: await C.sha256Hex(f.data) };
    const manifest = { label: 'DRAFT', visit_id: meta.visit_id, example: !!meta.example, export_version: ver, exported_at: C.isoLocal(), app_version: C.APP_VERSION,
      schema_version: C.SCHEMA_VERSION, calc_version: C.CALC_VERSION, record_count: V.records.length, chain_ok: chain.ok, last_hash: chain.last_hash || null,
      skipped_fields: t.long.filter(r => r.status === 'SKIPPED').length, edited_fields: t.edits.filter(e => e.supersedes).length, photo_count: prow.length, files: hashes };
    files.unshift({ name: 'visit_manifest.json', data: enc.encode(JSON.stringify(manifest, null, 1)) });
    const zip = Z.makeZip(files.map(f => ({ name: 'visit_' + meta.visit_id + '_' + ver + '/' + f.name, data: f.data })));
    const name = 'visit_' + meta.visit_id + '_' + ver + '.zip';
    await rec({ kind: 'export', field: 'export.' + ver, value: name, manifest_sha256: await C.sha256Hex(files[0].data), screen: 'export' });
    return { zip, name, files, manifest };
  }
  async function doExport(share) {
    const out = $('#expout');
    out.textContent = 'Building package\u2026';
    const p = await buildPackage();
    out.innerHTML = '<b>' + esc(p.name) + '</b> \u2013 ' + (p.zip.size / 1048576).toFixed(2) + ' MB, ' + p.files.length + ' files, log chain ' + (p.manifest.chain_ok ? 'checked OK' : '<span class="warn">NOT OK</span>') + '.<br>' +
      p.files.map(f => esc(f.name) + ' (' + f.data.length + ' B)').join('<br>');
    const file = new File([p.zip], p.name, { type: 'application/zip' });
    if (share && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: p.name }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    if (share) out.insertAdjacentHTML('beforeend', '<br>Sharing is not available here, so the zip was downloaded instead.');
    const a = document.createElement('a'); a.href = URL.createObjectURL(p.zip); a.download = p.name; document.body.appendChild(a); a.click(); a.remove();
  }

  // ---------- actions ----------
  async function newVisit(example) {
    if (navigator.storage && navigator.storage.persist) { try { await navigator.storage.persist(); } catch (e) { } }
    const d = new Date();
    const id = 'V' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + D.uuid().slice(0, 4).toUpperCase();
    await D.putVisit({ visit_id: id, created: C.isoLocal(d), label: '', example: !!example });
    V = null; await loadVisit(id);
    if (!example) {
      await rec({ kind: 'set', field: 'site.visit_date', value: C.isoLocal(d).slice(0, 10), unit: '', screen: 'site' });
      await rec({ kind: 'set', field: 'site.visit_no', value: 1, unit: '', screen: 'site' });
    }
    go('v/' + id + '/site');
  }
  async function applyExampleSeed() {
    const seed = C.exampleVisitSeed({ visitDate: val('site.visit_date') || C.isoLocal().slice(0, 10) });
    for (const f of seed.fields) {
      const cur = S().fields[f.field];
      if (cur && cur.value !== null && cur.value !== undefined && cur.value !== '') continue;
      await rec({ kind: 'set', field: f.field, value: f.value, unit: f.unit || '', meter: f.meter, range: f.range, entered: f.entered, screen: f.field.split('.')[0] === 'pt' ? 'pt' : (f.field.split('.')[0] === 'equip' || f.field.split('.')[0] === 'pre' ? 'gear' : f.field.split('.')[0]), location: f.location, distance_ft: f.distance_ft });
    }
    for (const s of seed.skips) {
      if (S().skips[s.field] && S().skips[s.field].kind === 'skip') continue;
      await rec({ kind: 'skip', field: s.field, reason_code: s.reason_code, note: s.note, auto: !!s.auto, screen: 'gear' });
    }
  }
  async function fillEmptyPracticeVisits() {
    const vs = await D.listVisits();
    const keep = V;
    for (const meta of vs) {
      if (!meta.example) continue;
      const records = await D.visitRecords(meta.visit_id);
      const state = C.buildState(records);
      if (!C.needsExampleFill(meta, state)) continue;
      V = { meta, records, state };
      await applyExampleSeed();
    }
    V = keep;
  }
  function askDeleteVisit(id) {
    D.get('visits', id).then(meta => {
      if (!meta) return;
      const name = meta.label || '(no site code yet)';
      const kind = meta.example ? 'practice visit' : 'site visit';
      openSheet('<h2>Delete this ' + kind + '?</h2><p>This removes <b>' + esc(name) + '</b> (' + esc(meta.visit_id) + ') and every reading, note, and photo stored with it on this phone. This cannot be undone.</p>' +
        '<button class="btn danger big" data-act="delvisitok" data-id="' + esc(id) + '">Delete visit</button>' +
        '<button class="btn ghost" data-act="sheetcancel">Keep visit</button>');
    }).catch(() => toast('Could not open delete confirmation'));
  }
  async function confirmDeleteVisit(id) {
    closeSheet(true);
    const viewing = V && V.meta.visit_id === id;
    await D.deleteVisit(id);
    if (viewing) {
      try {
        const drop = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const k = sessionStorage.key(i);
          if (k && (k.indexOf('fd_txt_') === 0 || k === 'fd_kp' || k === 'fd_photo_ctx')) drop.push(k);
        }
        drop.forEach(k => sessionStorage.removeItem(k));
      } catch (e) { /* session cleanup is best effort */ }
    }
    try {
      if ((sessionStorage.getItem('fd_route') || '').indexOf('/' + id) >= 0) sessionStorage.removeItem('fd_route');
    } catch (e) { /* session cleanup is best effort */ }
    if (V && V.meta.visit_id === id) { V = null; lastSaved = null; go(''); }
    else await render();
    await refreshHeatmapHandoffAfterDelete(id);
    toast('Visit deleted');
  }
  async function setGear(id, v) {
    const k = 'equip.' + id + '.on_hand';
    if (val(k) === v) return;
    await rec({ kind: 'set', field: k, value: v, unit: '', screen: 'gear', reason: S().fields[k] ? 'Checklist changed' : undefined, prev_value: S().fields[k] ? S().fields[k].value : undefined });
    await autoSkips();
  }
  // Skip sections that need missing gear; reopen auto-skips when the gear is back.
  async function autoSkips() {
    for (const s of C.SECTIONS) {
      const missing = s.needs.filter(n => val('equip.' + n + '.on_hand') === 'N');
      const cur = S().skips[s.prefix];
      const active = cur && cur.kind === 'skip';
      if (missing.length && !active) {
        const labels = missing.map(n => C.EQUIPMENT.find(e => e.id === n).label.replace(/ \(.*\)$/, '')).join(', ');
        await rec({ kind: 'skip', field: s.prefix, reason_code: 'equipment', note: labels + ' not on hand', auto: true, screen: 'gear' });
      } else if (!missing.length && active && cur.auto) {
        await rec({ kind: 'unskip', field: s.prefix, reason: 'Equipment now on hand', auto: true, screen: 'gear' });
      }
    }
  }
  async function addLocation() {
    const locs = C.locations(S());
    const n = locs.length ? Math.max.apply(null, locs.map(L => Number(L.slice(1)))) + 1 : 1;
    await rec({ kind: 'set', field: 'loc.L' + n + '.added', value: 'Y', unit: '', screen: 'locs', location: 'L' + n });
    go(vp('loc/L' + n));
  }
  // In-flow notice under the header / step bar. Auto-dismisses; a bottom sheet or a screen change clears it.
  function toast(msg, ms) {
    const t = $('#toast');
    if (sheet) { toastBelowInSheet(msg, ms); return; }
    t.innerHTML = '<div class="tmsg">' + esc(msg) + '</div>'; t.hidden = false;
    // The notice adds height under the pinned top bar; keep the first line of the screen in view.
    keepTopInView();
    clearTimeout(toast.t); toast.t = setTimeout(hideToast, ms || 1800);
  }
  // If the pinned top bar (header + notice + step bar) covers the first line of the screen, scroll it back into view.
  function keepTopInView() {
    const adjust = () => {
      const tb = $('#topbar').getBoundingClientRect().bottom;
      const first = main().firstElementChild;
      if (first && first.getBoundingClientRect().top < tb - 0.5) window.scrollBy(0, first.getBoundingClientRect().top - tb);
    };
    adjust();
    // The browser can scroll again after focus returns from the camera or a sheet; re-check once it settles.
    requestAnimationFrame(adjust); setTimeout(adjust, 150); setTimeout(adjust, 600);
  }
  function hideToast() { const t = $('#toast'); t.hidden = true; t.innerHTML = ''; }
  function toastBelowInSheet(msg, ms) {
    const sh = sheet.querySelector('.sheet'); let el = sh.querySelector('.snotice');
    if (!el) { el = document.createElement('div'); el.className = 'snotice tmsg'; sh.insertBefore(el, sh.firstChild); }
    el.textContent = msg;
    clearTimeout(toast.t); toast.t = setTimeout(() => el.remove(), ms || 1800);
  }

  document.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    const ds = b.dataset;
    if (ds.delvisit) { askDeleteVisit(ds.delvisit); return; }
    if (ds.go !== undefined) { closeSheet(true); go(ds.go); return; }
    if (ds.key) { if (kp && kp.keys === null && kp.kind !== 'volts' && kp.kind !== 'ma') return simpleKey(ds.key); return keyPress(ds.key); }
    if (ds.kmeter) { kp.meter = ds.kmeter; drawKeypad(); return; }
    if (ds.krange) { kp.range = ds.krange; drawKeypad(); return; }
    if (ds.cell) { const r = route(); kp = { key: ds.cell, point: 'pt.' + r.a + '.' + r.b }; sessionStorage.removeItem('fd_kp'); render(); return; }
    if (ds.num) { numSheet(ds.num, ds.kind, ds.label); return; }
    if (ds.menu) { fieldMenu(ds.menu); return; }
    if (ds.cond) {
      const key = 'pt.' + ds.cond + '.' + ds.dist + '.condition', own = val(key), eff = conditionOf(ds.cond, ds.dist);
      openSheet('<h2>Deck condition at ' + esc(ds.cond) + ' \u00b7 ' + ds.dist + ' ft from pool wall</h2><p class="small">Now: ' + esc(eff.v || 'not set') + (eff.from && eff.from !== 'point' ? ' (from the ' + eff.from + ' setting)' : '') + '</p>' +
        conditionChips(ds.cond, ds.dist, 'Set for this point') + '<button class="btn ghost" data-act="sheetcancel">Close</button>');
      return;
    }
    if (ds.preset) {
      await setValue(ds.preset, Number(ds.v), ds.unit || 'ft', {});
      render(); return;
    }
    if (ds.chip) {
      // update in place so a half-typed text field elsewhere on the screen is not redrawn
      const k = ds.chip;
      if (ds.v === '' && /\.condition$/.test(k)) { await rec({ kind: 'void', field: k, reason: 'Cleared by operator', prev_value: val(k), screen: route().screen }); render(); return; }
      b.parentNode.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b));
      if (val(k) !== ds.v) await rec({ kind: 'set', field: k, value: ds.v, unit: '', screen: route().screen, prev_value: S().fields[k] ? S().fields[k].value : undefined, supersedes: S().fields[k] ? S().fields[k].record_id : undefined, reason: S().fields[k] ? 'Changed' : undefined });
      if (k.startsWith('gnd.') || k.startsWith('site.pool_') || k.startsWith('site.deck_') || k.startsWith('site.water_') || k.startsWith('site.soil_') || k.startsWith('ref.') || k.startsWith('iso.') || k.startsWith('equip.shunt_box') || /\.kind$/.test(k) || /\.condition$/.test(k)) render();
      return;
    }
    if (ds.gear) { await setGear(ds.gear, ds.v); render(); return; }
    if (ds.skip) { askSkip(ds.skip, ds.skiplabel || ds.skip); return; }
    if (ds.skipreason) {
      const target = sheet.dataset.target, note = ($('#skipnote') || {}).value || '';
      closeSheet(true);
      await rec({ kind: 'skip', field: target, reason_code: ds.skipreason, note, screen: route().screen });
      if (kp && kp.keys && kp.key === target) { await commitAfterSkip(); return; }
      kp = null; render(); return;
    }
    if (ds.unskip) { closeSheet(true); await rec({ kind: 'unskip', field: ds.unskip, reason: 'Operator override: measure anyway', screen: route().screen }); render(); return; }
    if (ds.reason) { const note = ($('#reasonnote') || {}).value; const r = sheetResolve; sheetResolve = null; closeSheet(true); r(ds.reason + (note ? ': ' + note : '')); return; }
    if (ds.pview) { takePhoto(ds.pview); return; }
    if (ds.photo !== undefined) { askPhoto(ds.photo, ds.dist, ds.reading); return; }
    const act = ds.act;
    if (act === 'heatmap') { openHeatmap(ds.visit === '1'); return; }
    if (act === 'new') return newVisit(false);
    if (act === 'newex') return newVisit(true);
    if (act === 'delvisitok') return confirmDeleteVisit(ds.id);
    if (act === 'addloc') return addLocation();
    if (act === 'allgear') { for (const g of C.EQUIPMENT) if (val('equip.' + g.id + '.on_hand') !== 'Y') await rec({ kind: 'set', field: 'equip.' + g.id + '.on_hand', value: 'Y', unit: '', screen: 'gear' }); await autoSkips(); render(); return; }
    if (act === 'sheetcancel') { closeSheet(); if (kp && !kp.keys) kp = null; return; }
    if (act === 'void') { const k = ds.key; closeSheet(true); await rec({ kind: 'void', field: k, reason: 'Cleared by operator', prev_value: S().fields[k].value, supersedes: S().fields[k].record_id, screen: route().screen }); render(); return; }
    if (act === 'share') return doExport(true);
    if (act === 'download') return doExport(false);
  });
  async function commitAfterSkip() {
    const cur = kp; sessionStorage.removeItem('fd_kp');
    const i = cur.keys.findIndex(x => x.key === cur.key);
    let nxt = null;
    for (let j = i + 1; j < cur.keys.length; j++) if (!skipOf(cur.keys[j].key)) { nxt = cur.keys[j].key; break; }
    kp = nxt ? { key: nxt, point: cur.point } : null; render();
  }
  async function simpleKey(k) {
    if (/^[0-9]$/.test(k)) kp.buf = kp.buf.length < 10 ? kp.buf + k : kp.buf;
    else if (k === '.') { if (kp.buf.indexOf('.') < 0) kp.buf = (kp.buf || '0') + '.'; }
    else if (k === '-') kp.buf = kp.buf[0] === '-' ? kp.buf.slice(1) : '-' + kp.buf;
    else if (k === 'BS') kp.buf = kp.buf.slice(0, -1);
    else if (k === 'X') { closeSheet(true); kp = null; return; }
    else if (k === 'SKIP') { const key = kp.key, l = kp.label; kp = null; askSkip(key, l); return; }
    else if (k === 'NEXT') {
      const key = kp.key, unit = { ft: 'ft', in: 'in', ohm: 'ohm', a: 'A', hz: 'Hz', f: 'F' }[kp.kind] || '', buf = kp.buf;
      closeSheet(true); kp = null;
      if (buf && isFinite(Number(buf))) await setValue(key, Number(buf), unit, {});
      render(); return;
    }
    drawSimpleKeypad();
  }

  // Text fields: save when the field is left, and when the page is hidden (camera hand-off).
  document.addEventListener('change', async e => {
    const t = e.target;
    if (t.id === 'camera') { await onPhotoFile(t.files && t.files[0]); return; }
    if (t.dataset && t.dataset.text) await saveText(t);
    if (t.dataset && t.dataset.select) await saveSelect(t);
  });
  async function saveSelect(t) {
    const k = t.dataset.select; const v = t.value;
    if (!V) return;
    if (String(val(k) || '') === String(v)) return;
    await rec({ kind: 'set', field: k, value: v, unit: '', screen: route().screen, prev_value: S().fields[k] ? S().fields[k].value : undefined, supersedes: S().fields[k] ? S().fields[k].record_id : undefined, reason: S().fields[k] ? 'Changed' : undefined });
    if (k === 'site.soil_state') {
      const zones = C.soilLibraryZones(soilLib(), v);
      const cur = val('site.soil_zone');
      if (cur && !zones.some(z => z.zone_id === cur)) {
        await rec({ kind: 'set', field: 'site.soil_zone', value: '', unit: '', screen: 'site', reason: 'State changed' });
      } else if (!cur && zones.length === 1) {
        await rec({ kind: 'set', field: 'site.soil_zone', value: zones[0].zone_id, unit: '', screen: 'site' });
      }
      if (!val('site.soil_season')) await rec({ kind: 'set', field: 'site.soil_season', value: 'normal', unit: '', screen: 'site' });
    }
    if (k === 'site.soil_zone' && v === 'GA-PIEDMONT' && !val('site.soil_variant')) {
      await rec({ kind: 'set', field: 'site.soil_variant', value: '3-layer', unit: '', screen: 'site' });
    }
    render();
  }
  async function saveText(t) {
    const k = t.dataset.text; const v = t.value.trim();
    const f = S().fields[k];
    sessionStorage.removeItem('fd_txt_' + k);
    if ((f ? String(f.value === null ? '' : f.value) : '') === v) return;
    await rec({ kind: 'set', field: k, value: v, unit: '', screen: route().screen, prev_value: f ? f.value : undefined, supersedes: f ? f.record_id : undefined, reason: f ? 'Text edit' : undefined });
    if (k === 'site.site_id') $('#hdr-site').textContent = siteVal('site_id') || '';
  }
  document.addEventListener('input', e => { const t = e.target; if (t.dataset && t.dataset.text) sessionStorage.setItem('fd_txt_' + t.dataset.text, t.value); });
  function flushText() { const a = document.activeElement; if (a && a.dataset && a.dataset.text && V) saveText(a); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushText(); });
  window.addEventListener('pagehide', flushText);
  window.addEventListener('hashchange', () => { flushText(); render(); });

  // ---------- start ----------
  async function openDeepLinkedVisit() {
    const deep = C.parseVisitDeepLink(location.search, location.hash);
    if (!deep) return false;
    const visits = await D.listVisits();
    const match = C.resolveVisitDeepLink(deep, visits);
    if (!match) return false;
    let screen = 'review';
    try {
      const saved = localStorage.getItem('fieldDataApp.lastScreen.' + match.visit_id);
      if (saved) screen = saved;
    } catch (e) { /* storage unavailable */ }
    const routeNow = sessionStorage.getItem('fd_route') || '';
    if (routeNow.indexOf('/' + match.visit_id + '/') >= 0) {
      location.hash = routeNow;
    } else {
      location.hash = '#/v/' + match.visit_id + '/' + screen;
    }
    return true;
  }
  window.addEventListener('load', async () => {
    if ('serviceWorker' in navigator) { try { await navigator.serviceWorker.register('sw.js'); } catch (e) { } }
    const opened = await openDeepLinkedVisit();
    if (!opened && !location.hash && sessionStorage.getItem('fd_route')) location.replace(sessionStorage.getItem('fd_route'));
    $('#ver').textContent = 'DRAFT \u00b7 app ' + C.APP_VERSION;
    render();
  });
  self.FDApp = { render, state: () => V };
})();
