/* DRAFT Model vs Field math. Predicted values come from the lookup packs only. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FDCompare = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const FT_PER_M = 1 / 0.3048;
  const M_PER_FT = 0.3048;
  const CSV_COLUMNS = [
    'case_id', 'touch_point', 'path',
    'predicted_meter_V', 'measured_meter_V', 'meter_diff_V', 'meter_pct', 'meter_flag',
    'predicted_Voc_V', 'measured_Voc_V', 'voc_diff_V', 'voc_pct', 'voc_flag',
    'predicted_mA_p5', 'predicted_mA_p50', 'measured_mA', 'mA_diff', 'mA_pct', 'mA_flag',
    'wenner_a_ft', 'wenner_a_m', 'wenner_R_ohm', 'field_rho_ohm_ft', 'field_rho_ohm_m',
    'model_soil', 'water_uS_cm', 'water_temp_F', 'water_temp_C', 'notes', 'label'
  ];

  function num(v) {
    if (v === '' || v == null) return null;
    const n = Number(v);
    return isFinite(n) ? n : null;
  }

  function wennerRho(spacing, unit, rOhm) {
    const a = Number(spacing);
    const r = Number(rOhm);
    if (!isFinite(a) || !isFinite(r) || a <= 0 || r < 0) return { ok: false };
    const a_ft = unit === 'm' ? a * FT_PER_M : a;
    const rho_ft = 2 * Math.PI * a_ft * r;
    return { ok: true, a_ft: a_ft, a_m: a_ft * M_PER_FT, rho_ft: rho_ft, rho_m: rho_ft * M_PER_FT };
  }

  function pctDiff(predicted, measured) {
    const p = num(predicted);
    const m = num(measured);
    if (p == null || m == null) return null;
    if (p === 0) return m === 0 ? 0 : null;
    return (m - p) / p * 100;
  }

  function flagFor(predicted, measured) {
    const p = num(predicted);
    const m = num(measured);
    if (p == null || m == null) return '';
    if (p === 0 && m === 0) return 'green';
    if (p === 0 || m === 0) return 'red';
    if ((p > 0 && m < 0) || (p < 0 && m > 0)) return 'red';
    const ratio = Math.abs(m) / Math.abs(p);
    if (ratio >= 10 || ratio <= 0.1) return 'red';
    const pct = Math.abs((m - p) / p * 100);
    if (pct <= 25) return 'green';
    if (pct <= 50) return 'amber';
    return 'red';
  }

  function diffOf(predicted, measured) {
    const p = num(predicted);
    const m = num(measured);
    if (p == null || m == null) return null;
    return m - p;
  }

  function csvCell(v) {
    const s = v == null ? '' : String(v);
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCsv(rows) {
    const lines = [CSV_COLUMNS.join(',')];
    (rows || []).forEach(function (row) {
      lines.push(CSV_COLUMNS.map(function (col) { return csvCell(row[col]); }).join(','));
    });
    return lines.join('\n');
  }

  function summarize(flags) {
    const counts = { green: 0, amber: 0, red: 0 };
    (flags || []).forEach(function (f) { if (counts[f] != null) counts[f]++; });
    return counts;
  }

  return {
    CSV_COLUMNS: CSV_COLUMNS,
    wennerRho: wennerRho,
    pctDiff: pctDiff,
    flagFor: flagFor,
    diffOf: diffOf,
    toCsv: toCsv,
    summarize: summarize
  };
});
