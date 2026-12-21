const fs = require('fs');
const path = require('path');
const vm = require('vm');
const solverPath = path.join(__dirname, '..', 'browser_solver.js');
const ctx = vm.createContext({ console });
vm.runInContext(fs.readFileSync(solverPath, 'utf8'), ctx, { filename: solverPath });
const solver = ctx.FETBrowserSolver;

function run(caseId){
  const p = solver.defaultInputs(caseId); p.case_id = caseId;
  return solver.analyze(p);
}
const cases = ['EE01','EE02','EE03','EE04','EE05','EE06','EE07','EE08','EE09'];
let ok = true;
for (const c of cases){
  const r = run(c);
  const q = r.qpoint || {};
  console.log(c, r.ok, q.status, 'ID=', q.id_ma, 'VGS=', q.vgs_v, 'VDS=', q.vds_v);
  if (!r.ok || q.status !== 'VALID_SATURATION') ok = false;
}
// cutoff tests
const c1 = solver.analyze({case_id:'EE01', ...solver.defaultInputs('EE01'), vgg_v:-6});
console.log('EE01 cutoff', c1.qpoint.status, c1.qpoint.id_ma);
if (c1.qpoint.status !== 'CUTOFF') ok=false;
const c2 = solver.analyze({case_id:'EE07', ...solver.defaultInputs('EE07'), vgg_v:1});
console.log('EE07 cutoff', c2.qpoint.status, c2.qpoint.id_ma);
if (c2.qpoint.status !== 'CUTOFF') ok=false;
const c3 = solver.analyze({case_id:'EE02', ...solver.defaultInputs('EE02'), vdd_v:4});
console.log('EE02 region fail', c3.qpoint.status, c3.qpoint.saturation_pass);
if (c3.qpoint.status !== 'REGION_FAIL') ok=false;
console.log('ALL_OK=' + ok);
process.exit(ok?0:1);
