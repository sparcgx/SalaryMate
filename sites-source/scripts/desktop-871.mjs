// Build from a clean checkout, or reuse a verified 8.7.0 base in the same build tree.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {upgrade871} from './v871/upgrade.mjs';
import {entry,version} from './standalone-871.mjs';

const file=name=>new URL('../'+name,import.meta.url);
const read=name=>readFile(file(name),'utf8');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const replaceOnce=(str,from,to)=>{
  assert.equal(str.split(from).length,2,'Unexpected desktop build input: '+from);
  return str.replace(from,()=>to);
};
const builder='scripts/build-desktop-assets.mjs';
const adapter='native-desktop/scripts/build-interfaces.mjs';
if(!(await read(builder)).includes('import {patchClassic870,apply87Backup}')){
  await import('./desktop-870.mjs');
}
const base=await read('releases/web/v8.7.0/SalaryMate.html');
assert.equal(digest(base),'f943343a2c2e746a6ff765ab7f92c20134ed8e74735700e9134938007dd52173');
const raw=upgrade871(base);
const folder='releases/web/v'+version+'/';
await mkdir(file(folder),{recursive:true});
await writeFile(file(folder+'SalaryMate.html'),raw);
const offline=await entry({offline:true});
assert.ok(Buffer.from(offline.html).equals(Buffer.from(raw)),'Offline build must match the upgraded source');
const offlineHash=digest(raw);
console.log(JSON.stringify({version,offlineHash}));
if(process.env.SM_OFFLINE_SHA256!==undefined){
  assert.equal(offlineHash,process.env.SM_OFFLINE_SHA256,'Offline digest does not match the tested release');
}
await writeFile(file(folder+'SalaryMate_v'+version+'_offline.html'),offline.html);

for(const name of ['native-desktop/package.json','native-desktop/package-lock.json']){
  const pkg=JSON.parse(await read(name));
  assert.ok(['8.7.0',version].includes(pkg.version));
  pkg.version=version;
  if(pkg.packages)pkg.packages[''].version=version;
  if(pkg.build){
    pkg.desktopRelease=2;
    pkg.build.buildVersion='8710002';
    pkg.build.dmg.title='SalaryMate v'+version;
    pkg.description='SalaryMate v'+version+' 個人薪資與投資管理';
  }
  await writeFile(file(name),JSON.stringify(pkg,null,2)+'\n');
}

let build=await read(builder);
if(!build.includes('import {patchClassic871}')){
  const history="{version:'8.7.0',package:1,date:'2026-12-29',tag:'v8.7.0-desktop.1'";
  const note="{version:'8.7.1',package:1,date:'2026-12-30',tag:'v8.7.1-desktop.1',title:['年終獎金試算修正','Year-end bonus calculator fixes'],items:[['年終預設採本薪加伙食津貼，依公司記住計算基準。','Use base pay plus meal allowance by default and remember the basis per employer.'],['依給付年度試算預扣稅與補充保費，保留已儲存的薪資及年終紀錄。','Estimate withholding and supplementary premiums by payment year while retaining saved payroll and bonuses.']]}";
  const second="{version:'8.7.1',package:2,date:'2026-12-31',tag:'v8.7.1-desktop.2',title:['年終獎金試算修正 · 封裝 2','Year-end bonus fixes · Build 2'],items:[['年終預設採本薪＋伙食津貼，依公司記住計算基準。','Use base pay plus the meal allowance by default and remember the basis per employer.'],['儲存投資快照時保留月薪制的零工時。','Preserve zero regular hours for monthly payroll when saving investment snapshots.'],['桌面版 5.0 匯出一般和加密備份時保留全勤獎金與夜班津貼。','Keep attendance and night allowances in plain and encrypted desktop backups in 5.0.']]}";
  build=replaceOnce(build,history,second+',\\n  '+note+',\\n  '+history);
  build=replaceOnce(build,"source:'releases/web/v8.7.0 +","source:'releases/web/v8.7.1 +");
  build=replaceOnce(build,'new vm.Script(startup);','startup=patchClassic871(startup);\nnew vm.Script(startup);');
  build="import {patchClassic871} from './v871/upgrade.mjs';\n"+build;
}
if(!build.includes('import {desktopBackup871}')){
  build=replaceOnce(build,'new vm.Script(runtime);','runtime=desktopBackup871(runtime);\nnew vm.Script(runtime);');
  build="import {desktopBackup871} from './v871/desktop-backup.mjs';\n"+build;
}
await writeFile(file(builder),build);
const interfaces=await read(adapter);
if(!interfaces.includes('standalone-871.mjs')){
  await writeFile(file(adapter),replaceOnce(interfaces,'standalone-870.mjs','standalone-871.mjs'));
}
