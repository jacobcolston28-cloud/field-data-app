/* Field Data app - data model and field-check core. DRAFT.
   Pure functions only (no DOM, no storage) so the same file runs in the
   phone app and in Node tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FDCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const APP_VERSION = '0.1.11-draft';
  const SCHEMA_VERSION = 1;
  const CALC_VERSION = 'calc-0.1.5-draft';
  const FIELD_GUIDE_PDF = 'docs/Pool_Shock_Site_Field_Testing_Guide.pdf';
  const HEATMAP_HTML = 'docs/pool-heatmap.html';
  const SOIL_LIBRARY_JS = 'soil-library.js';
  const HEATMAP_HANDOFF_KEY = 'fieldDataApp.heatmapHandoff';

  // Shunt box taps, highest first (the order they are read at a point).
  const TAPS = [
    { code: 'T20k', nominal: 20000, label: '20 k\u03a9' },
    { code: 'T10k', nominal: 10000, label: '10 k\u03a9' },
    { code: 'T3k', nominal: 3000, label: '3 k\u03a9' },
    { code: 'T1k', nominal: 1000, label: '1 k\u03a9' },
    { code: 'T500', nominal: 500, label: '500 \u03a9' },
    { code: 'T200', nominal: 200, label: '200 \u03a9' },
  ];
  const TAP_2K = { code: 'T2k', nominal: 2000, label: '2 k\u03a9' };
  const DEFAULT_SHUNT_MODEL = 'rotary';
  const SHUNT_MODELS = [
    { code: 'rotary', label: 'NEV-50 Lite \u2014 Rotary Switch (0\u20139 dial)' },
    { code: 'banana', label: 'NEV-50 Lite \u2014 Banana-Plug LV1' },
  ];
  const ROTARY_POSITIONS = [
    { pos: 0, tap: null, label: 'OPEN (Voc)' },
    { pos: 1, tap: 'T200', nominal: 200, label: '200 \u03a9' },
    { pos: 2, tap: 'T500', nominal: 500, label: '500 \u03a9' },
    { pos: 3, tap: 'T1k', nominal: 1000, label: '1 k\u03a9' },
    { pos: 4, tap: 'T2k', nominal: 2000, label: '2 k\u03a9' },
    { pos: 5, tap: 'T3k', nominal: 3000, label: '3 k\u03a9' },
    { pos: 6, tap: 'T10k', nominal: 10000, label: '10 k\u03a9' },
    { pos: 7, tap: 'T20k', nominal: 20000, label: '20 k\u03a9', pool_target: true },
    { pos: 8, tap: 'T300', nominal: 300, label: 'EXT R (J14/J15)' },
    { pos: 9, tap: null, label: 'OPEN (spare)' },
  ];
  const ROTARY_HOOKUP_NOTE = '7-jack hookup: J1 IN red, J2 SOURCE COM black, J4 FUSED OUT red \u2192 Brymen +, J6 SHUNT IN red \u2192 Brymen COM + Fluke V+ stacked, J5 COM black \u2192 Fluke \u2212, J14/J15 EXT R.';
  const WENNER_SPACINGS_FT = [2, 5, 10, 20, 40];
  const WENNER_STAKE_NOTE = 'Stake depth b ≤ a/20. Keep stakes shallow relative to spacing.';
  const MAKE_SAFE_TEXT = 'STOP – make safe (above 20 V): do not connect the shunt box.';
  const TARGET_NOTE = 'Pool target: ≤0.5 V on Pos 7 (20 kΩ). Homeowner goal: ≤1 V. Both are targets, not pass/fail limits.';
  const PROCEDURE_ORDER = 'Order: 1. Site, shell and safety intake. 2. As-found AEMC 6417 clamp readings (C1–C5) and bond continuity, before any switching or lifts, after the required isolation checks. 3. Remote-earth dual-probe check. 4. Shunt-box readings: water, deck and metal. 5. Repeat readings. 6. Fall of potential, only if an isolated rod needs testing. 7. Wenner soil test, Lines A and B. 8. Photos, review and export.';
  const DUAL_PROBE_TEXT = 'Drive two remote-earth probes, R1 and R2, about 25 ft (7.6 m) apart. Measure each probe voltage independently. Difference = |V_R1 − V_R2| / the larger of |V_R1| and |V_R2| × 100. Tie the probes together only if the difference is 2% or less; otherwise move both farther out and repeat.';
  const FOP_TEXT = 'Fall of potential (IEEE 81-2025): place the current probe 5–10 times the largest dimension of the electrode or grid under test away. Read at 52%, 62% and 72% of that distance; the 52% and 72% readings should be within 3% of the 62% reading. Otherwise move the current probe farther out and repeat. The 62% rule assumes fairly uniform soil and no external ground connections.';
  const BUILD_ERAS = [
    { code: 'pre2005', label: 'Before 2005' },
    { code: '2005_2007', label: '2005–2007' },
    { code: '2008_2020', label: '2008–2020 or NEC 2023 before TIA 70-23-9' },
    { code: 'nec2023_tia', label: 'NEC 2023 + TIA 70-23-9' },
    { code: 'unknown', label: 'Unknown' },
  ];
  const CENTERLINE_STATIONS_FT = [1, 2, 3, 5, 8];
  const MIDSPAN_NOTE = 'Mid-span deck touch points sit between bonding ties / corners. On outer-ring retrofits, 3D FEM showed mid-span ripple is the governing deck touch metric.';

  // BM869S mA-range burden, 3.3 mV/mA (maker figure, no tolerance stated).
  const BM869S_BURDEN_OHM = 3.3;

  const FLUKE_RANGES = [
    { code: 'mV', label: 'AC mV (600 mV)', full: 0.6 },
    { code: '6V', label: '6 V', full: 6 },
    { code: '60V', label: '60 V', full: 60 },
    { code: '600V', label: '600 V', full: 600 },
  ];
  const BM_RANGES = [
    { code: '500uA', label: '500 \u00b5A', full: 0.5 },
    { code: '5000uA', label: '5000 \u00b5A', full: 5 },
    { code: '50mA', label: '50 mA', full: 50 },
    { code: '500mA', label: '500 mA', full: 500 },
  ];

  const EQUIPMENT = [
    { id: 'fluke87v', label: 'Fluke 87V (volts)', serial: true },
    { id: 'bm869s_1', label: 'Brymen BM869S #1 (mA)', serial: true },
    { id: 'bm869s_2', label: 'Brymen BM869S #2 (mA)', serial: true },
    { id: 'shunt_box', label: 'NEV-50 Lite shunt box', serial: true },
    { id: 'ref_rod', label: 'Reference rod and leads', serial: false },
    { id: 'tape', label: 'Tape measure / wheel', serial: false },
    { id: 'aemc6417', label: 'AEMC 6417 clamp ground tester', serial: true },
    { id: 'aemc4620', label: 'AEMC 6472 / 4620 ground tester', serial: true },
    { id: 'rubber_mat', label: 'Insulated rubber mat', serial: false },
    { id: 'dielectric_boots', label: 'Dielectric rubber boots (4)', serial: false },
  ];
  const CLAMP_CHECKS = [
    { id: 'c1', label: 'C1 service GEC', current: true },
    { id: 'c2', label: 'C2 pool pump / heater #8 bonding conductor', current: true },
    { id: 'c3', label: 'C3 metallic water-pipe jumper / intersystem bonding bus', current: true },
    { id: 'c4', label: 'C4 utility pole or pad-transformer ground', current: true },
    { id: 'c5', label: 'C5 CATV / communications shield', current: true },
    { id: 't1', label: 'T1 neutral-to-bond continuity', current: true, pass_below: 1.0 },
  ];

  // Sections: key prefix and the gear each one needs.
  const SECTIONS = [
    { id: 'taps', prefix: 'tap', label: 'Shunt tap resistances', needs: ['shunt_box'] },
    { id: 'reference', prefix: 'ref', label: 'Remote-earth reference', needs: ['ref_rod', 'tape'] },
    { id: 'contact', prefix: 'pt', label: 'Contact readings (shunt box)', needs: ['fluke87v', 'shunt_box'] },
    { id: 'ground4620', prefix: 'gnd', label: 'Ground resistance (AEMC 4620)', needs: ['aemc4620'] },
    { id: 'clamp6417', prefix: 'clamp', label: 'Clamp loop (AEMC 6417)', needs: ['aemc6417'] },
    { id: 'isolator', prefix: 'iso', label: 'Utility isolator and telecom/metallic bypass', needs: ['fluke87v'] },
  ];

  // Pool shell source impedances from Georgia Piedmont 3D FEM (DRAFT).
  const POOL_SHELLS = [
    { code: 'gunite', label: 'Gunite / Shotcrete', z_ohm: 39, high_z: false },
    { code: 'steel_vinyl', label: 'Steel-Wall Vinyl Liner', z_ohm: 44, high_z: false },
    { code: 'polymer_vinyl', label: 'Polymer-Wall Vinyl Liner', z_ohm: 234, high_z: true },
    { code: 'fiberglass', label: 'Fiberglass', z_ohm: 236, high_z: true },
  ];
  const POOL_BONDING = [
    { code: 'ring8', label: '#8 AWG Cu ring only' },
    { code: 'grid3ft', label: '3 ft (0.91 m) bonded Cu grid' },
    { code: 'deck_tied', label: 'Bonded deck steel tied to pool bond' },
    { code: 'deck_untied', label: 'Deck steel not tied to pool bond' },
    { code: 'none', label: 'No perimeter bond' },
    { code: 'unknown', label: 'Unknown' },
  ];
  const POOL_DECK = [
    { code: 'concrete', label: 'Concrete' },
    { code: 'pavers', label: 'Pavers' },
  ];
  const POOL_WATER = [
    { code: 'fresh', label: 'Fresh' },
    { code: 'salt', label: 'Salt' },
  ];
  const HIGH_Z_SAG_NOTE = 'On high-impedance non-conductive shells (polymer-wall vinyl ~234 \u03a9 / fiberglass ~236 \u03a9), a 300 \u03a9 shunt can sag by ~40\u201345% (\u221243.1% in 3D FEM) even when open-circuit/20 k\u03a9 touch voltage is elevated (>1.0 V). Steel-wall vinyl (~44 \u03a9) behaves like gunite (~39 \u03a9).';
  const ISOLATOR_CHECKS = [
    { id: 'utility', label: 'Utility neutral isolator' },
    { id: 'coax', label: 'CATV / coax shield isolation' },
    { id: 'pipe', label: 'Metallic pipe / telecom bypass' },
  ];
  const ISOLATOR_NOTE = 'Even with a clean utility neutral isolator, neighboring ground domes can still earth-couple ~0.25 V under the deck (and invert a ~98 ft remote-rod reading). A single ~0.8 \u03a9 CATV/coax shield or metallic-pipe bypass can leak ~81% of neighborhood NEV back onto the bonded system, so verify coax/telecom/metallic-pipe isolation before concluding an isolator failed.';

  const SKIP_REASONS = [
    { code: 'equipment', label: 'Equipment not on hand' },
    { code: 'no_access', label: 'No access' },
    { code: 'weather', label: 'Weather' },
    { code: 'unsafe', label: 'Unsafe' },
    { code: 'other', label: 'Other', button: 'Other (add a note)' },
  ];
  const EDIT_REASONS = ['Mis-keyed', 'Re-read', 'Later correction', 'Other'];

  // ---------- small helpers ----------
  function pad(n, w) { n = String(n); while (n.length < (w || 2)) n = '0' + n; return n; }
  function isoLocal(d) {
    d = d || new Date();
    const off = -d.getTimezoneOffset();
    const sign = off >= 0 ? '+' : '-';
    const a = Math.abs(off);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' +
      pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) + '.' + pad(d.getMilliseconds(), 3) +
      sign + pad(Math.floor(a / 60)) + ':' + pad(a % 60);
  }
  function fmtET(iso) {
    if (!iso) return '';
    try {
      const s = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric',
        hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(new Date(iso));
      return s + ' ET';
    } catch (e) { return iso; }
  }
  function canonical(obj) {
    if (obj === null || typeof obj !== 'object') return JSON.stringify(obj === undefined ? null : obj);
    if (Array.isArray(obj)) return '[' + obj.map(canonical).join(',') + ']';
    const keys = Object.keys(obj).filter(k => obj[k] !== undefined).sort();
    return '{' + keys.map(k => JSON.stringify(k) + ':' + canonical(obj[k])).join(',') + '}';
  }
  function recordForHash(r) { const c = Object.assign({}, r); delete c.hash; return canonical(c); }

  // Pure-JS SHA-256 (fallback when crypto.subtle is missing, e.g. file://).
  const K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  function sha256Bytes(bytes) {
    const l = bytes.length, bl = ((l + 9 + 63) >> 6) << 6;
    const m = new Uint8Array(bl); m.set(bytes); m[l] = 0x80;
    const dv = new DataView(m.buffer);
    dv.setUint32(bl - 4, (l * 8) >>> 0); dv.setUint32(bl - 8, Math.floor(l / 0x20000000));
    const H = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
    const W = new Uint32Array(64);
    for (let o = 0; o < bl; o += 64) {
      for (let i = 0; i < 16; i++) W[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) {
        const a = W[i - 15], b = W[i - 2];
        const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
        const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + W[i]) | 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const mj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + mj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
    return Array.from(H).map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
  function utf8(s) { return new TextEncoder().encode(s); }
  async function sha256Hex(data) {
    const bytes = typeof data === 'string' ? utf8(data) : data;
    const subtle = (typeof crypto !== 'undefined' && crypto.subtle) ? crypto.subtle : null;
    if (subtle) {
      try {
        const buf = await subtle.digest('SHA-256', bytes);
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
      } catch (e) { /* fall through */ }
    }
    return sha256Bytes(bytes);
  }
  async function hashRecord(r) { return sha256Hex(recordForHash(r)); }
  async function verifyChain(records) {
    let prev = 'GENESIS';
    const sorted = records.slice().sort((a, b) => a.seq - b.seq);
    for (let i = 0; i < sorted.length; i++) {
      const r = sorted[i];
      if (r.seq !== i + 1) return { ok: false, at: r.seq, why: 'sequence gap' };
      if (r.prev_hash !== prev) return { ok: false, at: r.seq, why: 'previous hash does not match' };
      const h = await hashRecord(r);
      if (h !== r.hash) return { ok: false, at: r.seq, why: 'record hash does not match' };
      prev = r.hash;
    }
    return { ok: true, count: sorted.length, last_hash: prev };
  }

  // ---------- state from the log ----------
  // Record kinds: set, void, skip, unskip, photo, export, note
  function buildState(records) {
    const sorted = records.slice().sort((a, b) => a.seq - b.seq);
    const fields = {};   // key -> {value, unit, meter, range, record_id, ts, status:'set'|'void'}
    const history = {};  // key -> [records]
    const skips = {};    // target -> latest skip/unskip record
    const photos = [];
    const exports = [];
    for (const r of sorted) {
      if (r.kind === 'set' || r.kind === 'void') {
        (history[r.field] = history[r.field] || []).push(r);
        fields[r.field] = { value: r.kind === 'void' ? null : r.value, unit: r.unit, meter: r.meter, range: r.range,
          record_id: r.record_id, ts: r.ts, status: r.kind, reason: r.reason };
      } else if (r.kind === 'skip' || r.kind === 'unskip') {
        (history[r.field] = history[r.field] || []).push(r);
        skips[r.field] = r;
      } else if (r.kind === 'photo') {
        photos.push(r);
      } else if (r.kind === 'export') {
        exports.push(r);
      }
    }
    return { fields, history, skips, photos, exports, records: sorted };
  }

  // A skip on target T covers key K if K === T or K starts with T + '.'.
  // The most specific active skip wins; a later value set on the exact key
  // clears a field-level skip on that key.
  function skipFor(state, key) {
    let best = null;
    for (const t in state.skips) {
      const r = state.skips[t];
      if (r.kind !== 'skip') continue;
      if (key === t || key.indexOf(t + '.') === 0) {
        if (key === t) {
          const f = state.fields[key];
          if (f && f.ts && f.status === 'set' && seqOf(state, f.record_id) > r.seq) continue;
        }
        if (!best || t.length > best.field.length) best = r;
      }
    }
    return best;
  }
  function seqOf(state, id) { const r = state.records.find(x => x.record_id === id); return r ? r.seq : 0; }
  function skipText(r) {
    if (!r) return '';
    const lab = (SKIP_REASONS.find(s => s.code === r.reason_code) || {}).label || r.reason_code;
    return lab + (r.note ? ' \u2013 ' + r.note : '');
  }

  // Resolve one input: {ok, v} or {ok:false, why}
  function input(state, key) {
    const sk = skipFor(state, key);
    if (sk) return { ok: false, skipped: true, why: 'Not measured \u2013 ' + skipText(sk) };
    const f = state.fields[key];
    if (!f || f.value === null || f.value === undefined || f.value === '') return { ok: false, why: 'Not entered' };
    const v = Number(f.value);
    if (!isFinite(v)) return { ok: false, why: 'Not a number' };
    return { ok: true, v, f };
  }
  function fieldStatus(state, key) {
    if (skipFor(state, key)) return 'SKIPPED';
    const f = state.fields[key];
    if (!f || f.value === null || f.value === undefined || f.value === '') return 'BLANK';
    return 'MEASURED';
  }

  // ---------- field checks (warn, never block) ----------
  function rangeFlags(kind, v, range, ctx) {
    const flags = [];
    if (v === null || v === undefined || !isFinite(v)) return flags;
    const av = Math.abs(v);
    if (kind === 'volts') {
      const rg = FLUKE_RANGES.find(r => r.code === range);
      if (rg && av > rg.full) flags.push('Above the ' + rg.label + ' range: check the range on the meter and the chip.');
      if (av < 0.6 && range && range !== 'mV') flags.push('Below about 0.6 V: use the Fluke AC mV range (the 6 V range is not specified there).');
      if (rg && av < 0.03 * rg.full) flags.push('Under 3% of the ' + rg.label + ' range.');
      if (ctx && ctx.noise_floor_v !== undefined && av <= ctx.noise_floor_v) flags.push('At or below the leads-open noise floor (' + fmtV(ctx.noise_floor_v) + ').');
    } else if (kind === 'ma') {
      const rg = BM_RANGES.find(r => r.code === range);
      if (rg && av > rg.full) flags.push('Above the BM869S ' + rg.label + ' range: check the range on the meter and the chip.');
      if (rg && av < 0.05 * rg.full) flags.push('Under 5% of the BM869S ' + rg.label + ' range.');
      if (av < 2.5) flags.push('Under 2.50 mA: advisory reading.');
    }
    return flags;
  }
  function fmtV(v) {
    if (v === null || v === undefined || !isFinite(v)) return '';
    return Math.abs(v) < 1 ? (v * 1000).toFixed(1) + ' mV' : v.toFixed(3) + ' V';
  }
  function fmtFt(ft, dp) {
    if (ft === null || ft === undefined || !isFinite(ft)) return '';
    dp = dp === undefined ? 1 : dp;
    return Number(ft).toFixed(dp) + ' ft (' + (ft * 0.3048).toFixed(2) + ' m)';
  }
  function fmtIn(inch) {
    if (inch === null || inch === undefined || !isFinite(inch)) return '';
    return Number(inch).toFixed(1) + ' in (' + (inch * 25.4).toFixed(1) + ' mm)';
  }
  function fmtRho(rhoFt) {
    if (rhoFt === null || rhoFt === undefined || !isFinite(rhoFt)) return '';
    return Number(rhoFt).toFixed(1) + ' \u03a9\u00b7ft (' + (rhoFt * 0.3048).toFixed(1) + ' \u03a9\u00b7m)';
  }
  function displayFor(key, value, unit) {
    if (value === null || value === undefined || value === '') return '';
    const n = Number(value);
    if ((unit === 'ft' || /_ft$/.test(key)) && isFinite(n)) return fmtFt(n);
    if ((unit === 'in' || /_in$/.test(key)) && isFinite(n)) return fmtIn(n);
    if (/\.rho$/.test(key) && isFinite(n)) return fmtRho(n);
    return String(value) + (unit ? ' ' + unit : '');
  }
  function shuntModel(state) {
    const v = state ? String(fieldText(state, 'equip.shunt_box.model') || '') : '';
    return v === 'banana' ? 'banana' : DEFAULT_SHUNT_MODEL;
  }
  function tapsFor(state) {
    if (shuntModel(state) !== 'rotary') return TAPS.slice();
    return [
      { code: 'T20k', nominal: 20000, label: '20 k\u03a9', pos: 7, pool_target: true },
      { code: 'T10k', nominal: 10000, label: '10 k\u03a9', pos: 6 },
      { code: 'T3k', nominal: 3000, label: '3 k\u03a9', pos: 5 },
      { code: 'T2k', nominal: 2000, label: '2 k\u03a9', pos: 4 },
      { code: 'T1k', nominal: 1000, label: '1 k\u03a9', pos: 3 },
      { code: 'T500', nominal: 500, label: '500 \u03a9', pos: 2 },
      { code: 'T200', nominal: 200, label: '200 \u03a9', pos: 1 },
    ];
  }
  function rotaryPosFor(code) {
    return ROTARY_POSITIONS.find(p => p.tap === code) || null;
  }
  function probeDiffPct(v1, v2) {
    const a = Number(v1), b = Number(v2);
    if (!isFinite(a) || !isFinite(b)) return { ok: false, why: 'Need V_R1 and V_R2' };
    const m = Math.max(Math.abs(a), Math.abs(b));
    if (m === 0) return { ok: false, why: 'Both probe voltages are zero' };
    return { ok: true, v: Math.abs(a - b) / m * 100 };
  }
  function wennerRho(aFt, rOhm) {
    const a = Number(aFt), r = Number(rOhm);
    if (!isFinite(a) || !isFinite(r) || a <= 0) return { ok: false, why: 'Need spacing and resistance' };
    const rho_ft = 2 * Math.PI * a * r;
    return { ok: true, rho_ft, rho_m: rho_ft * 0.3048 };
  }
  function wennerStakeMaxIn(aFt) {
    return Number(aFt) / 20 * 12;
  }
  function wennerRows(state) {
    const rows = [];
    for (const line of ['A', 'B']) {
      for (const a of WENNER_SPACINGS_FT) {
        const r = input(state, 'gnd.wenner.' + line + '.' + a + '.r_ohm');
        const b = input(state, 'gnd.wenner.' + line + '.' + a + '.b_in');
        const rho = r.ok ? wennerRho(a, r.v) : { ok: false, why: r.why };
        rows.push({ line, a_ft: a, r, b, rho, stake_max_in: wennerStakeMaxIn(a) });
      }
    }
    return rows;
  }
  function fieldText(state, key) {
    const f = state.fields[key];
    if (!f || f.value === null || f.value === undefined || f.value === '') return '';
    return f.value;
  }
  function isHighZShell(code) {
    const s = POOL_SHELLS.find(x => x.code === code);
    return !!(s && s.high_z);
  }
  function shuntSagPct(v20, v300) {
    const a = Number(v20), b = Number(v300);
    if (v20 === null || v20 === undefined || v20 === '' || v300 === null || v300 === undefined || v300 === '' || !isFinite(a) || !isFinite(b))
      return { ok: false, why: 'Need both 20 k\u03a9 and 300 \u03a9 readings' };
    if (a === 0) return { ok: false, why: '20 k\u03a9 reading is zero' };
    return { ok: true, v: (b - a) / a * 100 };
  }
  function poolTargetFlags(v) {
    const flags = [];
    if (v === null || v === undefined || !isFinite(v)) return flags;
    const av = Math.abs(v);
    if (av > 0.5) flags.push('Above 0.5 V pool target on 20 k\u03a9');
    if (av > 1.0) flags.push('Above 1 V homeowner goal');
    return flags;
  }
  function poolShellGuidance(state, loc, dist) {
    const shell = String(fieldText(state, 'site.pool_shell') || '');
    const high_z = isHighZShell(shell);
    const flags = [];
    let v20 = null, v300 = null, sag = { ok: false, why: 'Need both 20 k\u03a9 and 300 \u03a9 readings' };
    const take = (L, d) => {
      const a = input(state, 'pt.' + L + '.' + d + '.T20k.vsh_v');
      const b = input(state, 'pt.' + L + '.' + d + '.shunt300_vsh_v');
      if (a.ok) {
        v20 = a.v;
        for (const f of poolTargetFlags(a.v)) if (flags.indexOf(f) < 0) flags.push(f);
      }
      if (b.ok) v300 = b.v;
      if (a.ok && b.ok && !sag.ok) sag = shuntSagPct(a.v, b.v);
    };
    if (loc && dist) take(loc, dist);
    else {
      for (const L of locations(state)) for (const d of pointsWithData(state, L)) take(L, d);
    }
    let note = '';
    if (high_z || sag.ok) {
      note = HIGH_Z_SAG_NOTE;
      if (sag.ok) note = '300 \u03a9 shunt sag from 20 k\u03a9: ' + sag.v.toFixed(1) + '%. ' + note;
    }
    return { shell, high_z, sag, flags, note, v20, v300 };
  }
  function remoteRodCheck(state) {
    const d = input(state, 'ref.gec_to_remote_ft');
    const spacing = input(state, 'ref.neighbor_spacing_ft');
    const probeGap = input(state, 'ref.r1_r2_spacing_ft');
    const v1 = input(state, 'ref.v_r1_v');
    const v2 = input(state, 'ref.v_r2_v');
    const nearby = String(fieldText(state, 'ref.nearby_neighbor_rods') || '') === 'Y';
    const skipped = !!(skipFor(state, 'ref') || skipFor(state, 'ref.v_r1_v') || skipFor(state, 'ref.v_r2_v'));
    const diff = (v1.ok && v2.ok) ? probeDiffPct(v1.v, v2.v) : { ok: false, why: 'Need V_R1 and V_R2' };
    const within = diff.ok && diff.v <= 2.0 + 1e-9;
    const qualified = within && !skipped;
    const tie_enabled = qualified;
    const tied = qualified && String(fieldText(state, 'ref.tied_together') || '') === 'Y';
    const suburban = nearby || (spacing.ok && spacing.v >= 15 && spacing.v <= 40);
    const dist = d.ok ? d.v : null;
    const inBand = dist !== null && dist >= 90 && dist <= 105;
    const lower_bound = !qualified && (inBand || skipped || (diff.ok && !within) || (!diff.ok && dist !== null));
    let warning = '';
    if (!qualified) {
      warning = (diff.ok && !within
        ? 'R1 and R2 differ by ' + diff.v.toFixed(1) + '% (over 2.0%). Relocate further out'
        : 'Remote-earth dual-probe check is not qualified. Relocate further out') +
        ' and drive R1 and R2 approximately 25 ft (7.62 m) apart in open yard clear of the pool and neighbor ground-rod earth domes. ' +
        'An unqualified rod is a lower bound: neighboring ground rods (~20\u201330 ft side-yard spacing) can raise earth potential ~5\u00d7 vs an isolated lot and cause 13\u201334% under-reading of true remote NEV.';
      if (inBand && dist !== null) warning = 'Unqualified remote rod at ' + fmtFt(dist) + '. ' + warning;
    }
    return { qualified, lower_bound, warning, suburban, distance_ft: dist, probe_spacing_ft: probeGap.ok ? probeGap.v : null,
      diff_pct: diff, tie_enabled, tied, v_r1: v1.ok ? v1.v : null, v_r2: v2.ok ? v2.v : null };
  }
  function isolatorResults(state) {
    return ISOLATOR_CHECKS.map(c => {
      const prefix = 'iso.' + c.id;
      const sk = skipFor(state, prefix) || skipFor(state, prefix + '.status');
      const statusRaw = String(fieldText(state, prefix + '.status') || '');
      const status = sk ? 'skipped' : statusRaw;
      const reason = sk ? skipText(sk) : String(fieldText(state, prefix + '.reason') || '');
      const r = input(state, prefix + '.r_ohm');
      const v = input(state, prefix + '.v');
      const i = input(state, prefix + '.i_ma');
      return { id: c.id, label: c.label, status, reason,
        r_ohm: r.ok ? r.v : null, v: v.ok ? v.v : null, i_ma: i.ok ? i.v : null };
    });
  }

  function k20Words(k) {
    if (k < 0.90) return { word: 'SOURCE TOO SOFT', recorded: k };
    if (k < 1.00) return { word: 'VALID', recorded: k };
    if (k <= 1.02) return { word: 'VALID (record as 1.00)', recorded: 1.00 };
    return { word: 'RE-READ ONCE, then REJECT and check leads / source drift', recorded: null };
  }
  function targetWords(v) {
    if (v > 1.0) return 'Above 1 V homeowner goal (above 0.5 V target)';
    if (v > 0.5) return 'Above 0.5 V target';
    return 'At or below 0.5 V target';
  }
  function makeSafeFlag(v) {
    const n = Number(v);
    if (!isFinite(n) || Math.abs(n) <= 20) return '';
    return MAKE_SAFE_TEXT;
  }
  function fopDeviation(r52, r62, r72) {
    const a = Number(r52), b = Number(r62), c = Number(r72);
    if (![a, b, c].every(isFinite) || b === 0) return { ok: false, why: 'Need R52, R62 and R72' };
    const d52 = Math.abs(a - b) / Math.abs(b) * 100;
    const d72 = Math.abs(c - b) / Math.abs(b) * 100;
    const largest = Math.max(d52, d72);
    return { ok: true, d52: d52, d72: d72, largest_pct: largest, within_3pct: d52 <= 3 && d72 <= 3 };
  }
  function wennerLineDiff(rhoA, rhoB) {
    const a = Number(rhoA), b = Number(rhoB);
    if (!isFinite(a) || !isFinite(b)) return { ok: false, why: 'Need Line A and Line B' };
    const m = Math.max(Math.abs(a), Math.abs(b));
    if (m === 0) return { ok: true, pct: 0, flag: false };
    const pct = Math.abs(a - b) / m * 100;
    return { ok: true, pct: pct, flag: pct > 25 };
  }
  function clampFlags(row) {
    const flags = [];
    const cal = Number(row && row.cal_ohm);
    const z = Number(row && row.z_ohm);
    const i = Number(row && row.i_a);
    if (row && row.cal_ohm !== '' && row.cal_ohm != null && isFinite(cal) && (cal < 4.8 || cal > 5.2))
      flags.push('Calibration loop outside 4.8–5.2 Ω (VERIFY)');
    if (isFinite(i) && Math.abs(i) > 5) flags.push('Z not valid – noise');
    if (isFinite(z) && isFinite(i) && Math.abs(z * i) > 50) flags.push('STOP – hazard');
    return flags;
  }

  // Calcs for one point (location + distance). Prefix 'pt.<L>.<d>'
  function pointCalcs(state, loc, dist) {
    const p = 'pt.' + loc + '.' + dist;
    const voc = input(state, p + '.voc_v');
    const nf = input(state, 'pre.noise_floor_v');
    const ctx = nf.ok ? { noise_floor_v: nf.v } : {};
    const out = { voc, taps: [], k20: null, target: null };
    if (voc.ok) out.voc_flags = rangeFlags('volts', voc.v, voc.f.range, ctx); else out.voc_flags = [];
    if (voc.ok && makeSafeFlag(voc.v)) out.voc_flags = out.voc_flags.concat([makeSafeFlag(voc.v)]);
    let prev = null;
    for (const t of tapsFor(state)) {
      const vk = p + '.' + t.code + '.vsh_v', ik = p + '.' + t.code + '.i_ma';
      const vsh = input(state, vk), ima = input(state, ik);
      const rt = input(state, 'tap.' + t.code + '.r_meas_ohm');
      const row = { tap: t, vsh, ima, rt, flags_v: [], flags_i: [], checks: [] };
      if (vsh.ok) row.flags_v = rangeFlags('volts', vsh.v, vsh.f.range, ctx);
      if (ima.ok) row.flags_i = rangeFlags('ma', ima.v, ima.f.range);
      // I x R against Vsh
      if (vsh.ok && ima.ok && rt.ok) {
        const ixr = ima.v / 1000 * rt.v;
        const pct = vsh.v !== 0 ? (ixr - vsh.v) / vsh.v * 100 : null;
        row.ixr = { ok: true, v: ixr };
        row.check_pct = { ok: pct !== null, v: pct, why: pct === null ? 'Vsh is zero' : '' };
        if (pct !== null && Math.abs(pct) > 5) row.checks.push('I \u00d7 R differs from Vsh by ' + pct.toFixed(1) + '% (over 5%): re-read or check the tap.');
      } else {
        const miss = [vsh, ima, rt].find(x => !x.ok);
        row.ixr = { ok: false, why: miss.why };
        row.check_pct = { ok: false, why: miss.why };
      }
      // Source resistance with the BM869S burden removed
      if (voc.ok && vsh.ok && vsh.v !== 0) {
        let rs = null;
        if (ima.ok && ima.v !== 0) rs = (voc.v - vsh.v) / (ima.v / 1000) - BM869S_BURDEN_OHM;
        else if (rt.ok) rs = rt.v * (voc.v / vsh.v - 1) - BM869S_BURDEN_OHM;
        row.rsrc = rs === null ? { ok: false, why: (!ima.ok ? ima.why : rt.why) } : { ok: true, v: rs };
      } else {
        const miss = [voc, vsh].find(x => !x.ok);
        row.rsrc = { ok: false, why: miss ? miss.why : 'Vsh is zero' };
      }
      if (voc.ok && vsh.ok && vsh.v > voc.v && !(t.code === 'T20k' && vsh.v <= voc.v * 1.02))
        row.checks.push('Shunt voltage is above Voc: re-read Voc and this tap.');
      if (prev && prev.vsh.ok && vsh.ok && vsh.v > prev.vsh.v) row.checks.push('Vsh should fall from ' + prev.tap.label + ' to ' + t.label + '.');
      if (prev && prev.ima.ok && ima.ok && ima.v < prev.ima.v) row.checks.push('Current should rise from ' + prev.tap.label + ' to ' + t.label + '.');
      out.taps.push(row);
      prev = row;
    }
    const r20 = out.taps[0];
    if (voc.ok && r20.vsh.ok && voc.v !== 0) {
      const k = r20.vsh.v / voc.v;
      out.k20 = Object.assign({ ok: true, v: k }, k20Words(k));
    } else out.k20 = { ok: false, why: (!voc.ok ? voc.why : r20.vsh.why) };
    if (r20.vsh.ok) out.target = { ok: true, word: targetWords(Math.abs(r20.vsh.v)) };
    else out.target = { ok: false, why: r20.vsh.why };
    return out;
  }

  function calcText(x, fmt) { return x && x.ok ? fmt(x.v) : (x ? x.why : ''); }

  // ---------- locations ----------
  function locations(state) {
    const ids = new Set();
    for (const k in state.fields) { const m = /^loc\.(L\d+)\./.exec(k); if (m) ids.add(m[1]); }
    for (const k in state.skips) { const m = /^(?:loc|pt)\.(L\d+)/.exec(k); if (m) ids.add(m[1]); }
    return Array.from(ids).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  }
  function pointsWithData(state, loc) {
    const ds = new Set();
    const re = new RegExp('^pt\\.' + loc + '\\.(\\d+(?:\\.\\d+)?)\\.');
    for (const k in state.fields) { const m = re.exec(k); if (m && state.fields[k].value !== null) ds.add(m[1]); }
    for (const k in state.skips) { const m = new RegExp('^pt\\.' + loc + '\\.(\\d+)').exec(k); if (m) ds.add(m[1]); }
    return Array.from(ds).sort((a, b) => a - b);
  }
  function pointKeys(loc, d, state) {
    const p = 'pt.' + loc + '.' + d;
    const keys = [{ key: p + '.voc_v', kind: 'volts', label: 'Voc (open circuit)' }];
    for (const t of tapsFor(state)) {
      keys.push({ key: p + '.' + t.code + '.vsh_v', kind: 'volts', label: t.label + ' Vsh', tap: t.code });
      keys.push({ key: p + '.' + t.code + '.i_ma', kind: 'ma', label: t.label + ' current', tap: t.code });
    }
    return keys;
  }

  // ---------- export tables (map to workbook rows) ----------
  function csvCell(v) {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCSV(cols, rows) {
    return [cols.join(',')].concat(rows.map(r => cols.map(c => csvCell(r[c])).join(','))).join('\r\n') + '\r\n';
  }
  const LONG_COLS = ['site_id', 'job', 'visit_date', 'sheet', 'row', 'example', 'field', 'value', 'unit', 'display',
    'level', 'point_id', 'distance_ft', 'meter', 'range', 'flag', 'status', 'skip_reason', 'edit_count',
    'first_value', 'last_edit_ts', 'record_id', 'field_key'];
  const POINT_COLS = ['site_id', 'visit_id', 'visit_date', 'point_id', 'distance_ft', 'station_ft', 'gec_dist_ft',
    'tap', 'rsh_nominal_ohm', 'rsh_meas_ohm', 'voc_v', 'voc_status', 'vsh_v', 'vsh_status', 'vsh_meter', 'vsh_range',
    'i_ma', 'i_status', 'i_meter', 'i_range', 'ixr_v', 'vsh_check_pct', 'r_source_ohm', 'k20', 'k20_word', 'target_note',
    'check_flags', 'flags', 'skip_reason', 'edit_count'];
  const EDIT_COLS = ['field_key', 'seq', 'ts', 'kind', 'value', 'unit', 'prev_value', 'reason', 'record_id', 'supersedes'];
  const SKIP_COLS = ['target', 'section', 'seq', 'ts', 'kind', 'reason_code', 'reason', 'note', 'auto', 'record_id'];
  const PHOTO_COLS = ['photo_id', 'seq', 'ts', 'point_id', 'distance_ft', 'view', 'reading_key', 'reading_record_id',
    'original_file', 'original_bytes', 'original_sha256', 'working_file', 'working_bytes', 'working_sha256', 'width', 'height', 'caption'];

  function sheetFor(key) {
    if (key.startsWith('site.')) return 'SITE';
    if (key.startsWith('equip.') || key.startsWith('pre.')) return 'METER_SETUP';
    if (key.startsWith('tap.')) return 'SHUNT_TAPS';
    if (key.startsWith('ref.')) return 'REFERENCE';
    if (key.startsWith('loc.')) return 'LOCATIONS';
    if (key.startsWith('pt.')) return 'CONTACT_POINTS';
    if (key.startsWith('gnd.')) return 'GROUND_4620';
    if (key.startsWith('clamp.')) return 'CLAMP_6417';
    if (key.startsWith('iso.')) return 'ISOLATOR';
    if (key.startsWith('notes.')) return 'NOTES';
    return 'OTHER';
  }
  function parseKey(key) {
    const parts = key.split('.');
    const o = { sheet: sheetFor(key), row: '', field: parts[parts.length - 1], point_id: '', distance_ft: '' };
    if (parts[0] === 'pt') { o.point_id = parts[1]; o.distance_ft = parts[2]; o.row = parts[1] + '-' + parts[2] + 'ft' + (parts.length > 4 ? '-' + parts[3] : ''); o.field = parts.length > 4 ? parts[3] + '_' + parts[4] : parts[3]; }
    else if (parts[0] === 'loc') { o.point_id = parts[1]; o.row = parts[1]; }
    else if (parts[0] === 'equip') { o.row = parts[1]; }
    else if (parts[0] === 'tap') { o.row = parts[1]; }
    else o.row = '1';
    return o;
  }

  // Every key the app expects, so blanks and section skips show in the export.
  function expectedKeys(state) {
    const keys = ['site.site_id', 'site.job_no', 'site.visit_date', 'site.engineer', 'site.pool_type', 'site.construction_status',
      'site.pool_shell', 'site.pool_bonding', 'site.deck_type', 'site.water_type',
      'site.soil_state', 'site.soil_zone', 'site.soil_season', 'site.soil_variant', 'site.soil_clay_ft', 'site.soil_rock_ft',
      'site.visit_no', 'site.code_edition', 'pre.lead_zero_v', 'pre.noise_floor_v', 'pre.fuse_ok',
      'ref.gec_to_remote_ft', 'ref.ref_from_wall_ft', 'ref.rod_depth_in', 'ref.probe_r_ohm',
      'site.weather_go', 'site.air_temp_f', 'site.rain_lightning', 'site.pool_length_ft', 'site.pool_width_ft',
      'ref.r1_ft', 'ref.r2_ft', 'ref.r1_r2_spacing_ft', 'ref.v_r1_v', 'ref.v_r2_v', 'ref.tied_together',
      'ref.neighbor_spacing_ft', 'ref.lot_spacing_ft', 'ref.nearby_neighbor_rods',
      'equip.shunt_box.model',
      'gnd.method', 'gnd.spacing_ft', 'gnd.p_dist_ft', 'gnd.r_ohm', 'gnd.noise_v', 'gnd.freq_hz',
      'clamp.loop_r_ohm', 'clamp.current_a',
      'clamp.c1.r_ohm', 'clamp.c1.i_a', 'clamp.c2.r_ohm', 'clamp.c2.i_a', 'clamp.c3.r_ohm', 'clamp.c3.i_a', 'clamp.c4.r_ohm', 'clamp.c4.i_a', 'clamp.c5.r_ohm', 'clamp.c5.i_a',
      'clamp.t1.r_ohm', 'clamp.t1.i_a', 'clamp.cal_ohm',
      'site.build_era', 'site.water_bond', 'site.unbonded_metal', 'site.pump_gfci',
      'gnd.r52_ohm', 'gnd.r62_ohm', 'gnd.r72_ohm',
      'iso.utility.status', 'iso.utility.v', 'iso.utility.i_ma', 'iso.utility.r_ohm', 'iso.utility.reason',
      'iso.coax.status', 'iso.coax.v', 'iso.coax.i_ma', 'iso.coax.r_ohm', 'iso.coax.reason',
      'iso.pipe.status', 'iso.pipe.v', 'iso.pipe.i_ma', 'iso.pipe.r_ohm', 'iso.pipe.reason',
      'tap.T300.r_meas_ohm', 'tap.T2k.r_meas_ohm'];
    for (const e of EQUIPMENT) { keys.push('equip.' + e.id + '.on_hand'); if (e.serial) { keys.push('equip.' + e.id + '.serial', 'equip.' + e.id + '.cal_due'); } }
    for (const t of tapsFor(state)) keys.push('tap.' + t.code + '.r_meas_ohm');
    for (const line of ['A', 'B']) for (const a of WENNER_SPACINGS_FT) {
      keys.push('gnd.wenner.' + line + '.' + a + '.r_ohm', 'gnd.wenner.' + line + '.' + a + '.b_in');
    }
    for (const L of locations(state)) {
      keys.push('loc.' + L + '.desc', 'loc.' + L + '.kind', 'loc.' + L + '.station_ft', 'loc.' + L + '.gec_dist_ft');
      for (const d of pointsWithData(state, L)) {
        for (const pk of pointKeys(L, d, state)) keys.push(pk.key);
        keys.push('pt.' + L + '.' + d + '.shunt300_vsh_v', 'pt.' + L + '.' + d + '.shunt300_i_ma');
      }
    }
    for (const k in state.fields) if (keys.indexOf(k) < 0 && !/\.added$/.test(k)) keys.push(k);
    return keys;
  }
  const UNIT_BY_SUFFIX = { _v: 'V', _ma: 'mA', _ohm: 'ohm', _ft: 'ft', _in: 'in', _a: 'A', _hz: 'Hz' };
  function unitFor(key, f) {
    if (f && f.unit) return f.unit === 'mV' ? 'V' : f.unit;
    for (const s in UNIT_BY_SUFFIX) if (key.endsWith(s)) return UNIT_BY_SUFFIX[s];
    return '';
  }

  function exportTables(state, meta) {
    const site = (k) => { const f = state.fields['site.' + k]; return f && f.value !== null ? f.value : ''; };
    const base = { site_id: site('site_id'), job: site('job_no'), visit_date: site('visit_date') || meta.visit_date || '' };
    const example = meta.example ? 'Y' : 'N';
    const long = [];
    for (const key of expectedKeys(state)) {
      const f = state.fields[key];
      const pk = parseKey(key);
      const sk = skipFor(state, key);
      const hist = (state.history[key] || []).filter(r => r.kind === 'set' || r.kind === 'void');
      const status = fieldStatus(state, key);
      let flag = '';
      if (f && f.value !== null && !sk) {
        const kind = key.endsWith('_ma') ? 'ma' : (key.startsWith('pt.') && key.endsWith('_v') ? 'volts' : null);
        if (kind) { const nf = input(state, 'pre.noise_floor_v'); flag = rangeFlags(kind, Number(f.value), f.range, nf.ok ? { noise_floor_v: nf.v } : {}).join(' | '); }
      }
      long.push(Object.assign({}, base, {
        sheet: pk.sheet, row: pk.row, example, field: pk.field, value: status === 'MEASURED' ? f.value : '',
        unit: unitFor(key, f), display: status === 'MEASURED' ? displayFor(key, f.value, unitFor(key, f)) : '',
        level: '', point_id: pk.point_id, distance_ft: pk.distance_ft,
        meter: f && !sk ? f.meter || '' : '', range: f && !sk ? f.range || '' : '', flag, status,
        skip_reason: sk ? skipText(sk) : '', edit_count: Math.max(0, hist.length - 1),
        first_value: hist.length > 1 ? hist[0].value : '', last_edit_ts: hist.length > 1 ? hist[hist.length - 1].ts : '',
        record_id: f ? f.record_id : '', field_key: key }));
    }
    // One row per point per tap (the workbook contact-point layout)
    const points = [];
    for (const L of locations(state)) {
      const st = input(state, 'loc.' + L + '.station_ft'), gd = input(state, 'loc.' + L + '.gec_dist_ft');
      for (const d of pointsWithData(state, L)) {
        const c = pointCalcs(state, L, d);
        const ptSkip = skipFor(state, 'pt.' + L + '.' + d + '.voc_v');
        for (const row of c.taps) {
          const t = row.tap;
          const flags = [].concat(t.code === 'T20k' ? c.voc_flags : [], row.flags_v, row.flags_i);
          const hk = ['pt.' + L + '.' + d + '.' + t.code + '.vsh_v', 'pt.' + L + '.' + d + '.' + t.code + '.i_ma'];
          const edits = hk.reduce((n, k) => n + Math.max(0, (state.history[k] || []).filter(r => r.kind !== 'skip' && r.kind !== 'unskip').length - 1), 0);
          const skr = [c.voc, row.vsh, row.ima].filter(x => x.skipped).map(x => x.why.replace('Not measured \u2013 ', ''));
          points.push({
            site_id: base.site_id, visit_id: meta.visit_id, visit_date: base.visit_date, point_id: L, distance_ft: d,
            station_ft: st.ok ? st.v : '', gec_dist_ft: gd.ok ? gd.v : '', tap: t.code, rsh_nominal_ohm: t.nominal,
            rsh_meas_ohm: row.rt.ok ? row.rt.v : row.rt.why,
            voc_v: c.voc.ok ? c.voc.v : '', voc_status: c.voc.ok ? 'MEASURED' : (c.voc.skipped ? 'SKIPPED' : 'BLANK'),
            vsh_v: row.vsh.ok ? row.vsh.v : '', vsh_status: row.vsh.ok ? 'MEASURED' : (row.vsh.skipped ? 'SKIPPED' : 'BLANK'),
            vsh_meter: row.vsh.ok ? row.vsh.f.meter || '' : '', vsh_range: row.vsh.ok ? row.vsh.f.range || '' : '',
            i_ma: row.ima.ok ? row.ima.v : '', i_status: row.ima.ok ? 'MEASURED' : (row.ima.skipped ? 'SKIPPED' : 'BLANK'),
            i_meter: row.ima.ok ? row.ima.f.meter || '' : '', i_range: row.ima.ok ? row.ima.f.range || '' : '',
            ixr_v: row.ixr.ok ? round(row.ixr.v, 6) : row.ixr.why,
            vsh_check_pct: row.check_pct.ok ? round(row.check_pct.v, 3) : row.check_pct.why,
            r_source_ohm: row.rsrc.ok ? round(row.rsrc.v, 3) : row.rsrc.why,
            k20: t.code === 'T20k' ? (c.k20.ok ? round(c.k20.v, 4) : c.k20.why) : '',
            k20_word: t.code === 'T20k' && c.k20.ok ? c.k20.word : '',
            target_note: t.code === 'T20k' ? (c.target.ok ? c.target.word : c.target.why) : '',
            check_flags: row.checks.join(' | '), flags: flags.join(' | '), skip_reason: Array.from(new Set(skr)).join(' | ') || (ptSkip ? skipText(ptSkip) : ''),
            edit_count: edits });
        }
      }
    }
    const edits = [];
    for (const r of state.records) {
      if (r.kind !== 'set' && r.kind !== 'void') continue;
      edits.push({ field_key: r.field, seq: r.seq, ts: r.ts, kind: r.kind, value: r.kind === 'void' ? '' : r.value, unit: r.unit || '',
        prev_value: r.prev_value === undefined ? '' : r.prev_value, reason: r.reason || '', record_id: r.record_id, supersedes: r.supersedes || '' });
    }
    const skipsRows = [];
    for (const r of state.records) {
      if (r.kind !== 'skip' && r.kind !== 'unskip') continue;
      const sec = SECTIONS.find(s => s.prefix === r.field);
      skipsRows.push({ target: r.field, section: sec ? sec.label : '', seq: r.seq, ts: r.ts, kind: r.kind, reason_code: r.reason_code || '',
        reason: r.kind === 'skip' ? skipText(r) : (r.reason || ''), note: r.note || '', auto: r.auto ? 'Y' : 'N', record_id: r.record_id });
    }
    // Active skips that cover no listed field still get one long row each.
    for (const t in state.skips) {
      const r = state.skips[t];
      if (r.kind !== 'skip') continue;
      if (long.some(x => x.field_key === t || x.field_key.indexOf(t + '.') === 0)) continue;
      const pk = parseKey(t + '.x');
      long.push(Object.assign({}, base, { sheet: sheetFor(t + '.'), row: pk.point_id ? t.split('.').slice(1).join('-') : t, example,
        field: '(all)', value: '', unit: '', level: '', point_id: pk.point_id || '', distance_ft: t.split('.')[2] || '',
        meter: '', range: '', flag: '', status: 'SKIPPED', skip_reason: skipText(r), edit_count: 0, first_value: '',
        last_edit_ts: '', record_id: r.record_id, field_key: t }));
    }
    for (const row of wennerRows(state)) {
      if (!row.rho.ok) continue;
      const key = 'gnd.wenner.' + row.line + '.' + row.a_ft + '.rho';
      long.push(Object.assign({}, base, {
        sheet: 'GROUND_4620', row: 'Wenner-' + row.line + '-' + row.a_ft + 'ft', example, field: 'rho',
        value: round(row.rho.rho_ft, 3), unit: 'ohm-ft', display: fmtRho(row.rho.rho_ft),
        level: '', point_id: '', distance_ft: row.a_ft, meter: '', range: '', flag: '', status: 'MEASURED',
        skip_reason: '', edit_count: 0, first_value: '', last_edit_ts: '', record_id: '', field_key: key }));
    }
    return { long, points, edits, skips: skipsRows };
  }
  function exportDisplayMap(state) {
    const out = {};
    for (const key of expectedKeys(state)) {
      const f = state.fields[key];
      if (!f || f.value === null || f.value === undefined || f.value === '') continue;
      out[key] = displayFor(key, f.value, unitFor(key, f));
    }
    for (const row of wennerRows(state)) {
      if (row.rho.ok) out['gnd.wenner.' + row.line + '.' + row.a_ft + '.rho'] = fmtRho(row.rho.rho_ft);
    }
    return out;
  }
  // ---------- Import sheet rows (WORKBOOK_IMPORT_SCHEMA.md v1) ----------
  const IMPORT_COLS = ['site_visit_id', 'location_id', 'gec_dist_ft', 'gec_dist_m', 'reading_type', 'meter', 'range', 'tap_ohm',
    'value', 'unit', 'status', 'skip_reason', 'edited', 'photo_ids', 'distance_ft', 'distance_m', 'test_level', 'reading_time', 'condition'];
  const METER_CODE = { 'Fluke 87V': 'FLUKE87V', 'BM869S #1': 'BM869S_1', 'BM869S #2': 'BM869S_2' };
  function m3(ft) { return (ft * 0.3048).toFixed(3); }
  function importRows(state) {
    const sv = state.fields['site.site_id'], vn = state.fields['site.visit_no'];
    const svid = (sv && sv.value ? sv.value : 'NOSITE') + '-V' + (vn && vn.value ? vn.value : 1);
    const rows = [];
    const photoIds = key => state.photos.filter(p => p.reading_key === key).map(p => p.value).join(';');
    const condOf = (L, d) => {
      const v = k => { const f = state.fields[k]; return f && f.value ? String(f.value) : ''; };
      return (d && v('pt.' + L + '.' + d + '.condition')) || v('loc.' + L + '.condition') || v('site.condition') || '';
    };
    for (const L of locations(state)) {
      const gd = input(state, 'loc.' + L + '.gec_dist_ft');
      const g = { gec_dist_ft: gd.ok ? gd.v : '', gec_dist_m: gd.ok ? m3(gd.v) : '' };
      const ds = pointsWithData(state, L);
      if (!ds.length) {
        const sk = skipFor(state, 'pt.' + L + '.x.voc_v');
        if (sk) rows.push(Object.assign({ site_visit_id: svid, location_id: L }, g, { reading_type: 'VOC', meter: '', range: '', tap_ohm: '', value: '', unit: '',
          status: 'skipped', skip_reason: skipText(sk), edited: 'N', photo_ids: '', distance_ft: '', distance_m: '', test_level: '', reading_time: '', condition: condOf(L, '') }));
        continue;
      }
      for (const d of ds) {
        for (const pk of pointKeys(L, d, state)) {
          const sk = skipFor(state, pk.key), f = state.fields[pk.key];
          const has = f && f.value !== null && f.value !== '';
          if (!sk && !has) continue; // blank: not taken and not skipped (listed in readings_long.csv)
          const t = pk.tap ? tapsFor(state).find(x => x.code === pk.tap) : null;
          const type = /voc_v$/.test(pk.key) ? 'VOC' : (/vsh_v$/.test(pk.key) ? 'VSH' : 'ISH');
          const hist = (state.history[pk.key] || []).filter(r => r.kind === 'set' || r.kind === 'void');
          let value = '', unit = '', meter = '', range = '', time = '';
          if (!sk) {
            const rr = state.records.find(r => r.record_id === f.record_id) || {};
            const m = /^(-?[0-9.]+) (mV|V|mA)$/.exec(rr.entered || '');
            if (m) { value = m[1]; unit = m[2]; } else { value = f.value; unit = type === 'ISH' ? 'mA' : 'V'; }
            meter = METER_CODE[f.meter] || ''; range = f.range || '';
            time = (f.ts || '').slice(11, 16);
          }
          rows.push({ site_visit_id: svid, location_id: L, gec_dist_ft: g.gec_dist_ft, gec_dist_m: g.gec_dist_m, reading_type: type, meter, range,
            tap_ohm: t ? t.nominal : '', value, unit, status: sk ? 'skipped' : 'measured', skip_reason: sk ? skipText(sk) : '',
            edited: hist.length > 1 ? 'Y' : 'N', photo_ids: photoIds(pk.key), distance_ft: d, distance_m: m3(Number(d)), test_level: '', reading_time: time,
            condition: condOf(L, d) });
        }
      }
    }
    const blank = { site_visit_id: svid, location_id: '', gec_dist_ft: '', gec_dist_m: '', meter: '', range: '', tap_ohm: '', status: 'measured', skip_reason: '', edited: 'N', photo_ids: '', distance_ft: '', distance_m: '', test_level: '', reading_time: '', condition: '' };
    const pushVal = (type, key, unit, extra) => {
      const f = state.fields[key];
      if (!f || f.value === null || f.value === '') return;
      rows.push(Object.assign({}, blank, { reading_type: type, value: f.value, unit: unit || '' }, extra || {}));
    };
    for (const L of locations(state)) {
      for (const d of pointsWithData(state, L)) {
        pushVal('VSH', 'pt.' + L + '.' + d + '.shunt300_vsh_v', 'V', { location_id: L, tap_ohm: 300, distance_ft: d, distance_m: m3(Number(d)) });
        pushVal('ISH', 'pt.' + L + '.' + d + '.shunt300_i_ma', 'mA', { location_id: L, tap_ohm: 300, distance_ft: d, distance_m: m3(Number(d)) });
        pushVal('CONTACT_TYPE', 'loc.' + L + '.kind', '', { location_id: L });
      }
    }
    pushVal('REF_VOC', 'ref.v_r1_v', 'V', { location_id: 'R1' });
    pushVal('REF_VOC', 'ref.v_r2_v', 'V', { location_id: 'R2' });
    pushVal('REF_TIE', 'ref.tied_together', '', {});
    for (const line of ['A', 'B']) for (const a of WENNER_SPACINGS_FT) pushVal('WENNER_R', 'gnd.wenner.' + line + '.' + a + '.r_ohm', 'ohm', { location_id: line, distance_ft: a, distance_m: m3(a) });
    for (const c of CLAMP_CHECKS) {
      pushVal('CLAMP_R', 'clamp.' + c.id + '.r_ohm', 'ohm', { location_id: c.id });
      pushVal('CLAMP_I', 'clamp.' + c.id + '.i_a', 'A', { location_id: c.id });
    }
    pushVal('BUILD_ERA', 'site.build_era', '', {});
    return rows;
  }
  function round(v, n) { const p = Math.pow(10, n); return Math.round(v * p) / p; }

  // Practice visit: complete, clearly labeled EXAMPLE pool / stray-voltage readings.
  function exampleVisitSeed(opts) {
    const visitDate = (opts && opts.visitDate) || isoLocal().slice(0, 10);
    const fields = [];
    const add = (field, value, unit, extra) => {
      fields.push(Object.assign({ field, value, unit: unit || '' }, extra || {}));
    };
    add('site.job_no', 'EXAMPLE-JOB-1001');
    add('site.visit_no', 1);
    add('site.visit_date', visitDate);
    add('site.engineer', 'EXAMPLE Engineer');
    add('site.pool_type', 'Residential in-ground');
    add('site.construction_status', 'Observed');
    add('site.pool_shell', 'polymer_vinyl');
    add('site.pool_bonding', 'ring8');
    add('site.deck_type', 'concrete');
    add('site.water_type', 'salt');
    add('site.soil_state', 'GA');
    add('site.soil_zone', 'GA-PIEDMONT');
    add('site.soil_season', 'normal');
    add('site.soil_variant', '3-layer');
    add('site.condition', 'dry');
    add('site.weather_go', 'Y');
    add('site.air_temp_f', 78, 'F');
    add('site.rain_lightning', 'N');
    add('site.pool_length_ft', 37, 'ft');
    add('site.pool_width_ft', 22, 'ft');
    add('site.code_edition', 'NEC 2023 (EXAMPLE)');
    add('notes.site', 'EXAMPLE / MODELED DATA — practice visit only. Not a real site. Anonymized Georgia Piedmont 3D FEM walkthrough: true remote NEV F0 = 3.123 V, polymer-wall vinyl pool with a #8 AWG single-ring baseline, 37 × 22 ft (11.28 × 6.71 m). Fair weather, dry deck, 78 °F (25.6 °C), no rain or lightning. Tabs: Site conditions, Gear, rotary Taps, dual-probe Reference, Locations/Points, Wenner 4620, 6417 clamp checks, Isolator/CATV, Review, Export.');

    const gear = [
      ['fluke87v', 'Y', 'EXAMPLE-87V-001', '2027-06-30'],
      ['bm869s_1', 'Y', 'EXAMPLE-BM1-001', '2027-06-30'],
      ['bm869s_2', 'Y', 'EXAMPLE-BM2-001', '2027-06-30'],
      ['shunt_box', 'Y', 'EXAMPLE-NEV-50-LITE', '2027-06-30'],
      ['ref_rod', 'Y'],
      ['tape', 'Y'],
      ['aemc6417', 'Y', 'EXAMPLE-6417-001', '2027-06-30'],
      ['aemc4620', 'Y', 'EXAMPLE-4620-001', '2027-06-30'],
      ['rubber_mat', 'Y'],
      ['dielectric_boots', 'Y'],
    ];
    add('equip.shunt_box.model', 'rotary');
    for (const g of gear) {
      add('equip.' + g[0] + '.on_hand', g[1]);
      if (g[2]) { add('equip.' + g[0] + '.serial', g[2]); add('equip.' + g[0] + '.cal_due', g[3]); }
    }
    add('equip.notes', 'EXAMPLE — insulated rubber mat and 4 dielectric rubber boots on hand. Serials are EXAMPLE labels only.');
    add('pre.lead_zero_v', 0.0002, 'V', { meter: 'Fluke 87V', range: 'mV', entered: '0.2 mV' });
    add('pre.noise_floor_v', 0.0018, 'V', { meter: 'Fluke 87V', range: 'mV', entered: '1.8 mV' });
    add('pre.fuse_ok', 'Y');

    const tapR = { T20k: 20010, T10k: 9990, T3k: 3004, T2k: 2002, T1k: 1001, T500: 499.8, T200: 200.4 };
    for (const t of tapsFor({ fields: { 'equip.shunt_box.model': { value: 'rotary' } } })) add('tap.' + t.code + '.r_meas_ohm', tapR[t.code], 'ohm');
    add('tap.T300.r_meas_ohm', 300.2, 'ohm');

    add('ref.gec_to_remote_ft', 100, 'ft');
    add('ref.r1_ft', 100, 'ft');
    add('ref.r2_ft', 125, 'ft');
    add('ref.ref_from_wall_ft', 28, 'ft');
    add('ref.rod_depth_in', 18, 'in');
    add('ref.probe_r_ohm', 46.2, 'ohm');
    add('ref.r1_r2_spacing_ft', 25, 'ft');
    add('ref.v_r1_v', 2.68, 'V', { meter: 'Fluke 87V', range: '6V', entered: '2.680 V' });
    add('ref.v_r2_v', 2.65, 'V', { meter: 'Fluke 87V', range: '6V', entered: '2.650 V' });
    add('ref.tied_together', 'Y');
    add('ref.nearby_neighbor_rods', 'N');
    add('ref.neighbor_spacing_ft', 25, 'ft');
    add('ref.lot_spacing_ft', 28, 'ft');
    add('ref.notes', 'EXAMPLE / MODELED DATA — R1 at 100 ft (30.48 m), V_R1 = 2.68 V. R2 at 125 ft (38.10 m), about 25 ft (7.62 m) from R1, V_R2 = 2.65 V. Difference 1.12% <= 2.0% PASS. R1 and R2 tied together: paralleling the probes lowers reference resistance once they agree within 2%. Modeled true remote NEV F0 = 3.123 V.');

    const kTap = { T20k: 1, T10k: 0.962, T3k: 0.848, T2k: 0.762, T1k: 0.655, T500: 0.502, T200: 0.331 };
    const locs = [
      { id: 'L1', desc: 'EXAMPLE — pool water, Cu immersion probe to remote earth', kind: 'water', station: 1, gec: 12, d: 1, v20: 2.70, i20: 0.135, cond: 'wet',
        notes: 'EXAMPLE — Pos 0 Voc, Pos 7 20 kΩ pool-water reading 2.70 V and 0.135 mA, Pos 8 300 Ω polymer-shell sag.' },
      { id: 'L2', desc: 'EXAMPLE — deck centerline 1 ft (0.30 m)', kind: 'centerline', station: 1, gec: 14, d: 1, v20: 0.58, cond: 'dry', wet20: 0.71,
        notes: 'EXAMPLE — dry baseline 20 kΩ 0.58 V. Wet check 20 kΩ 0.71 V after wetting the deck.' },
      { id: 'L3', desc: 'EXAMPLE — deck centerline 3 ft (0.91 m)', kind: 'centerline', station: 3, gec: 16, d: 3, v20: 1.97, v300: 1.13, cond: 'dry',
        notes: 'EXAMPLE — 20 kΩ 1.97 V and 300 Ω 1.13 V. Polymer-shell sag is 42.6%.' },
      { id: 'L4', desc: 'EXAMPLE — deck centerline 5 ft (1.52 m)', kind: 'centerline', station: 5, gec: 18, d: 5, v20: 2.28, cond: 'dry',
        notes: 'EXAMPLE — centerline 5 ft (1.52 m), 20 kΩ 2.28 V.' },
      { id: 'L5', desc: 'EXAMPLE — deck centerline 8 ft (2.44 m)', kind: 'centerline', station: 8, gec: 22, d: 8, v20: 2.47, cond: 'dry',
        notes: 'EXAMPLE — centerline 8 ft (2.44 m), 20 kΩ 2.47 V.' },
      { id: 'L6', desc: 'EXAMPLE — deck mid-span between bonding ties, 5.5 ft (1.68 m)', kind: 'midspan', station: 5.5, gec: 17, d: 5.5, v20: 2.15, cond: 'dry',
        notes: 'EXAMPLE — mid-span 20 kΩ 2.15 V. Mid-span ripple is logged because it can govern deck touch on outer-ring retrofits.' },
      { id: 'L7', desc: 'EXAMPLE — stainless handrail, unbonded check', kind: 'handrail', station: 8, gec: 10, d: 1, v20: 2.35, cond: 'dry',
        notes: 'EXAMPLE — unbonded handrail 20 kΩ 2.35 V. Compare with the bonded ladder below 0.05 V.' },
      { id: 'L8', desc: 'EXAMPLE — bonded stainless ladder', kind: 'ladder', station: 8, gec: 9, d: 1, v20: 0.038, cond: 'dry',
        notes: 'EXAMPLE — bonded ladder 20 kΩ 0.038 V, below 0.05 V.' },
    ];
    const rotaryTaps = tapsFor({ fields: { 'equip.shunt_box.model': { value: 'rotary' } } });
    for (const loc of locs) {
      add('loc.' + loc.id + '.added', 'Y', '', { location: loc.id });
      add('loc.' + loc.id + '.desc', loc.desc, '', { location: loc.id });
      add('loc.' + loc.id + '.kind', loc.kind, '', { location: loc.id });
      add('loc.' + loc.id + '.station_ft', loc.station, 'ft', { location: loc.id });
      add('loc.' + loc.id + '.gec_dist_ft', loc.gec, 'ft', { location: loc.id });
      add('loc.' + loc.id + '.condition', loc.cond, '', { location: loc.id });
      if (loc.wet20) add('loc.' + loc.id + '.wet_t20k_v', loc.wet20, 'V', { location: loc.id });
      add('loc.' + loc.id + '.notes', loc.notes, '', { location: loc.id });
      const d = loc.d;
      const voc = round(loc.v20 / 0.968, 3);
      const p = 'pt.' + loc.id + '.' + d;
      const extraBase = { location: loc.id, distance_ft: Number(d) };
      const vocRange = Math.abs(voc) < 0.6 ? 'mV' : '6V';
      add(p + '.voc_v', voc, 'V', Object.assign({ meter: 'Fluke 87V', range: vocRange, entered: vocRange === 'mV' ? (voc * 1000).toFixed(1) + ' mV' : voc.toFixed(3) + ' V' }, extraBase));
      add(p + '.condition', loc.cond, '', extraBase);
      for (const t of rotaryTaps) {
        const vsh = t.code === 'T20k' ? loc.v20 : round(loc.v20 * kTap[t.code], 3);
        const ima = (t.code === 'T20k' && loc.i20) ? loc.i20 : round(vsh / tapR[t.code] * 1000, 4);
        const vRange = Math.abs(vsh) < 0.6 ? 'mV' : '6V';
        add(p + '.' + t.code + '.vsh_v', vsh, 'V', Object.assign({ meter: 'Fluke 87V', range: vRange, entered: vRange === 'mV' ? (vsh * 1000).toFixed(1) + ' mV' : vsh.toFixed(3) + ' V' }, extraBase));
        add(p + '.' + t.code + '.i_ma', ima, 'mA', Object.assign({ meter: 'BM869S #1', range: Math.abs(ima) < 0.5 ? '500uA' : '5000uA', entered: ima.toFixed(4) + ' mA' }, extraBase));
      }
      const v300 = loc.v300 != null ? loc.v300 : round(loc.v20 * (1 - 0.426), 3);
      const i300 = round(v300 / 300.2 * 1000, 4);
      const v300Range = Math.abs(v300) < 0.6 ? 'mV' : '6V';
      add(p + '.shunt300_vsh_v', v300, 'V', Object.assign({ meter: 'Fluke 87V', range: v300Range, entered: v300Range === 'mV' ? (v300 * 1000).toFixed(1) + ' mV' : v300.toFixed(3) + ' V' }, extraBase));
      add(p + '.shunt300_i_ma', i300, 'mA', Object.assign({ meter: 'BM869S #1', range: Math.abs(i300) < 0.5 ? '500uA' : '5000uA', entered: i300.toFixed(4) + ' mA' }, extraBase));
    }
    add('gnd.method', 'Wenner');
    const wennerR = { A: { 2: 470, 5: 178, 10: 76, 20: 42, 40: 36 }, B: { 2: 455, 5: 172, 10: 79, 20: 44, 40: 38 } };
    for (const line of ['A', 'B']) {
      for (const a of WENNER_SPACINGS_FT) {
        add('gnd.wenner.' + line + '.' + a + '.r_ohm', wennerR[line][a], 'ohm');
        add('gnd.wenner.' + line + '.' + a + '.b_in', Math.min(6, wennerStakeMaxIn(a)), 'in');
      }
    }
    add('gnd.notes', 'EXAMPLE / MODELED DATA — Wenner Line A and Line B. Apparent resistivity follows 3-layer Georgia Piedmont dry soil: about 5,906 Ω·ft top red clay, about 3,937 Ω·ft mid saprolite, rising toward about 13,123 Ω·ft deep bedrock.');
    add('clamp.c1.r_ohm', 14.2, 'ohm');
    add('clamp.c1.i_a', 0.38, 'A');
    add('clamp.c2.r_ohm', 0.62, 'ohm');
    add('clamp.t1.r_ohm', 0.42, 'ohm');
    add('site.build_era', 'unknown');
    add('clamp.c3.r_ohm', 0.42, 'ohm');
    add('clamp.c4.r_ohm', 1.15, 'ohm');
    add('clamp.c5.r_ohm', 0.85, 'ohm');
    add('clamp.c5.i_a', 0.14, 'A');
    add('clamp.loop_r_ohm', 0.62, 'ohm');
    add('clamp.current_a', 0.014, 'A');
    add('clamp.notes', 'EXAMPLE — C1 service GEC 14.2 Ω, 0.38 A. C2 pool equipment bond 0.62 Ω. C3 neutral-to-bond 0.42 Ω < 1.0 Ω PASS. C4 water/gas pipe bond 1.15 Ω. C5 CATV shield bypass 0.85 Ω, 0.14 A.');
    add('iso.utility.status', 'pass');
    add('iso.utility.v', 0.012, 'V', { meter: 'Fluke 87V', range: 'mV', entered: '12.0 mV' });
    add('iso.utility.r_ohm', 18.4, 'ohm');
    add('iso.utility.reason', 'EXAMPLE — utility neutral isolator open and clean.');
    add('iso.coax.status', 'fail');
    add('iso.coax.r_ohm', 0.85, 'ohm');
    add('iso.coax.v', 0.81, 'V', { meter: 'Fluke 87V', range: '6V', entered: '0.810 V' });
    add('iso.coax.i_ma', 4.2, 'mA', { meter: 'BM869S #1', range: '50mA', entered: '4.200 mA' });
    add('iso.coax.reason', 'EXAMPLE — CATV shield still bonded; about 0.85 Ω path. Check this before calling the isolator failed.');
    add('iso.pipe.status', 'pass');
    add('iso.pipe.r_ohm', 42.0, 'ohm');
    add('iso.pipe.reason', 'EXAMPLE — metallic pipe bond isolated from the pool bond.');
    add('iso.notes', 'EXAMPLE / MODELED DATA — isolator and CATV/pipe bypass check completed. Neighboring ground domes can still couple voltage under the deck even with a clean isolator.');
    add('site.site_id', 'EXAMPLE-POOL-01');
    return { fields, skips: [] };
  }
  function finiteNum(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return isFinite(n) ? n : null;
  }
  function putParam(params, key, value) {
    if (value === null || value === undefined || value === '') return;
    if (typeof value === 'number' && !isFinite(value)) return;
    params[key] = typeof value === 'number' ? String(round(value, 4)) : String(value);
  }
  function heatmapShell(code) {
    return { polymer_vinyl: 'P', fiberglass: 'F', gunite: 'G', steel_vinyl: 'S' }[code] || '';
  }
  function soilClassFor(rhoFt) {
    const bands = [
      { id: 'S2', rho: 1200, soil: 'LowMoist', season: 'low' },
      { id: 'S3', rho: 4134, soil: 'LowMoist', season: 'wet' },
      { id: 'S1', rho: 5906, soil: 'DryBase', season: 'typ' },
      { id: 'S4', rho: 10630, soil: 'DryBase', season: 'dry' },
    ];
    let best = bands[2];
    for (const b of bands) if (Math.abs(rhoFt - b.rho) < Math.abs(rhoFt - best.rho)) best = b;
    return best;
  }
  function median(nums) {
    const a = nums.filter(n => isFinite(n)).slice().sort((x, y) => x - y);
    if (!a.length) return null;
    const m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }
  function buildHeatmapHandoff(state, meta) {
    meta = meta || {};
    state = state || buildState([]);
    const params = { from: 'visit' };
    const site = String(fieldText(state, 'site.site_id') || meta.label || meta.visit_id || '');
    if (site) params.visit = site;
    if (meta.example) params.example = '1';
    const shellCode = String(fieldText(state, 'site.pool_shell') || '');
    const shell = heatmapShell(shellCode);
    if (shell) params.shell = shell;
    const deck = String(fieldText(state, 'site.deck_type') || '');
    if (deck === 'concrete' || deck === 'pavers') params.deck = deck === 'pavers' ? 'paver' : 'concrete';
    const water = String(fieldText(state, 'site.water_type') || '');
    if (water === 'fresh' || water === 'salt') params.water = water;

    let water20 = null, water300 = null, peak = null, peakLoc = '';
    for (const L of locations(state)) {
      const kind = String(fieldText(state, 'loc.' + L + '.kind') || '');
      const desc = String(fieldText(state, 'loc.' + L + '.desc') || L);
      for (const d of pointsWithData(state, L)) {
        const v20 = input(state, 'pt.' + L + '.' + d + '.T20k.vsh_v');
        const v300 = input(state, 'pt.' + L + '.' + d + '.shunt300_vsh_v');
        if (kind === 'water' || /pool water/i.test(desc)) {
          if (v20.ok && water20 === null) water20 = v20.v;
          if (v300.ok && water300 === null) water300 = v300.v;
        } else if (v20.ok && (peak === null || Math.abs(v20.v) > Math.abs(peak))) {
          peak = v20.v;
          peakLoc = desc.replace(/^EXAMPLE\s+[—-]\s+/, '');
        }
      }
    }
    const r1 = finiteNum(fieldText(state, 'ref.v_r1_v'));
    const r2 = finiteNum(fieldText(state, 'ref.v_r2_v'));
    let nev = water20;
    if (nev === null && r1 !== null && r2 !== null) nev = (r1 + r2) / 2;
    else if (nev === null && r1 !== null) nev = r1;
    else if (nev === null && r2 !== null) nev = r2;
    putParam(params, 'nev', nev);
    putParam(params, 'v_water_20k', water20);
    putParam(params, 'v_water_300', water300);
    if (water20 !== null && water300 !== null && water20 !== 0) putParam(params, 'sag_pct', Math.abs((water300 - water20) / water20 * 100));
    putParam(params, 'v_touch_peak', peak);
    if (peakLoc) params.v_touch_peak_loc = peakLoc;
    putParam(params, 'r1_v', r1);
    putParam(params, 'r2_v', r2);
    if (r1 !== null && r2 !== null) {
      const diff = probeDiffPct(r1, r2);
      if (diff.ok) putParam(params, 'r_diff_pct', diff.v);
    }
    if (String(fieldText(state, 'ref.tied_together') || '') === 'Y') params.r_tied = '1';
    const r1ft = finiteNum(fieldText(state, 'ref.r1_ft') || fieldText(state, 'ref.gec_to_remote_ft'));
    putParam(params, 'r1_ft', r1ft);

    const soilState = String(fieldText(state, 'site.soil_state') || '');
    const soilZone = String(fieldText(state, 'site.soil_zone') || '');
    const soilSeason = String(fieldText(state, 'site.soil_season') || '');
    const soilVariant = String(fieldText(state, 'site.soil_variant') || '');
    const soilClay = finiteNum(fieldText(state, 'site.soil_clay_ft'));
    const soilRock = finiteNum(fieldText(state, 'site.soil_rock_ft'));
    if (soilState) params.soil_state = soilState;
    if (soilZone) params.soil_zone = soilZone;
    if (soilSeason) params.soil_season = soilSeason;
    if (soilVariant) params.soil_variant = soilVariant;
    putParam(params, 'soil_clay_ft', soilClay);
    putParam(params, 'soil_rock_ft', soilRock);

    const rhos = [];
    for (const row of wennerRows(state)) if (row.rho.ok) rhos.push(row.rho.rho_ft);
    const med = median(rhos);
    if (med !== null) {
      putParam(params, 'soil_ohm_ft', med);
      putParam(params, 'soil_ohm_m', med * 0.3048);
      params.soil_source = 'measured';
      const sc = soilClassFor(med);
      params.soil_class = sc.id;
      params.soil = sc.soil;
      params.season = sc.season;
    } else if (soilZone) {
      params.soil_source = 'library';
    }

    const bondSite = String(fieldText(state, 'site.pool_bonding') || '');
    let unbonded = false;
    for (const L of locations(state)) {
      if (String(fieldText(state, 'loc.' + L + '.kind') || '') !== 'handrail') continue;
      for (const d of pointsWithData(state, L)) {
        const v = input(state, 'pt.' + L + '.' + d + '.T20k.vsh_v');
        if (v.ok && Math.abs(v.v) > 0.5) unbonded = true;
      }
    }
    if (unbonded) { params.bonding = 'unbonded_rail'; params.bond = 'ring'; params.mit = 'M7_UnbondedRail'; params.rail = '1'; }
    else if (bondSite === 'grid3ft') { params.bonding = 'intact_grid'; params.bond = 'grid3'; params.mit = 'M1_SawCut12in'; }
    else if (bondSite === 'ring8' || bondSite) { params.bonding = bondSite === 'ring8' ? 'ring_baseline' : bondSite; params.bond = 'ring'; params.mit = 'M0_RingBaseline'; }

    const clamps = [];
    for (const c of CLAMP_CHECKS) {
      const r = input(state, 'clamp.' + c.id + '.r_ohm');
      if (r.ok) clamps.push(r.v);
    }
    if (clamps.length) {
      putParam(params, 'clamp_min_ohm', Math.min.apply(null, clamps));
      putParam(params, 'clamp_max_ohm', Math.max.apply(null, clamps));
    }
    const cont = [];
    for (const id of ['c2', 'c3']) {
      const r = input(state, 'clamp.' + id + '.r_ohm');
      if (r.ok) cont.push(r.v);
    }
    if (cont.length) putParam(params, 'cont_max_ohm', Math.max.apply(null, cont));

    const qs = Object.keys(params).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(params[k])).join('&');
    const now = isoLocal();
    const visitId = String(meta.visit_id || '');
    const snapshot = {
      saved_at: now,
      updatedAt: now,
      visitId: visitId,
      params: Object.assign({}, params),
    };
    return { params, snapshot, url: HEATMAP_HTML + '?' + qs };
  }
  function buildHeatmapUrl(visit) {
    const state = visit && visit.state ? visit.state : visit;
    const meta = visit && visit.meta ? visit.meta : {};
    return buildHeatmapHandoff(state, meta).url;
  }
  function heatmapDeepLinkId(state, meta) {
    meta = meta || {};
    const site = String(fieldText(state || buildState([]), 'site.site_id') || meta.label || '');
    if (site) return site;
    return String(meta.visit_id || '');
  }
  function heatmapVisitBackHref(visitId) {
    if (!visitId) return '../index.html';
    return '../index.html?visit=' + encodeURIComponent(String(visitId));
  }
  function parseVisitDeepLink(search, hash) {
    try {
      const q = new URLSearchParams(String(search || '').replace(/^\?/, ''));
      const fromQuery = q.get('visit');
      if (fromQuery) return fromQuery;
    } catch (e) { /* ignore malformed query */ }
    const h = String(hash || '');
    const m = /(?:^#\/?|[?#&])visit=([^&]+)/.exec(h);
    if (!m) return '';
    try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
  }
  function resolveVisitDeepLink(id, visits) {
    if (!id || !visits || !visits.length) return null;
    const want = String(id);
    return visits.find(v => v && v.visit_id === want) || visits.find(v => v && v.label === want) || null;
  }
  function visitFilledForHeatmap(state, meta) {
    const params = buildHeatmapHandoff(state, meta).params;
    return Object.keys(params).some(k => k !== 'from' && k !== 'example' && k !== 'visit');
  }
  function readHeatmapHandoff(storage) {
    if (!storage || typeof storage.getItem !== 'function') return null;
    try { return JSON.parse(storage.getItem(HEATMAP_HANDOFF_KEY) || 'null'); }
    catch (e) { return null; }
  }
  function writeHeatmapHandoff(storage, snapshot) {
    if (!storage) return;
    try {
      if (!snapshot) storage.removeItem(HEATMAP_HANDOFF_KEY);
      else storage.setItem(HEATMAP_HANDOFF_KEY, JSON.stringify(snapshot));
    } catch (e) { /* quota */ }
  }
  function nextHeatmapHandoff(visits, deletedId) {
    const filled = (visits || []).filter(v => v && v.meta && v.meta.visit_id !== deletedId && visitFilledForHeatmap(v.state, v.meta));
    filled.sort((a, b) => String(b.updatedAt || b.meta.created || '').localeCompare(String(a.updatedAt || a.meta.created || '')));
    if (!filled.length) return null;
    return buildHeatmapHandoff(filled[0].state, Object.assign({}, filled[0].meta, { label: filled[0].meta.label })).snapshot;
  }
  function soilLib(lib) {
    if (lib) return lib;
    if (typeof FDSoilLibrary !== 'undefined') return FDSoilLibrary;
    try { return require('./soil-library.js'); } catch (e) { return { status: 'DRAFT', zones: [], sources: {}, disclaimer: '' }; }
  }
  function soilLibraryStates(lib) {
    const seen = {};
    const out = [];
    for (const z of soilLib(lib).zones || []) {
      if (seen[z.state]) continue;
      seen[z.state] = true;
      out.push({ state: z.state, state_name: z.state_name });
    }
    out.sort((a, b) => a.state_name.localeCompare(b.state_name));
    return out;
  }
  function soilLibraryZones(lib, state) {
    return (soilLib(lib).zones || []).filter(z => !state || z.state === state);
  }
  function soilFindZone(lib, zoneId) {
    return (soilLib(lib).zones || []).find(z => z.zone_id === zoneId) || null;
  }
  function soilDisplayText(s) {
    return String(s || '')
      .replace(/\[([^\]]+)\]/g, '($1)')
      .replace(/\bGA_EARTH_MODEL_V5_REFERENCE\.md\b/gi, 'Georgia earth model reference')
      .replace(/\bga_soil_profiles_v5\.json\b/gi, 'Georgia soil profiles')
      .replace(/\b[\w.-]+\.(csv|md|json|xlsx|jsonl)\b/gi, '')
      .replace(/\s*&\s*/g, ' · ')
      .replace(/\s{2,}/g, ' ')
      .replace(/^\s*·\s*/, '')
      .trim();
  }
  function soilConfidenceBadge(zone) {
    if (!zone) return 'none';
    const screening = (zone.layers || []).some(ly => /screening default/i.test(ly.data_status || '') || ly.pedigree === 'assumed');
    if (zone.effective_model_confidence === 'none') return 'none';
    if (screening && zone.effective_model_confidence !== 'strong') return 'screening default';
    return zone.effective_model_confidence || zone.review_index_confidence || 'thin';
  }
  function fmtDepthRange(topFt, botFt, topM, botM) {
    const topF = topFt === null || topFt === undefined ? 0 : Number(topFt);
    const topMeter = topM === null || topM === undefined ? topF * 0.3048 : Number(topM);
    if (botFt === null || botFt === undefined || botFt === '') {
      return '> ' + topF + ' ft (' + topMeter.toFixed(2) + ' m)';
    }
    const botF = Number(botFt);
    const botMeter = botM === null || botM === undefined ? botF * 0.3048 : Number(botM);
    return topF + '–' + botF + ' ft (' + topMeter.toFixed(2) + '–' + botMeter.toFixed(2) + ' m)';
  }
  function fmtRhoTriple(layer) {
    const n = v => (v === null || v === undefined || v === '' ? '—' : Number(v).toFixed(0));
    return n(layer.rho_low_ohm_ft) + ' / ' + n(layer.rho_typ_ohm_ft) + ' / ' + n(layer.rho_high_ohm_ft) +
      ' Ω·ft (' + n(layer.rho_low_ohm_m) + ' / ' + n(layer.rho_typ_ohm_m) + ' / ' + n(layer.rho_high_ohm_m) + ' Ω·m)';
  }
  function seasonMultiplier(zone, season) {
    const b = zone && zone.seasonal_brackets ? zone.seasonal_brackets : {};
    if (season === 'wet') return Number(b.wet_multiplier || 0.7);
    if (season === 'dry') return Number(b.dry_multiplier || 1.8);
    return Number(b.normal_multiplier || 1);
  }
  function applySeasonToLayer(layer, season, zone, index) {
    const copy = Object.assign({}, layer);
    if (index !== 0) return copy;
    const m = seasonMultiplier(zone, season);
    if (m === 1) return copy;
    ['rho_low', 'rho_typ', 'rho_high'].forEach(k => {
      if (copy[k + '_ohm_ft'] !== null && copy[k + '_ohm_ft'] !== undefined) copy[k + '_ohm_ft'] = round(Number(copy[k + '_ohm_ft']) * m, 2);
      if (copy[k + '_ohm_m'] !== null && copy[k + '_ohm_m'] !== undefined) copy[k + '_ohm_m'] = round(Number(copy[k + '_ohm_m']) * m, 2);
    });
    return copy;
  }
  function soilZoneView(lib, zoneId, opts) {
    opts = opts || {};
    const L = soilLib(lib);
    const zone = soilFindZone(L, zoneId);
    if (!zone) return null;
    const season = opts.season === 'wet' || opts.season === 'dry' ? opts.season : 'normal';
    let variant = opts.variant || '3-layer';
    let layers = zone.layers;
    if (zone.optional_variants && (variant === '4-layer' || variant === '5-layer')) {
      const clay = Number(opts.clay_ft || 2.5);
      const rock = Number(opts.rock_ft || 25);
      const hit = (zone.optional_variants.variants || []).find(v =>
        v.variant === variant && v.season === season && Number(v.clay_thickness_ft) === clay && Number(v.depth_to_rock_ft) === rock);
      if (hit) layers = hit.layers;
      else variant = '3-layer';
    } else {
      variant = '3-layer';
    }
    const shown = layers.map((ly, i) => {
      const adj = variant === '3-layer' ? applySeasonToLayer(ly, season, zone, i) : ly;
      const srcId = adj.source_id || '';
      return Object.assign({}, adj, {
        soil_rock_type: soilDisplayText(adj.soil_rock_type),
        depth_label: fmtDepthRange(adj.depth_top_ft, adj.depth_bottom_ft, adj.depth_top_m, adj.depth_bottom_m),
        rho_label: fmtRhoTriple(adj) + ' low/typ/high',
        citation: soilDisplayText((L.sources && srcId && L.sources[srcId]) ? L.sources[srcId] : (adj.source_page_table || srcId || 'screening default')),
      });
    });
    const citations = [];
    shown.forEach(ly => { if (ly.citation && citations.indexOf(ly.citation) < 0) citations.push(ly.citation); });
    if (zone.seasonal_brackets && zone.seasonal_brackets.source_id && L.sources[zone.seasonal_brackets.source_id]) {
      const c = soilDisplayText(L.sources[zone.seasonal_brackets.source_id]);
      if (citations.indexOf(c) < 0) citations.push(c);
    }
    return {
      zone_id: zone.zone_id,
      state: zone.state,
      state_name: zone.state_name,
      province: zone.physiographic_province,
      season: season,
      variant: variant,
      clay_ft: opts.clay_ft || '',
      rock_ft: opts.rock_ft || '',
      confidence: soilConfidenceBadge(zone),
      review_confidence: zone.review_index_confidence,
      seasonal_note: soilDisplayText(zone.seasonal_brackets ? zone.seasonal_brackets.note : ''),
      seasonal_status: soilDisplayText(zone.seasonal_brackets ? zone.seasonal_brackets.status : ''),
      layers: shown,
      citation: citations.join(' · '),
      notes: soilDisplayText(zone.notes),
      disclaimer: L.disclaimer,
      status: 'DRAFT',
      has_variants: !!zone.optional_variants,
    };
  }
  function soilHeatmapChoice(lib, sel, wennerOhmFt) {
    sel = sel || {};
    const view = sel.zone_id ? soilZoneView(lib, sel.zone_id, sel) : null;
    const measured = finiteNum(wennerOhmFt);
    if (measured !== null) {
      const sc = soilClassFor(measured);
      return {
        source: 'measured',
        soil_ohm_ft: measured,
        soil_ohm_m: measured * 0.3048,
        soil: sc.soil,
        season: sc.season,
        soil_class: sc.id,
        label: 'Measured Wenner ' + measured.toFixed(0) + ' Ω·ft (' + (measured * 0.3048).toFixed(0) + ' Ω·m) overrides library',
        view: view,
      };
    }
    const top = view && view.layers[0];
    const rho = top ? Number(top.rho_typ_ohm_ft) : null;
    const sc = rho !== null && isFinite(rho) ? soilClassFor(rho) : { id: 'S1', soil: 'DryBase', season: 'typ' };
    if (sel.season === 'wet') { sc.soil = 'LowMoist'; sc.season = 'wet'; }
    else if (sel.season === 'dry') { sc.soil = 'DryBase'; sc.season = 'dry'; }
    else if (sel.season === 'normal' && view && view.zone_id === 'GA-PIEDMONT') { sc.soil = 'DryBase'; sc.season = 'typ'; }
    return {
      source: 'library',
      soil_ohm_ft: rho,
      soil_ohm_m: rho !== null ? rho * 0.3048 : null,
      soil: sc.soil,
      season: sc.season,
      soil_class: sc.id,
      label: view ? ('Library ' + view.zone_id + ' · ' + view.season) : 'Library screening default',
      view: view,
    };
  }
  function persistHeatmapHandoff(storage, state, meta, remaining) {
    if (state && meta) {
      const hand = buildHeatmapHandoff(state, meta);
      writeHeatmapHandoff(storage, hand.snapshot);
      return hand;
    }
    const next = nextHeatmapHandoff(remaining || []);
    writeHeatmapHandoff(storage, next);
    return next ? { snapshot: next, params: next.params } : null;
  }
  function visitCompleteness(state) {
    const notes = [];
    const need = (key, label) => {
      const f = state.fields[key];
      if (!f || f.value === null || f.value === undefined || f.value === '') notes.push(label + ' missing');
    };
    need('site.site_id', 'Site code');
    need('site.pool_shell', 'Pool shell');
    need('site.weather_go', 'Weather go/no-go');
    need('equip.shunt_box.model', 'Shunt-box model');
    need('tap.T20k.r_meas_ohm', '20 kΩ tap');
    need('tap.T300.r_meas_ohm', '300 Ω EXT R');
    const q = remoteRodCheck(state);
    if (!q.qualified || !q.tied) notes.push('Remote-earth dual-probe not tied');
    if (locations(state).length < 8) notes.push('Walkthrough locations incomplete');
    for (const line of ['A', 'B']) for (const a of WENNER_SPACINGS_FT) need('gnd.wenner.' + line + '.' + a + '.r_ohm', 'Wenner ' + line + ' ' + a + ' ft');
    for (const c of CLAMP_CHECKS) need('clamp.' + c.id + '.r_ohm', c.label);
    need('iso.utility.status', 'Isolator');
    need('iso.coax.status', 'CATV');
    need('iso.pipe.status', 'Pipe bypass');
    return { ready: notes.length === 0, notes };
  }
  function needsExampleFill(meta, state) {
    if (!meta || !meta.example || !state) return false;
    if (state.photos && state.photos.length) return false;
    for (const k in state.skips) {
      if (state.skips[k] && state.skips[k].kind === 'skip') return false;
    }
    for (const k in state.fields) {
      if (k === 'site.visit_date' || k === 'site.visit_no') continue;
      const v = state.fields[k].value;
      if (v !== null && v !== undefined && v !== '') return false;
    }
    return true;
  }

  return { APP_VERSION, SCHEMA_VERSION, CALC_VERSION, FIELD_GUIDE_PDF, HEATMAP_HTML, SOIL_LIBRARY_JS, CLAMP_CHECKS, TAPS, TAP_2K, DEFAULT_SHUNT_MODEL, SHUNT_MODELS, ROTARY_POSITIONS, ROTARY_HOOKUP_NOTE,
    WENNER_SPACINGS_FT, WENNER_STAKE_NOTE, CENTERLINE_STATIONS_FT, MIDSPAN_NOTE,
    MAKE_SAFE_TEXT, TARGET_NOTE, PROCEDURE_ORDER, DUAL_PROBE_TEXT, FOP_TEXT, BUILD_ERAS,
    makeSafeFlag, fopDeviation, wennerLineDiff, clampFlags,
    BM869S_BURDEN_OHM, FLUKE_RANGES, BM_RANGES, EQUIPMENT, SECTIONS,
    POOL_SHELLS, POOL_BONDING, POOL_DECK, POOL_WATER, ISOLATOR_CHECKS, ISOLATOR_NOTE, HIGH_Z_SAG_NOTE,
    SKIP_REASONS, EDIT_REASONS, isoLocal, fmtET, canonical, sha256Hex, sha256Bytes, hashRecord, verifyChain, buildState,
    skipFor, skipText, input, fieldStatus, rangeFlags, k20Words, targetWords, pointCalcs, calcText, locations, pointsWithData,
    pointKeys, toCSV, IMPORT_COLS, importRows, LONG_COLS, POINT_COLS, EDIT_COLS, SKIP_COLS, PHOTO_COLS, exportTables, exportDisplayMap, expectedKeys, fmtV, fmtFt, fmtIn, fmtRho, parseKey, round,
    shuntModel, tapsFor, rotaryPosFor, probeDiffPct, wennerRho, wennerStakeMaxIn, wennerRows,
    isHighZShell, shuntSagPct, poolTargetFlags, poolShellGuidance, remoteRodCheck, isolatorResults,
    exampleVisitSeed, needsExampleFill, visitCompleteness, buildHeatmapHandoff, buildHeatmapUrl,
    HEATMAP_HANDOFF_KEY, heatmapDeepLinkId, heatmapVisitBackHref, parseVisitDeepLink, resolveVisitDeepLink,
    visitFilledForHeatmap, readHeatmapHandoff, writeHeatmapHandoff, nextHeatmapHandoff, persistHeatmapHandoff,
    soilLibraryStates, soilLibraryZones, soilFindZone, soilConfidenceBadge, soilZoneView, soilHeatmapChoice, soilDisplayText };
});
