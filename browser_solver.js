/**
 * Browser-side FET DC bias analyzer for Lab 06 (EE01-EE09).
 * Port of src/fet_analyzer.py for static/GitHub Pages use.
 */
(function (root) {
  'use strict';

  const ZERO_TOL = 1e-9;
  const CASES = {
    EE01: { device: 'jfet', bias: 'fixed', label: 'JFET Fixed Bias' },
    EE02: { device: 'jfet', bias: 'self', label: 'JFET Self-Bias' },
    EE03: { device: 'jfet', bias: 'divider', label: 'JFET Voltage-Divider Bias' },
    EE04: { device: 'dmos', bias: 'fixed', label: 'd-MOSFET Fixed Bias' },
    EE05: { device: 'dmos', bias: 'self', label: 'd-MOSFET Self-Bias' },
    EE06: { device: 'dmos', bias: 'divider', label: 'd-MOSFET Voltage-Divider Bias' },
    EE07: { device: 'emos', bias: 'fixed', label: 'e-MOSFET Fixed Bias' },
    EE08: { device: 'emos', bias: 'divider', label: 'e-MOSFET Voltage-Divider Bias' },
    EE09: { device: 'emos', bias: 'feedback', label: 'e-MOSFET Drain-to-Gate Feedback' },
  };
  const DEVICE_NAMES = { jfet: 'N-channel JFET', dmos: 'N-channel Depletion MOSFET', emos: 'N-channel Enhancement MOSFET' };
  const BIAS_NAMES = { fixed: 'Fixed Bias', self: 'Self-Bias', divider: 'Voltage-Divider Bias', feedback: 'Drain-to-Gate Feedback Bias' };

  function num(v, name) {
    const n = Number(v);
    if (!Number.isFinite(n)) throw new Error(`${name} must be a finite number`);
    return n;
  }
  function g6(v) {
    if (v === null || v === undefined || !Number.isFinite(v)) return '—';
    const t = Number(v).toPrecision(6);
    if (t.includes('e')) return t.replace(/\.?0+e/, 'e');
    return t.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  }
  function solveQuadratic(a, b, c) {
    if (Math.abs(a) <= ZERO_TOL) {
      if (Math.abs(b) <= ZERO_TOL) return [];
      return [-c / b];
    }
    let disc = b * b - 4 * a * c;
    if (disc < -1e-7) return [];
    disc = Math.max(disc, 0);
    const s = Math.sqrt(disc);
    return [(-b + s) / (2 * a), (-b - s) / (2 * a)];
  }

  function defaultInputs(caseId) {
    const base = {
      vdd_v: 15, rd_kohm: 2, rs_kohm: 1, rg_kohm: 1000,
      r1_kohm: 400, r2_kohm: 100, idss_ma: 8, vp_v: -4,
      vt_v: 2, k_mav2: 1, vg_v: -2, vgg_v: 0,
    };
    const presets = {
      EE01: { vdd_v: 16, rd_kohm: 2, rs_kohm: 0, idss_ma: 8, vp_v: -4, vgg_v: -2 },
      EE02: { vdd_v: 15, rd_kohm: 2, rs_kohm: 1, idss_ma: 8, vp_v: -4 },
      EE03: { vdd_v: 15, rd_kohm: 1, rs_kohm: 1, idss_ma: 8, vp_v: -4, r1_kohm: 400, r2_kohm: 100 },
      EE04: { vdd_v: 15, rd_kohm: 0.5, rs_kohm: 0, idss_ma: 8, vp_v: -4, vgg_v: 1 },
      EE05: { vdd_v: 15, rd_kohm: 1, rs_kohm: 0.5, idss_ma: 8, vp_v: -4 },
      EE06: { vdd_v: 15, rd_kohm: 0.5, rs_kohm: 0.2, idss_ma: 8, vp_v: -4, r1_kohm: 400, r2_kohm: 100 },
      EE07: { vdd_v: 15, rd_kohm: 2, rs_kohm: 0, vt_v: 2, k_mav2: 1, vgg_v: 4 },
      EE08: { vdd_v: 15, rd_kohm: 2, rs_kohm: 0.5, vt_v: 2, k_mav2: 0.5, r1_kohm: 200, r2_kohm: 100 },
      EE09: { vdd_v: 12, rd_kohm: 2, rs_kohm: 0, vt_v: 2, k_mav2: 1, rg_kohm: 10000 },
    };
    Object.assign(base, presets[caseId] || presets.EE02);
    return base;
  }

  function pickModel(device, p) {
    if (device === 'jfet' || device === 'dmos') {
      const idss = p.idss_ma; const vp = p.vp_v;
      const idOfVgs = (vgs) => (vgs <= vp ? 0 : idss * (1 - vgs / vp) ** 2);
      const satLimit = (vgs) => vgs - vp;
      const satOk = (vgs, vds) => vds + ZERO_TOL >= (vgs - vp);
      return {
        name: 'Shockley: I_D = I_DSS(1 - V_GS/V_P)^2',
        short: 'Shockley', idOfVgs, satLimit, satOk,
        cutoffCond: 'V_GS <= V_P', paramDesc: `I_DSS=${g6(idss)} mA, V_P=${g6(vp)} V`,
      };
    }
    const vt = p.vt_v; const k = p.k_mav2;
    const idOfVgs = (vgs) => (vgs <= vt ? 0 : k * (vgs - vt) ** 2);
    const satLimit = (vgs) => vgs - vt;
    const satOk = (vgs, vds) => vds + ZERO_TOL >= (vgs - vt);
    return {
      name: 'Square-law: I_D = K(V_GS - V_T)^2',
      short: 'Square-law', idOfVgs, satLimit, satOk,
      cutoffCond: 'V_GS <= V_T', paramDesc: `V_T=${g6(vt)} V, K=${g6(k)} mA/V^2`,
    };
  }

  function analyze(payload) {
    const caseId = String(payload.case_id || 'EE02').toUpperCase();
    const metaCase = CASES[caseId];
    if (!metaCase) return { ok: false, errors: [`Unknown case_id '${caseId}' (expected EE01-EE09)`] };
    const device = metaCase.device;
    const bias = metaCase.bias;
    const p = defaultInputs(caseId);
    for (const k of Object.keys(p)) {
      if (payload[k] !== undefined && payload[k] !== null && payload[k] !== '' && Number.isFinite(Number(payload[k]))) {
        p[k] = Number(payload[k]);
      }
    }
    const errors = [];
    const vdd = p.vdd_v, rd = p.rd_kohm, rs = p.rs_kohm, rg = p.rg_kohm;
    const r1 = p.r1_kohm, r2 = p.r2_kohm, vgg = p.vgg_v;
    if (vdd <= 0) errors.push('V_DD must be > 0 V');
    if (rd < 0) errors.push('R_D must be >= 0 kOhm');
    if (rs < 0) errors.push('R_S must be >= 0 kOhm');
    if (rg < 0) errors.push('R_G must be >= 0 kOhm');
    if (bias === 'divider') { if (r1 <= 0 || r2 <= 0) errors.push('R1 and R2 must be > 0 kOhm for voltage-divider bias'); }
    if (device === 'jfet' || device === 'dmos') {
      if (p.idss_ma <= 0) errors.push('I_DSS must be > 0 mA');
      if (p.vp_v >= 0) errors.push('V_P (V_GS(off)) must be < 0 V for N-channel JFET/d-MOSFET');
    }
    if (device === 'emos') {
      if (p.vt_v <= 0) errors.push('V_T must be > 0 V for N-channel e-MOSFET');
      if (p.k_mav2 <= 0) errors.push('K must be > 0 mA/V^2');
    }
    if (errors.length) return { ok: false, errors, case_id: caseId };

    const model = pickModel(device, p);
    const idOfVgs = model.idOfVgs;
    let vg = null, biasEq = '', vgsExpr = '', idMa = null, vgsV = null, status = 'OK', reason = '', solutionNote = '';

    function finalize(vgsCandidate, vgVal, note) {
      vg = vgVal; vgsV = vgsCandidate; idMa = idOfVgs(vgsCandidate); solutionNote = note || '';
      if (device === 'jfet' && vgsCandidate > ZERO_TOL) {
        status = 'INVALID'; reason = `JFET N-channel requires V_GS <= 0 for reverse-biased gate (got V_GS=${g6(vgsCandidate)} V).`; return;
      }
      if (device === 'jfet' || device === 'dmos') {
        const vp = p.vp_v;
        if (vgsCandidate <= vp + ZERO_TOL) {
          idMa = 0; status = 'CUTOFF'; reason = `Cutoff: V_GS (${g6(vgsCandidate)} V) <= V_P (${g6(vp)} V) => I_D = 0 mA.`; return;
        }
      }
      if (device === 'emos') {
        const vt = p.vt_v;
        if (vgsCandidate <= vt + ZERO_TOL) {
          idMa = 0; status = 'CUTOFF'; reason = `Cutoff: V_GS (${g6(vgsCandidate)} V) <= V_T (${g6(vt)} V) => I_D = 0 mA (square-law not active).`; return;
        }
      }
      status = 'OK'; reason = 'Operating point computed from device equation and bias relation.';
    }

    if (bias === 'fixed') {
      vg = vgg;
      biasEq = 'Fixed bias: V_G = V_GG (fixed), V_S = I_D*R_S, V_GS = V_G - I_D*R_S';
      if (rs <= ZERO_TOL) {
        vgsExpr = 'V_GS = V_GG (R_S = 0)';
        finalize(vg, vg, 'Direct fixed-bias solution (R_S=0).');
      } else {
        vgsExpr = 'V_GS = V_G - I_D*R_S (with R_S != 0)';
        if (device === 'jfet' || device === 'dmos') {
          const idss = p.idss_ma, vp = p.vp_v;
          const a = idss / (vp * vp);
          const b = (-2 * idss / vp) + (1 / rs);
          const c = idss - (vg / rs);
          const roots = solveQuadratic(a, b, c);
          const ok = (v) => v >= vp - 1e-6 && (device !== 'jfet' || v <= 1e-6) && idOfVgs(v) >= -1e-6;
          const phys = roots.filter(ok);
          if (!phys.length) { finalize(Math.min(vg, p.vp_v), vg, 'No physical Shockley root; evaluating cutoff/boundary.'); }
          else {
            let pick = Math.max(...phys);
            if (device === 'jfet') { const p2 = phys.filter(r => r <= 1e-6); pick = p2.length ? Math.max(...p2) : pick; }
            finalize(pick, vg, 'Solved quadratic from Shockley + fixed-bias relation.');
          }
        } else {
          const vt = p.vt_v, k = p.k_mav2;
          const a = k;
          const b = (-2 * k * vt) + (1 / rs);
          const c = k * vt * vt - (vg / rs);
          const roots = solveQuadratic(a, b, c);
          const phys = roots.filter(r => r > vt - 1e-6 && idOfVgs(r) >= -1e-6);
          if (!phys.length) { finalize(Math.min(vg, vt), vg, 'No conduction root; V_GS at/below V_T => cutoff.'); }
          else { finalize(Math.min(...phys), vg, 'Solved quadratic from square-law + fixed-bias relation.'); }
        }
      }
    } else if (bias === 'self') {
      vg = 0; biasEq = 'Self-bias: V_G = 0 (via R_G), V_S = I_D*R_S, V_GS = -I_D*R_S'; vgsExpr = 'V_GS = -I_D*R_S';
      if (rs <= ZERO_TOL) { finalize(0, 0, 'R_S=0 gives V_GS=0.'); }
      else if (device === 'jfet' || device === 'dmos') {
        const idss = p.idss_ma, vp = p.vp_v;
        const a = idss / (vp * vp);
        const b = (-2 * idss / vp) + (1 / rs);
        const c = idss;
        const roots = solveQuadratic(a, b, c);
        const ok = (v) => v >= vp - 1e-6 && v <= 1e-6 && (device !== 'jfet' || v <= 1e-6);
        const phys = roots.filter(ok);
        if (!phys.length) { finalize(vp, 0, 'No physical self-bias root; cutoff.'); }
        else { finalize(Math.max(...phys), 0, 'Solved quadratic from Shockley + self-bias line.'); }
      } else {
        finalize(0, 0, 'e-MOSFET self-bias cannot produce V_GS > V_T (non-conduction).');
      }
    } else if (bias === 'divider') {
      vg = vdd * r2 / (r1 + r2);
      biasEq = 'Voltage-divider: V_G = V_DD*R2/(R1+R2), V_S = I_D*R_S, V_GS = V_G - I_D*R_S'; vgsExpr = 'V_GS = V_G - I_D*R_S';
      if (rs <= ZERO_TOL) { finalize(vg, vg, 'R_S=0 gives V_GS = V_G.'); }
      else if (device === 'jfet' || device === 'dmos') {
        const idss = p.idss_ma, vp = p.vp_v;
        const a = idss / (vp * vp); const b = (-2 * idss / vp) + (1 / rs); const c = idss - (vg / rs);
        const roots = solveQuadratic(a, b, c);
        const ok = (v) => v >= vp - 1e-6 && (device !== 'jfet' || v <= 1e-6);
        const phys = roots.filter(ok);
        if (!phys.length) { finalize(Math.min(vg, vp), vg, 'No physical root; cutoff/boundary.'); }
        else { const p2 = (device === 'jfet') ? phys.filter(r => r <= 1e-6) : phys; finalize(Math.max(...(p2.length ? p2 : phys)), vg, 'Solved quadratic from Shockley + divider bias relation.'); }
      } else {
        const vt = p.vt_v, k = p.k_mav2;
        const a = k; const b = (-2 * k * vt) + (1 / rs); const c = k * vt * vt - (vg / rs);
        const roots = solveQuadratic(a, b, c);
        const phys = roots.filter(r => r > vt - 1e-6);
        if (!phys.length) { finalize(Math.min(vg, vt), vg, 'No conduction root; cutoff.'); }
        else { finalize(Math.min(...phys), vg, 'Solved quadratic from square-law + divider bias relation.'); }
      }
    } else if (bias === 'feedback') {
      biasEq = 'Drain-to-Gate feedback: V_G = V_D (I_G≈0), V_S = I_D*R_S, V_GS = V_D - V_S = V_DD - I_D*(R_D+R_S)';
      vgsExpr = 'V_GS = V_DD - I_D*(R_D + R_S)';
      const rtot = rd + rs;
      if (rtot <= ZERO_TOL) { finalize(vdd, vdd, 'R_D+R_S=0 gives V_GS=V_DD.'); vg = vdd; }
      else if (device === 'emos') {
        const vt = p.vt_v, k = p.k_mav2;
        const a = k * rtot; const b = 1 - 2 * k * rtot * vt; const c = k * rtot * vt * vt - vdd;
        const roots = solveQuadratic(a, b, c);
        const phys = roots.filter(r => r > vt - 1e-6 && r <= vdd + 1e-6);
        if (!phys.length) { finalize(Math.min(vdd, vt), null, 'No conduction root for feedback bias.'); vg = vgsV; }
        else {
          const pick = Math.min(...phys);
          const vdCand = vdd - idOfVgs(pick) * rd;
          finalize(pick, vdCand, 'Solved quadratic from square-law + drain feedback relation.');
          vg = vdCand;
        }
      } else {
        const idss = p.idss_ma, vp = p.vp_v;
        const a = idss / (vp * vp); const b = (-2 * idss / vp) + (1 / rtot); const c = idss - (vdd / rtot);
        const roots = solveQuadratic(a, b, c); const phys = roots.filter(r => r >= vp - 1e-6);
        finalize(phys.length ? Math.max(...phys) : vp, null, 'Solved feedback for depletion device.');
        vg = vdd - (idMa || 0) * rd;
      }
    } else {
      return { ok: false, errors: [`Unsupported bias '${bias}'`], case_id: caseId };
    }

    const vs = (idMa || 0) * rs;
    const vd = vdd - (idMa || 0) * rd;
    if (vg === null) vg = (vgsV || 0) + vs;
    const vds = vd - vs;
    let limit = null, satPass = null, region = '—';
    if (vgsV !== null && idMa !== null) {
      limit = model.satLimit(vgsV);
      if (status === 'CUTOFF') { region = 'Cutoff'; satPass = false; }
      else if (status === 'INVALID') { region = 'Invalid'; satPass = false; }
      else {
        satPass = model.satOk(vgsV, vds);
        if (satPass) { region = 'Saturation (model-valid)'; status = 'VALID_SATURATION'; reason = `PASS: V_DS (${g6(vds)} V) >= limit (${g6(limit)} V).`; }
        else { region = 'Not in saturation / model limit'; status = 'REGION_FAIL'; reason = `FAIL: V_DS (${g6(vds)} V) < ${g6(limit)} V (limit = V_GS - ${device !== 'emos' ? 'V_P' : 'V_T'}). Q-point not model-valid.`; }
      }
    }
    for (const val of [idMa, vgsV, vds]) { if (val !== null && !Number.isFinite(val)) { status = 'INVALID'; reason = 'Non-finite result.'; region = 'Invalid'; } }

    const result = {
      ok: true, case_id: caseId, device, device_name: DEVICE_NAMES[device], bias, bias_name: BIAS_NAMES[bias], label: metaCase.label,
      inputs: p,
      qpoint: { id_ma: idMa, vgs_v: vgsV, vds_v: vds, vg_v: vg, vs_v: vs, vd_v: vd, region, status, reason, saturation_pass: satPass, saturation_limit_v: limit, is_valid: status === 'VALID_SATURATION' },
      equations: {
        device: model.name, bias: biasEq, vgs_relation: vgsExpr,
        load: 'V_D = V_DD - I_D*R_D, V_S = I_D*R_S, V_DS = V_D - V_S = V_DD - I_D*(R_D+R_S)',
        saturation_condition: device !== 'emos' ? 'V_DS >= V_GS - V_P' : 'V_DS >= V_GS - V_T',
      },
      solution_note: solutionNote, warnings: [],
      meta: { model: model.short, cutoff_condition: model.cutoffCond, param_desc: model.paramDesc },
    };
    result.curves = generateCurves(result);
    return result;
  }
  function generateCurves(result, points) {
    points = points || 220;
    if (!result || !result.ok) return {};
    const device = result.device, p = result.inputs, q = result.qpoint, bias = result.bias;
    const model = pickModel(device, p);
    const idOfVgs = model.idOfVgs;
    const vdd = p.vdd_v, rd = p.rd_kohm, rs = p.rs_kohm;
    const r1 = p.r1_kohm, r2 = p.r2_kohm, vgg = p.vgg_v;
    const vp = p.vp_v, vt = p.vt_v;
    let vmin, vmax;
    if (device === 'emos') { vmin = Math.min(-1, vt - 1); vmax = Math.max(vt + 6, (q.vgs_v ?? vt) + 2, vdd); }
    else { vmin = Math.min(vp * 1.2, -5); vmax = (device === 'dmos') ? Math.max(1, Math.abs(vp) * 0.6) : 0.5; if (q.vgs_v != null) vmax = Math.max(vmax, q.vgs_v + 0.5); }
    if (vmax <= vmin) vmax = vmin + 1;
    const vgsVals = []; for (let i=0;i<points;i++) vgsVals.push(vmin + (vmax-vmin)*i/(points-1));
    const idTransfer = vgsVals.map(v => Math.max(0, idOfVgs(v)));
    const biasLine = [];
    if (bias === 'fixed') {
      const vgFixed = vgg;
      if (rs <= ZERO_TOL) { const mx = Math.max(...idTransfer, q.id_ma||0,1)*1.1; biasLine.push({vgs_v:vgFixed,id_ma:0},{vgs_v:vgFixed,id_ma:mx}); }
      else { for (const v of vgsVals) biasLine.push({vgs_v:v,id_ma:(vgFixed-v)/rs}); }
    } else if (bias === 'self') {
      for (const v of vgsVals) biasLine.push({vgs_v:v,id_ma: rs>ZERO_TOL ? (-v)/rs : (Math.abs(v)<1e-6?0:NaN)});
    } else if (bias === 'divider') {
      const vgFixed = vdd*r2/(r1+r2);
      if (rs <= ZERO_TOL) { const mx = Math.max(...idTransfer, q.id_ma||0,1)*1.1; biasLine.push({vgs_v:vgFixed,id_ma:0},{vgs_v:vgFixed,id_ma:mx}); }
      else { for (const v of vgsVals) biasLine.push({vgs_v:v,id_ma:(vgFixed-v)/rs}); }
    } else if (bias === 'feedback') {
      const rtot = rd+rs;
      if (rtot <= ZERO_TOL) { const mx = Math.max(...idTransfer, q.id_ma||0,1)*1.1; biasLine.push({vgs_v:vdd,id_ma:0},{vgs_v:vdd,id_ma:mx}); }
      else { for (const v of vgsVals) biasLine.push({vgs_v:v,id_ma:(vdd-v)/rtot}); }
    }
    let yMaxT = Math.max(...idTransfer, q.id_ma||0, 1);
    for (const b of biasLine) if (Number.isFinite(b.id_ma)) yMaxT = Math.max(yMaxT, b.id_ma);
    yMaxT = Math.max(yMaxT*1.15, 1);
    const biasLineVis = biasLine.filter(b => Number.isFinite(b.id_ma) && b.id_ma >= -yMaxT*0.1 && b.id_ma <= yMaxT*1.5);

    const rtotLoad = rd+rs;
    const vdsMax = Math.max(vdd*1.1, (q.vds_v||0)+2, 1);
    const vdsVals = []; for (let i=0;i<points;i++) vdsVals.push(vdsMax*i/(points-1));
    const loadLine = vdsVals.map(vds => ({ vds_v: vds, id_ma: rtotLoad <= ZERO_TOL ? 0 : (vdd - vds)/rtotLoad }))
      .filter(pt => pt.id_ma >= -0.5 && pt.id_ma <= yMaxT*1.5);
    return {
      transfer: { vgs_v: vgsVals, id_ma: idTransfer, bias_line: biasLineVis, y_max: yMaxT, x_min: vmin, x_max: vmax },
      output: { vds_v: vdsVals, load_line: loadLine, vds_max: vdsMax, y_max: yMaxT },
    };
  }

  function buildCsv(payload, data, timestamp) {
    const q = (data && data.qpoint) || {};
    const p = (data && data.inputs) || payload || {};
    function row(label, value, unit) { return `"${String(label).replace(/"/g,'""')}","${String(value??'').replace(/"/g,'""')}","${String(unit??'').replace(/"/g,'""')}"\r\n`; }
    const n = (v,d)=> (v===null||v===undefined||!Number.isFinite(Number(v)))?'—':Number(v).toFixed(d);
    let out = '';
    out += row('Lab','ENG29 2121 Lab 06 - FET Bias & Q-Point Analyzer','');
    out += row('Timestamp', timestamp || new Date().toISOString(),'');
    out += row('Case', data.case_id || '','');
    out += row('Device', data.device_name || '','');
    out += row('Bias', data.bias_name || '','');
    out += row('V_DD', p.vdd_v, 'V'); out += row('R_D', p.rd_kohm,'kOhm'); out += row('R_S', p.rs_kohm,'kOhm');
    out += row('R1', p.r1_kohm,'kOhm'); out += row('R2', p.r2_kohm,'kOhm');
    out += row('I_DSS', p.idss_ma,'mA'); out += row('V_P', p.vp_v,'V'); out += row('V_T', p.vt_v,'V'); out += row('K', p.k_mav2,'mA/V^2');
    out += row('I_DQ', n(q.id_ma,4),'mA'); out += row('V_GSQ', n(q.vgs_v,4),'V'); out += row('V_DSQ', n(q.vds_v,4),'V');
    out += row('V_G', n(q.vg_v,4),'V'); out += row('V_S', n(q.vs_v,4),'V'); out += row('V_D', n(q.vd_v,4),'V');
    out += row('Region', q.region || '',''); out += row('Status', q.status || '','');
    out += row('Saturation check', q.saturation_pass ? 'PASS':'FAIL','');
    out += row('Limit', n(q.saturation_limit_v,4),'V');
    return out;
  }

  function normalizeRegion(region) {
    if (!region) return '—';
    if (region.toLowerCase().includes('cutoff')) return 'Cutoff';
    if (region.toLowerCase().includes('saturation')) return 'Saturation';
    if (region.toLowerCase().includes('invalid')) return 'Invalid';
    return region;
  }

  root.FETBrowserSolver = { analyze, buildCsv, defaultInputs, CASES, normalizeRegion };
})(typeof globalThis !== 'undefined' ? globalThis : this);
