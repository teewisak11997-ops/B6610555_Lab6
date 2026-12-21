/**
 * Lab 06 - FET Bias & Q-Point Analyzer frontend.
 * Works with local Python API (/api/analyze) or browser_solver.js fallback.
 */
(() => {
  'use strict';

  const CASES = (window.FETBrowserSolver && window.FETBrowserSolver.CASES) || {
    EE01:{device:'jfet',bias:'fixed',label:'JFET Fixed Bias'},
    EE02:{device:'jfet',bias:'self',label:'JFET Self-Bias'},
    EE03:{device:'jfet',bias:'divider',label:'JFET Voltage-Divider Bias'},
    EE04:{device:'dmos',bias:'fixed',label:'d-MOSFET Fixed Bias'},
    EE05:{device:'dmos',bias:'self',label:'d-MOSFET Self-Bias'},
    EE06:{device:'dmos',bias:'divider',label:'d-MOSFET Voltage-Divider Bias'},
    EE07:{device:'emos',bias:'fixed',label:'e-MOSFET Fixed Bias'},
    EE08:{device:'emos',bias:'divider',label:'e-MOSFET Voltage-Divider Bias'},
    EE09:{device:'emos',bias:'feedback',label:'e-MOSFET Drain-to-Gate Feedback'},
  };

  const FIELD_IDS = {
    vdd_v:'vdd', rd_kohm:'rd', rs_kohm:'rs', r1_kohm:'r1', r2_kohm:'r2',
    rg_kohm:'rg', idss_ma:'idss', vp_v:'vp', vt_v:'vt', k_mav2:'kval', vgg_v:'vgg'
  };

  const els = {
    caseSelect: document.getElementById('caseSelect'),
    casePill: document.getElementById('casePill'),
    caseHint: document.getElementById('caseHint'),
    btnRun: document.getElementById('btnRun'),
    btnValidate: document.getElementById('btnValidate'),
    btnReset: document.getElementById('btnReset'),
    btnExport: document.getElementById('btnExport'),
    btnExportCsv: document.getElementById('btnExportCsv'),
    btnPresetRef: document.getElementById('btnPresetRef'),
    btnPresetCutoff: document.getElementById('btnPresetCutoff'),
    regionPill: document.getElementById('regionPill'),
    kpiIdq: document.getElementById('kpiIdq'),
    kpiVgsq: document.getElementById('kpiVgsq'),
    kpiVdsq: document.getElementById('kpiVdsq'),
    kpiNodes: document.getElementById('kpiNodes'),
    kpiRegion: document.getElementById('kpiRegion'),
    kpiRegionNote: document.getElementById('kpiRegionNote'),
    validationBadge: document.getElementById('validationBadge'),
    saturationCard: document.getElementById('saturationCard'),
    satEquation: document.getElementById('satEquation'),
    satValues: document.getElementById('satValues'),
    satResult: document.getElementById('satResult'),
    checkList: document.getElementById('checkList'),
    messageArea: document.getElementById('messageArea'),
    transferChart: document.getElementById('transferChart'),
    outputChart: document.getElementById('outputChart'),
    transferNote: document.getElementById('transferNote'),
    eqDevice: document.getElementById('eqDevice'),
    eqBias: document.getElementById('eqBias'),
    eqLoad: document.getElementById('eqLoad'),
    eqDevice2: document.getElementById('eqDevice2'),
    eqBias2: document.getElementById('eqBias2'),
    eqVgs2: document.getElementById('eqVgs2'),
    eqLoad2: document.getElementById('eqLoad2'),
    eqNote: document.getElementById('eqNote'),
    solverMode: document.getElementById('solverMode'),
    // svg
    svgVdd: document.getElementById('svgVdd'),
    svgRd: document.getElementById('svgRd'),
    svgRs: document.getElementById('svgRs'),
    svgId: document.getElementById('svgId'),
    svgVgs: document.getElementById('svgVgs'),
    svgVds: document.getElementById('svgVds'),
    svgVd: document.getElementById('svgVd'),
    svgVs: document.getElementById('svgVs'),
    svgQ_id: document.getElementById('svgQ_id'),
    svgQ_vgs: document.getElementById('svgQ_vgs'),
    svgQ_vds: document.getElementById('svgQ_vds'),
    svgQ_nodes: document.getElementById('svgQ_nodes'),
    svgQ_region: document.getElementById('svgQ_region'),
    svgQ_note: document.getElementById('svgQ_note'),
    svgDeviceLabel: document.getElementById('svgDeviceLabel'),
    gateNetwork: document.getElementById('gateNetwork'),
  };

  let lastResult = null;
  let lastPayload = null;
  let runTimer = null;

  function fmt(v, d=4) {
    if (v === null || v === undefined || !Number.isFinite(v)) return '—';
    return Number(v).toFixed(d);
  }
  function fmtS(v) { // short smart
    if (v === null || v === undefined || !Number.isFinite(v)) return '—';
    const a=Math.abs(v); if (a!==0 && (a>=10000||a<0.001)) return Number(v).toExponential(3);
    return Number(v).toFixed(4).replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'');
  }
  function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}

  function currentCase(){ return (els.caseSelect.value || 'EE02').toUpperCase(); }
  function caseMeta(id){ return CASES[id] || CASES.EE02; }

  function getDefaults(caseId){
    if (window.FETBrowserSolver?.defaultInputs) return window.FETBrowserSolver.defaultInputs(caseId);
    return {vdd_v:15,rd_kohm:2,rs_kohm:1,rg_kohm:1000,r1_kohm:400,r2_kohm:100,idss_ma:8,vp_v:-4,vt_v:2,k_mav2:1,vgg_v:0};
  }

  function applyDefaults(caseId){
    const d = getDefaults(caseId);
    for (const [field,id] of Object.entries(FIELD_IDS)) {
      const el = document.getElementById(id);
      if (el && d[field] !== undefined) el.value = d[field];
    }
  }

  function getPayload(){
    const payload = { case_id: currentCase() };
    for (const [field,id] of Object.entries(FIELD_IDS)) {
      const el = document.getElementById(id);
      if (!el) continue;
      const raw = el.value;
      if (raw === '' || raw === null) continue;
      const n = Number(raw);
      if (Number.isFinite(n)) payload[field] = n;
    }
    return payload;
  }

  function visibleFields(caseId){
    const m = caseMeta(caseId);
    const f = new Set(['vdd_v','rd_kohm','rs_kohm','rg_kohm']);
    if (m.bias === 'divider') { f.add('r1_kohm'); f.add('r2_kohm'); }
    if (m.bias === 'fixed') { f.add('vgg_v'); }
    if (m.device === 'jfet' || m.device === 'dmos') { f.add('idss_ma'); f.add('vp_v'); }
    if (m.device === 'emos') { f.add('vt_v'); f.add('k_mav2'); }
    return f;
  }

  function updateFieldVisibility(){
    const caseId = currentCase();
    const m = caseMeta(caseId);
    const vis = visibleFields(caseId);
    document.querySelectorAll('[data-field]').forEach(node => {
      const f = node.getAttribute('data-field');
      node.style.display = vis.has(f) ? '' : 'none';
    });
    els.casePill.textContent = caseId;
    const device = m.device === 'jfet' ? 'N-channel JFET' : m.device === 'dmos' ? 'N-channel d-MOSFET' : 'N-channel e-MOSFET';
    const hints = {
      fixed: 'Fixed bias: กำหนด V_GG ที่ gate (I_G≈0), V_GS = V_G - I_D*R_S.',
      self: 'Self-bias: V_G≈0 ผ่าน R_G, V_S=I_D*R_S ทำให้ V_GS = -I_D*R_S.',
      divider: 'Voltage-divider: V_G = V_DD*R2/(R1+R2), V_GS = V_G - I_D*R_S.',
      feedback: 'Drain-to-Gate feedback: gate ต่อ drain ผ่าน R_G (I_G≈0), V_G≈V_D, V_GS = V_DD - I_D*(R_D+R_S) (เมื่อ R_S=0).'
    };
    els.caseHint.textContent = `${device} · ${m.label} — ${hints[m.bias] || ''}`;
    els.casePill.className = 'pill pill-blue';
  }
  function setMessages(items) {
    els.messageArea.innerHTML = '';
    items.forEach(it => {
      const div = document.createElement('div');
      div.className = `msg ${it.type||''}`.trim();
      div.textContent = it.text;
      els.messageArea.appendChild(div);
    });
  }
  function setBadge(text, kind){ els.validationBadge.textContent = text; els.validationBadge.className = 'status-badge' + (kind?` ${kind}`:''); }
  function setPill(text, kind){ els.regionPill.textContent = text; els.regionPill.className = 'pill' + (kind?` ${kind}`:''); }

  function renderGateNetwork(meta, payload){
    const g = els.gateNetwork;
    g.innerHTML = '';
    const ns = 'http://www.w3.org/2000/svg';
    const el = (name, attrs, text) => { const n=document.createElementNS(ns,name); for(const [k,v] of Object.entries(attrs||{})) n.setAttribute(k,v); if(text!=null) n.textContent=text; return n; };
    const w = (attrs)=>el('line',{class:'w',...attrs});
    const lbl = (x,y,t,a)=>el('text',{class:'lbl',x,y,'text-anchor':a||'start'},t);
    const val = (x,y,t,a)=>el('text',{class:'val',x,y,'text-anchor':a||'start'},t);

    if (meta.bias === 'self') {
      g.appendChild(w({x1:280,y1:270,x2:430,y2:270}));
      g.appendChild(el('rect',{class:'resistor',x:300,y:261,width:70,height:18,rx:2}));
      g.appendChild(w({x1:280,y1:270,x2:300,y2:270}));
      g.appendChild(w({x1:280,y1:270,x2:280,y2:398}));
      g.appendChild(lbl(335,250,'RG','middle')); g.appendChild(val(335,286,fmtS(payload.rg_kohm)+' kΩ','middle'));
      g.appendChild(w({x1:260,y1:398,x2:300,y2:398,class:'gnd'}));
      g.appendChild(w({x1:267,y1:404,x2:293,y2:404,class:'gnd'}));
      g.appendChild(w({x1:274,y1:410,x2:286,y2:410,class:'gnd'}));
      g.appendChild(el('text',{class:'sm',x:268,y:286,'text-anchor':'end'},'V_G≈0'));
    } else if (meta.bias === 'divider') {
      // divider node at x=280 feeds gate through RG horizontally? simpler: divider vertical at 280 to VDD/GND, tap to gate
      g.appendChild(w({x1:280,y1:55,x2:280,y2:120}));
      g.appendChild(el('rect',{class:'resistor',x:271,y:120,width:18,height:60,rx:2}));
      g.appendChild(w({x1:280,y1:180,x2:280,y2:220}));
      g.appendChild(el('circle',{cx:280,cy:220,r:3.5,fill:'#2c4c5e'}));
      g.appendChild(el('rect',{class:'resistor',x:271,y:220,width:18,height:60,rx:2}));
      g.appendChild(w({x1:280,y1:280,x2:280,y2:398}));
      g.appendChild(w({x1:280,y1:55,x2:360,y2:55}));
      g.appendChild(w({x1:260,y1:398,x2:300,y2:398,class:'gnd'}));
      g.appendChild(w({x1:267,y1:404,x2:293,y2:404,class:'gnd'}));
      g.appendChild(w({x1:274,y1:410,x2:286,y2:410,class:'gnd'}));
      g.appendChild(lbl(305,150,'R1')); g.appendChild(val(305,166,fmtS(payload.r1_kohm)+' kΩ'));
      g.appendChild(lbl(305,248,'R2')); g.appendChild(val(305,264,fmtS(payload.r2_kohm)+' kΩ'));
      // tap to gate through RG
      g.appendChild(w({x1:280,y1:270,x2:340,y2:270}));
      g.appendChild(el('rect',{class:'resistor',x:340,y:261,width:60,height:18,rx:2}));
      g.appendChild(w({x1:400,y1:270,x2:430,y2:270}));
      g.appendChild(lbl(370,250,'RG','middle')); g.appendChild(val(370,292,fmtS(payload.rg_kohm)+' kΩ','middle'));
      g.appendChild(el('text',{class:'sm',x:250,y:205,'text-anchor':'end'},'V_G'));
    } else if (meta.bias === 'fixed') {
      // VGG source to gate through RG
      g.appendChild(w({x1:280,y1:270,x2:430,y2:270}));
      g.appendChild(el('rect',{class:'resistor',x:300,y:261,width:70,height:18,rx:2}));
      g.appendChild(w({x1:280,y1:270,x2:300,y2:270}));
      g.appendChild(w({x1:280,y1:270,x2:280,y2:330}));
      // VGG source symbol
      g.appendChild(w({x1:260,y1:330,x2:300,y2:330}));
      g.appendChild(w({x1:266,y1:340,x2:294,y2:340}));
      g.appendChild(w({x1:272,y1:350,x2:288,y2:350}));
      g.appendChild(w({x1:280,y1:350,x2:280,y2:398}));
      g.appendChild(w({x1:260,y1:398,x2:300,y2:398,class:'gnd'}));
      g.appendChild(w({x1:267,y1:404,x2:293,y2:404,class:'gnd'}));
      g.appendChild(w({x1:274,y1:410,x2:286,y2:410,class:'gnd'}));
      g.appendChild(lbl(335,250,'RG','middle')); g.appendChild(val(335,286,fmtS(payload.rg_kohm)+' kΩ','middle'));
      g.appendChild(lbl(220,322,'V_GG')); g.appendChild(val(220,338,fmtS(payload.vgg_v)+' V'));
    } else if (meta.bias === 'feedback') {
      // Gate connected to Drain via RG (feedback)
      g.appendChild(w({x1:430,y1:270,x2:390,y2:270}));
      g.appendChild(w({x1:390,y1:270,x2:390,y2:120}));
      g.appendChild(el('rect',{class:'resistor',x:381,y:120,width:18,height:60,rx:2}));
      g.appendChild(w({x1:390,y1:120,x2:390,y2:80}));
      g.appendChild(w({x1:390,y1:80,x2:520,y2:80}));
      g.appendChild(w({x1:520,y1:80,x2:520,y2:95}));
      g.appendChild(lbl(350,150,'RG')); g.appendChild(val(320,166,fmtS(payload.rg_kohm)+' kΩ'));
      g.appendChild(el('text',{class:'sm',x:392,y:285,'text-anchor':'end'},'V_G≈V_D'));
    }
  }

  function renderSchematic(payload, result){
    const meta = caseMeta(currentCase());
    els.svgVdd.textContent = fmtS(payload.vdd_v) + ' V';
    els.svgRd.textContent = fmtS(payload.rd_kohm) + ' kΩ';
    els.svgRs.textContent = fmtS(payload.rs_kohm) + ' kΩ';
    const q = result?.qpoint || {};
    const id = q.id_ma;
    els.svgId.textContent = `I_D = ${id==null?'—':fmt(id,4)+' mA'}`;
    els.svgVgs.textContent = q.vgs_v==null?'—':fmt(q.vgs_v,4)+' V';
    els.svgVds.textContent = q.vds_v==null?'—':fmt(q.vds_v,4)+' V';
    els.svgVd.textContent = q.vd_v==null?'—':fmt(q.vd_v,4)+' V';
    els.svgVs.textContent = q.vs_v==null?'—':fmt(q.vs_v,4)+' V';
    els.svgQ_id.textContent = id==null?'—':fmt(id,4)+' mA';
    els.svgQ_vgs.textContent = q.vgs_v==null?'—':fmt(q.vgs_v,4)+' V';
    els.svgQ_vds.textContent = q.vds_v==null?'—':fmt(q.vds_v,4)+' V';
    els.svgQ_nodes.textContent = (q.vg_v==null)?'—':`${fmt(q.vg_v,3)}/${fmt(q.vs_v,3)}/${fmt(q.vd_v,3)} V`;
    const regionLabel = q.region || '—';
    const isGood = q.status === 'VALID_SATURATION';
    const isWarn = ['CUTOFF','INVALID','REGION_FAIL','NO_PHYSICAL_ROOT'].includes(q.status) || (!isGood && q.status);
    els.svgQ_region.textContent = regionLabel;
    els.svgQ_region.setAttribute('fill', isGood ? '#166534' : (q.status==='CUTOFF' ? '#92400e' : '#b91c1c'));
    els.svgQ_note.textContent = (q.status || '—');
    setPill(`Region: ${isGood ? 'Saturation' : (q.status==='CUTOFF'?'Cutoff':(q.status==='REGION_FAIL'?'Not saturated':'Warning'))}`, isGood?'good':(q.status==='CUTOFF'?'warn':'bad'));

    const devLabel = meta.device === 'jfet' ? 'Q1 (N-JFET)' : meta.device === 'dmos' ? 'Q1 (N d-MOSFET)' : 'Q1 (N e-MOSFET)';
    els.svgDeviceLabel.textContent = devLabel;
    // show/hide RS visually
    const rsZero = !(payload.rs_kohm > 0);
    document.getElementById('rsBox').style.opacity = rsZero ? '0.25' : '1';
    document.getElementById('rsLbl').style.opacity = rsZero ? '0.45' : '1';
    document.getElementById('svgRs').style.opacity = rsZero ? '0.45' : '1';

    // redraw gate network (and FET symbol detail)
    renderGateNetwork(meta, payload);
    renderFetSymbol(meta.device);
  }

  function renderFetSymbol(device){
    const g = document.getElementById('fetSymbol');
    // keep labels, rebuild symbol lines
    // remove old children except labels? easier rebuild
    const ns='http://www.w3.org/2000/svg';
    while(g.firstChild) g.removeChild(g.firstChild);
    const line=(attrs)=>{const n=document.createElementNS(ns,'line'); for(const[k,v] of Object.entries(attrs)) n.setAttribute(k,v); return n;};
    const path=(d,attrs={})=>{const n=document.createElementNS(ns,'path'); n.setAttribute('d',d); for(const[k,v] of Object.entries(attrs)) n.setAttribute(k,v); return n;};
    const text=(x,y,cls,t,extra={})=>{const n=document.createElementNS(ns,'text'); n.setAttribute('x',x); n.setAttribute('y',y); n.setAttribute('class',cls); for(const[k,v] of Object.entries(extra)) n.setAttribute(k,v); n.textContent=t; return n;};
    // common: drain/source channel vertical
    g.appendChild(line({class:'w2',x1:520,y1:225,x2:520,y2:245}));
    g.appendChild(line({class:'w2',x1:520,y1:295,x2:520,y2:315}));
    g.appendChild(line({class:'w',x1:520,y1:245,x2:505,y2:245}));
    g.appendChild(line({class:'w',x1:520,y1:295,x2:505,y2:295}));
    g.appendChild(line({class:'w',x1:430,y1:270,x2:495,y2:270}));
    g.appendChild(text(470,254,'pin','G',{'text-anchor':'end'}));
    g.appendChild(text(532,324,'pin','S'));
    const devLabel = device === 'jfet' ? 'Q1 (N-JFET)' : device === 'dmos' ? 'Q1 (N d-MOSFET)' : 'Q1 (N e-MOSFET)';
    const dl = text(540,264,'pin',devLabel); dl.id='svgDeviceLabel'; g.appendChild(dl);

    if (device === 'jfet') {
      // solid channel, arrow pointing IN at gate for N-channel JFET
      g.appendChild(line({class:'w2',x1:495,y1:245,x2:495,y2:295}));
      g.appendChild(path('M432,270 L493,270',{stroke:'#2c4c5e','stroke-width':'1.8',fill:'none','marker-end':'url(#arr)'}));
    } else if (device === 'dmos') {
      // dashed/broken channel (3 segments) for depletion MOSFET, insulated gate gap
      g.appendChild(line({class:'w2',x1:495,y1:245,x2:495,y2:258}));
      g.appendChild(line({class:'w2',x1:495,y1:263,x2:495,y2:277}));
      g.appendChild(line({class:'w2',x1:495,y1:282,x2:495,y2:295}));
      g.appendChild(line({class:'w2',x1:487,y1:245,x2:487,y2:295}));
      g.appendChild(line({class:'w',x1:487,y1:270,x2:470,y2:270}));
      // arrow inward on source/body line (N-channel)
      g.appendChild(path('M505,295 L505,275',{stroke:'#2c4c5e','stroke-width':'1.4',fill:'none','marker-end':'url(#arr)'}));
      g.appendChild(line({class:'w',x1:505,y1:270,x2:520,y2:270}));
    } else {
      // enhancement MOSFET: broken channel, insulated gate
      g.appendChild(line({class:'w2',x1:495,y1:245,x2:495,y2:258}));
      g.appendChild(line({class:'w2',x1:495,y1:263,x2:495,y2:277}));
      g.appendChild(line({class:'w2',x1:495,y1:282,x2:495,y2:295}));
      g.appendChild(line({class:'w2',x1:487,y1:245,x2:487,y2:295}));
      g.appendChild(line({class:'w',x1:487,y1:270,x2:470,y2:270}));
      // arrow outward? for nmos enhancement conventional: arrow points from P(body) to N(source) inward to device; show inward at source
      g.appendChild(path('M505,295 L505,275',{stroke:'#2c4c5e','stroke-width':'1.4',fill:'none','marker-end':'url(#arr)'}));
      g.appendChild(line({class:'w',x1:505,y1:270,x2:520,y2:270}));
      // body tied to source
      g.appendChild(line({class:'w',x1:505,y1:295,x2:520,y2:295}));
    }
  }
  function renderValidation(result){
    const q = result.qpoint || {};
    const checks = [];
    const dev = result.device;
    const inp = result.inputs || {};
    checks.push({
      name:'Device/Model',
      condition: dev==='emos' ? 'e-MOSFET uses square-law (not Shockley)' : 'JFET/d-MOSFET uses Shockley',
      pass: true,
      detail: `${result.device_name} | ${result.equations?.device || ''}`
    });
    if (dev !== 'emos') {
      const vp = inp.vp_v;
      const vgs = q.vgs_v;
      const pass = (vgs==null) ? false : (vgs >= vp - 1e-9 && (dev!=='jfet' || vgs <= 1e-6));
      checks.push({name:'VGS range', condition: dev==='jfet' ? 'V_P <= V_GS <= 0 (JFET)' : 'V_GS >= V_P (d-MOSFET; can be >0)', pass, detail:`V_GS=${fmtS(vgs)} V, V_P=${fmtS(vp)} V`});
    } else {
      const vt = inp.vt_v, vgs=q.vgs_v;
      const pass = (vgs!=null && vgs > vt+1e-9);
      checks.push({name:'Threshold', condition:'V_GS > V_T for conduction (else cutoff)', pass, detail:`V_GS=${fmtS(vgs)} V, V_T=${fmtS(vt)} V`});
    }
    const limit = q.saturation_limit_v;
    const vds = q.vds_v;
    const satPass = !!q.saturation_pass;
    checks.push({
      name:'Saturation region',
      condition: result.equations?.saturation_condition || '',
      pass: satPass,
      detail: (vds==null||limit==null) ? 'Cannot evaluate (no valid Q-point)' : `V_DS = ${fmt(vds,6)} V ${satPass?'>=':'<'} limit = ${fmt(limit,6)} V`
    });
    checks.push({name:'Physical root / finite', condition:'Real finite root consistent with model', pass: q.status !== 'INVALID' && q.vgs_v!=null, detail: q.reason || ''});

    els.checkList.innerHTML = '';
    checks.forEach(c => {
      const row = document.createElement('div'); row.className='check-item';
      row.innerHTML = `<div class="check-name"><strong>${esc(c.name)}</strong>${esc(c.condition)}<br><span style="color:#64748b">${esc(c.detail)}</span></div><span class="badge ${c.pass?'badge-pass':'badge-fail'}">${c.pass?'PASS':'FAIL'}</span>`;
      els.checkList.appendChild(row);
    });

    const allPass = checks.every(c=>c.pass);
    const anyFail = checks.some(c=>!c.pass);
    setBadge(allPass ? 'PASS (model-valid)' : (q.status==='CUTOFF'?'CUTOFF / WARNING':'FAIL / WARNING'), allPass?'pass':'warn');

    els.satEquation.textContent = result.equations?.saturation_condition || '—';
    if (vds==null || limit==null || q.vgs_v==null) {
      els.saturationCard.className = 'validation-main warn';
      els.satValues.textContent = `V_GSQ = ${fmtS(q.vgs_v)} V\nV_DSQ = ${fmtS(vds)} V\nLimit = ${fmtS(limit)} V`;
      els.satResult.textContent = q.reason || 'Cannot evaluate saturation (no valid operating point).';
    } else {
      els.saturationCard.className = 'validation-main ' + (satPass ? 'pass' : 'fail');
      els.satValues.textContent = `V_GSQ = ${fmt(q.vgs_v,4)} V\n${dev==='emos'?'V_T':'V_P'}   = ${fmtS(dev==='emos'?inp.vt_v:inp.vp_v)} V\nV_DSQ = ${fmt(q.vds_v,4)} V\nLimit (${dev==='emos'?'V_GS-V_T':'V_GS-V_P'}) = ${fmt(limit,4)} V`;
      els.satResult.textContent = satPass
        ? `PASS: V_DS (${fmt(vds,4)} V) >= ${fmt(limit,4)} V. จุด Q อยู่ในช่วง Saturation ตามแบบจำลองที่ใช้.`
        : (q.status==='CUTOFF'
            ? `CUTOFF: ${q.reason}`
            : `FAIL/WARNING: V_DS (${fmt(vds,4)} V) < ${fmt(limit,4)} V. ไม่ผ่านเงื่อนไข saturation ของโมเดล จึงไม่ยืนยันว่าเป็น Q-point ที่ใช้งานได้. ` + (q.reason||''));
    }
  }

  function renderResults(payload, result){
    const q = result.qpoint || {};
    els.kpiIdq.textContent = q.id_ma==null?'—':fmt(q.id_ma,4);
    els.kpiVgsq.textContent = q.vgs_v==null?'—':fmt(q.vgs_v,4);
    els.kpiVdsq.textContent = q.vds_v==null?'—':fmt(q.vds_v,4);
    els.kpiNodes.textContent = q.vg_v==null?'—':`${fmt(q.vg_v,3)} / ${fmt(q.vs_v,3)} / ${fmt(q.vd_v,3)} V`;
    const good = q.status === 'VALID_SATURATION';
    els.kpiRegion.textContent = q.region || '—';
    els.kpiRegionNote.textContent = q.status || '';
    els.kpiRegion.style.color = good ? '#166534' : (q.status==='CUTOFF' ? '#b45309' : '#b91c1c');

    els.eqDevice.textContent = result.equations?.device || '—';
    els.eqBias.textContent = result.equations?.bias || '—';
    els.eqLoad.textContent = result.equations?.load || '—';
    els.eqDevice2.textContent = result.equations?.device || '—';
    els.eqBias2.textContent = result.equations?.bias || '—';
    els.eqVgs2.textContent = result.equations?.vgs_relation || '—';
    els.eqLoad2.textContent = result.equations?.load || '—';
    els.eqNote.textContent = result.solution_note || result.qpoint?.reason || '—';

    const msgs = [];
    msgs.push({type: good?'good':(q.status==='CUTOFF'?'warn':'bad'), text:`${q.status}: ${q.reason||''}`});
    msgs.push({type:'', text:`Device: ${result.device_name} | Bias: ${result.bias_name} | Case: ${result.case_id}`});
    msgs.push({type:'', text:`Model: ${result.equations?.device || ''}`});
    setMessages(msgs);

    renderSchematic(payload, result);
    renderValidation(result);
  }
  // ---------- Charts ----------
  function setupCanvas(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(300, Math.floor(rect.width * dpr));
    const height = Math.max(260, Math.floor(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, width: rect.width, height: rect.height };
  }
  function niceTick(v) {
    const a = Math.abs(v);
    if (a >= 100) return v.toFixed(0);
    if (a >= 10) return v.toFixed(1).replace(/\.0$/,'');
    if (a >= 1) return v.toFixed(2).replace(/0+$/,'').replace(/\.$/,'');
    if (a === 0) return '0';
    return v.toFixed(3).replace(/0+$/,'').replace(/\.$/,'');
  }
  function drawAxes(ctx, box, xMin,xMax,yMin,yMax, xLabel,yLabel, xTicks=6,yTicks=6) {
    const {x,y,w,h} = box;
    ctx.save(); ctx.font='12px IBM Plex Sans, sans-serif';
    for (let i=0;i<=xTicks;i++){ const t=i/xTicks; const xv=xMin+t*(xMax-xMin); const px=x+t*w;
      ctx.strokeStyle='#e8eef6'; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(px,y); ctx.lineTo(px,y+h); ctx.stroke();
      ctx.strokeStyle='#94a3b8'; ctx.beginPath(); ctx.moveTo(px,y+h); ctx.lineTo(px,y+h+5); ctx.stroke();
      ctx.fillStyle='#64748b'; ctx.textAlign='center'; ctx.textBaseline='top'; ctx.fillText(niceTick(xv), px, y+h+8);
    }
    for (let i=0;i<=yTicks;i++){ const t=i/yTicks; const yv=yMax-t*(yMax-yMin); const py=y+t*h;
      ctx.strokeStyle='#e8eef6'; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(x,py); ctx.lineTo(x+w,py); ctx.stroke();
      ctx.strokeStyle='#94a3b8'; ctx.beginPath(); ctx.moveTo(x-5,py); ctx.lineTo(x,py); ctx.stroke();
      ctx.fillStyle='#64748b'; ctx.textAlign='right'; ctx.textBaseline='middle'; ctx.fillText(niceTick(yv), x-8, py);
    }
    ctx.strokeStyle='#64748b'; ctx.lineWidth=1.2; ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x,y+h); ctx.lineTo(x+w,y+h); ctx.stroke();
    ctx.fillStyle='#334155'; ctx.textAlign='center'; ctx.textBaseline='bottom'; ctx.fillText(xLabel, x+w/2, y+h+40);
    ctx.save(); ctx.translate(x-44, y+h/2); ctx.rotate(-Math.PI/2); ctx.textAlign='center'; ctx.textBaseline='top'; ctx.fillText(yLabel,0,0); ctx.restore();
    ctx.restore();
    const mapX = (v)=> x + ((v-xMin)/((xMax-xMin)||1))*w;
    const mapY = (v)=> y + h - ((v-yMin)/((yMax-yMin)||1))*h;
    return {mapX,mapY};
  }
  function linePath(ctx, pts, mapX,mapY,color,width=2,dash=[]){
    if(!pts.length) return; ctx.save(); ctx.strokeStyle=color; ctx.lineWidth=width; ctx.setLineDash(dash); ctx.beginPath();
    let started=false;
    pts.forEach(p=>{ const x=mapX(p.x), y=mapY(p.y); if(!Number.isFinite(x)||!Number.isFinite(y)) return; if(!started){ctx.moveTo(x,y); started=true;} else ctx.lineTo(x,y); });
    ctx.stroke(); ctx.restore();
  }
  function dot(ctx,x,y,color,r=5,label){
    ctx.save(); ctx.fillStyle=color; ctx.strokeStyle='#fff'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill(); ctx.stroke();
    if(label){ ctx.fillStyle='#1e293b'; ctx.font='12px IBM Plex Mono, monospace'; ctx.textAlign='left'; ctx.textBaseline='bottom'; ctx.fillText(label,x+8,y-6); }
    ctx.restore();
  }

  function drawTransfer(result, payload){
    const {ctx,width,height} = setupCanvas(els.transferChart);
    ctx.clearRect(0,0,width,height); ctx.fillStyle='#fcfdff'; ctx.fillRect(0,0,width,height);
    const box={x:62,y:24,w:width-86,h:height-78};
    const curves = result.curves?.transfer || {};
    const vgs = curves.vgs_v || []; const ids = curves.id_ma || [];
    const transfer = vgs.map((x,i)=>({x,y:ids[i]}));
    const biasLine = (curves.bias_line||[]).map(p=>({x:p.vgs_v,y:p.id_ma}));
    const q = result.qpoint||{};
    const xMin = (curves.x_min!=null)?curves.x_min:Math.min(-5, payload.vp_v||-4);
    const xMax = (curves.x_max!=null)?curves.x_max:1;
    let yMax = curves.y_max || Math.max(...ids, q.id_ma||0, 1);
    yMax = Math.max(yMax, 1) * 1.05;
    const {mapX,mapY} = drawAxes(ctx,box,xMin,xMax,0,yMax,'V_GS (V)','I_D (mA)',6,6);

    // reference lines (VP or VT)
    ctx.save(); ctx.setLineDash([4,4]); ctx.strokeStyle='#fca5a5';
    const ref = (result.device==='emos') ? payload.vt_v : payload.vp_v;
    if (ref!=null && Number.isFinite(ref)) {
      const rx=mapX(ref); ctx.beginPath(); ctx.moveTo(rx,box.y); ctx.lineTo(rx,box.y+box.h); ctx.stroke();
      ctx.fillStyle='#b91c1c'; ctx.font='11px IBM Plex Sans,sans-serif'; ctx.fillText(result.device==='emos'?'V_T':'V_P', rx+4, box.y+14);
    }
    ctx.restore();

    linePath(ctx, biasLine.filter(p=>p.y>=-yMax*0.05 && p.y<=yMax*1.2 && p.x>=xMin && p.x<=xMax), mapX,mapY,'#10b981',2,[7,5]);
    linePath(ctx, transfer, mapX,mapY,'#3b82f6',2.5,[]);
    if (q.vgs_v!=null && q.id_ma!=null && Number.isFinite(q.vgs_v) && Number.isFinite(q.id_ma)) {
      dot(ctx, mapX(q.vgs_v), mapY(q.id_ma), q.is_valid?'#f59e0b':'#ef4444', 5, `Q (${fmt(q.vgs_v,3)} V, ${fmt(q.id_ma,3)} mA)`);
    }
  }

  function drawOutput(result, payload){
    const {ctx,width,height} = setupCanvas(els.outputChart);
    ctx.clearRect(0,0,width,height); ctx.fillStyle='#fcfdff'; ctx.fillRect(0,0,width,height);
    const box={x:62,y:24,w:width-86,h:height-78};
    const curves = result.curves?.output || {};
    const load = (curves.load_line||[]).map(p=>({x:p.vds_v,y:p.id_ma}));
    const q = result.qpoint||{};
    const xMax = curves.vds_max || Math.max(payload.vdd_v||15, (q.vds_v||0)+2, 1);
    let yMax = curves.y_max || Math.max(q.id_ma||0, 1);
    load.forEach(p=>{ if(p.y>yMax) yMax=p.y; });
    yMax = Math.max(yMax,1)*1.1;
    const {mapX,mapY} = drawAxes(ctx,box,0,xMax,0,yMax,'V_DS (V)','I_D (mA)',6,6);

    // saturation limit vertical marker (conceptual) at VDS = VGS-VP (or VT)
    const limit = q.saturation_limit_v;
    if (limit!=null && Number.isFinite(limit) && limit >= 0 && limit <= xMax) {
      ctx.save(); ctx.strokeStyle='#ef4444'; ctx.setLineDash([5,4]); ctx.lineWidth=1.5;
      ctx.beginPath(); ctx.moveTo(mapX(limit), box.y); ctx.lineTo(mapX(limit), box.y+box.h); ctx.stroke();
      ctx.fillStyle='#b91c1c'; ctx.font='11px IBM Plex Sans,sans-serif'; ctx.fillText('sat limit', mapX(limit)+4, box.y+14); ctx.restore();
    }

    linePath(ctx, load.filter(p=>p.y>=-0.5 && p.y<=yMax*1.2), mapX,mapY,'#10b981',2.4,[]);
    if (q.vds_v!=null && q.id_ma!=null && Number.isFinite(q.vds_v) && Number.isFinite(q.id_ma)) {
      dot(ctx, mapX(q.vds_v), mapY(q.id_ma), q.is_valid?'#f59e0b':'#ef4444', 5, `Q (${fmt(q.vds_v,3)} V, ${fmt(q.id_ma,3)} mA)`);
    }
  }

  function drawCharts(payload, result){
    drawTransfer(result, payload);
    drawOutput(result, payload);
    const meta = caseMeta(currentCase());
    els.transferNote.textContent = (meta.device==='emos')
      ? 'e-MOSFET: ใช้ Square-law (I_D = K(V_GS-V_T)^2 เมื่อ V_GS>V_T, มิฉะนั้น Cutoff). เส้น Bias มาจากสมการวงจรที่เลือก.'
      : 'JFET/d-MOSFET: ใช้ Shockley (I_D = I_DSS(1-V_GS/V_P)^2 ในช่วงโมเดล). เส้น Bias มาจากสมการวงจรที่เลือก.';
  }
  function canUseApi(){ return ['localhost','127.0.0.1','0.0.0.0'].includes(window.location.hostname); }

  async function computeResult(payload){
    if (canUseApi() && typeof fetch === 'function') {
      try {
        const res = await fetch('/api/analyze', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)});
        const data = await res.json();
        if (!res.ok || !data.ok) return { errors: data.errors || ['Unknown error'], source:'api' };
        return { data, source:'api' };
      } catch (err) {
        if (!window.FETBrowserSolver) return { errors:[String(err),'Browser solver not loaded.'], source:'unavailable' };
      }
    }
    if (!window.FETBrowserSolver) return { errors:['Browser solver is not loaded. Make sure browser_solver.js is available.'], source:'unavailable' };
    try { return { data: window.FETBrowserSolver.analyze(payload), source:'browser' }; }
    catch(err){ return { errors:[String(err)], source:'browser' }; }
  }

  function appendSolverNote(source){
    const n = document.createElement('div'); n.className='msg';
    n.textContent = source==='browser' ? 'Solver: built-in browser engine (static/GitHub Pages mode) — parity with src/fet_analyzer.py.' : 'Solver: local Python API (/api/analyze) using src/fet_analyzer.py.';
    els.messageArea.appendChild(n);
    els.solverMode.textContent = 'solver: ' + (source==='browser' ? 'browser (static)' : 'python API');
  }

  async function runSimulation({scrollToValidation=false}={}){
    const payload = getPayload();
    lastPayload = payload;
    updateFieldVisibility();
    setMessages([{type:'', text:'Running calculation...'}]);
    const outcome = await computeResult(payload);
    if (outcome.errors) {
      setMessages(outcome.errors.map(e=>({type:'bad', text:e})));
      setBadge('INPUT ERROR','warn');
      return;
    }
    const data = outcome.data;
    lastResult = { ...data, export: { lab:'ENG29 2121 Lab 06 - FET Bias & Q-Point Analyzer', timestamp:new Date().toISOString(), inputs:payload, result:data, source: outcome.source } };
    renderResults(payload, data);
    appendSolverNote(outcome.source);
    drawCharts(payload, data);
    if (scrollToValidation) document.getElementById('saturationCard')?.scrollIntoView({behavior:'smooth', block:'center'});
  }

  function scheduleAutoRun(){ clearTimeout(runTimer); runTimer = setTimeout(()=>runSimulation(), 250); }

  function downloadText(filename, text, type){
    const blob = new Blob([text], {type});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href=url; a.download=filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }
  function downloadJson(filename, obj){ downloadText(filename, JSON.stringify(obj,null,2), 'application/json'); }

  function exportCsv(){
    if (!lastResult || !lastPayload) { runSimulation().then(()=>exportCsv()); return; }
    const csv = window.FETBrowserSolver?.buildCsv ? window.FETBrowserSolver.buildCsv(lastPayload,lastResult,new Date().toISOString()) : '';
    if (!csv) { setMessages([{type:'bad', text:'CSV helper not available.'}]); return; }
    downloadText(`fet-lab06-${currentCase().toLowerCase()}-qpoint.csv`, '\ufeff'+csv, 'text/csv;charset=utf-8');
  }

  function applyPresetRef(){ applyDefaults(currentCase()); updateFieldVisibility(); runSimulation(); }
  function applyPresetCutoff(){
    const caseId = currentCase(); const m = caseMeta(caseId); applyDefaults(caseId);
    // make a clear cutoff/warning example per device family
    if (m.device === 'emos') { const el=document.getElementById('vgg'); if(el) el.value = (m.bias==='fixed'? ( (Number(document.getElementById('vt').value)||2) - 0.5) : el.value);
      if (m.bias==='divider') { document.getElementById('r2').value = 5; document.getElementById('r1').value = 400; } // VG too low
    } else {
      // drive VGS below VP (more negative) or make VDD too small to satisfy saturation
      if (m.bias==='fixed') document.getElementById('vgg').value = (Number(document.getElementById('vp').value)||-4) - 1;
      else if (m.bias==='self') { document.getElementById('rs').value = 5; document.getElementById('vdd').value = 5; }
      else if (m.bias==='divider') { document.getElementById('vdd').value = 3; }
    }
    updateFieldVisibility(); runSimulation();
  }

  function bindEvents(){
    els.caseSelect.addEventListener('change', () => { applyDefaults(currentCase()); updateFieldVisibility(); runSimulation(); });
    for (const id of Object.values(FIELD_IDS)) { const el=document.getElementById(id); if(!el) continue; el.addEventListener('input', scheduleAutoRun); el.addEventListener('change', scheduleAutoRun); }
    els.btnRun.addEventListener('click', ()=>runSimulation());
    els.btnValidate.addEventListener('click', ()=>runSimulation({scrollToValidation:true}));
    els.btnReset.addEventListener('click', ()=>{ applyDefaults('EE02'); els.caseSelect.value='EE02'; updateFieldVisibility(); runSimulation(); });
    els.btnPresetRef.addEventListener('click', applyPresetRef);
    els.btnPresetCutoff.addEventListener('click', applyPresetCutoff);
    els.btnExport.addEventListener('click', ()=>{ if(!lastResult?.export){ runSimulation().then(()=>{ if(lastResult?.export) downloadJson(`fet-lab06-${currentCase().toLowerCase()}-result.json`, lastResult.export); }); return; } downloadJson(`fet-lab06-${currentCase().toLowerCase()}-result.json`, lastResult.export); });
    els.btnExportCsv.addEventListener('click', exportCsv);
    window.addEventListener('resize', ()=>{ if(lastResult && lastPayload) drawCharts(lastPayload,lastResult); });
    document.addEventListener('keydown', (e)=>{ if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){ e.preventDefault(); runSimulation(); } });
  }

  function init(){
    bindEvents();
    applyDefaults(currentCase());
    updateFieldVisibility();
    runSimulation();
  }

  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
