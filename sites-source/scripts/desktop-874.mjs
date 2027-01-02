// Align native classic quotes with the embedded 5.0 page in a clean build tree.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {once} from './v874/upgrade.mjs';
import {version} from './standalone-874.mjs';
const file=name=>new URL('../'+name,import.meta.url);
const read=name=>readFile(file(name),'utf8');
const builder='scripts/build-desktop-assets.mjs';
const adapter='native-desktop/scripts/build-interfaces.mjs';
if(!(await read(builder)).includes('import {patchDesktop873}')){
  const expected=process.env.SM_OFFLINE_SHA256;
  delete process.env.SM_OFFLINE_SHA256;
  try{await import('./desktop-873.mjs')}
  finally{if(expected!==undefined)process.env.SM_OFFLINE_SHA256=expected}
}
await import('./v874/build.mjs');
for(const name of ['native-desktop/package.json','native-desktop/package-lock.json']){
  const pkg=JSON.parse(await read(name));
  assert.ok(['8.7.3',version].includes(pkg.version));
  pkg.version=version;
  if(pkg.packages)pkg.packages[''].version=version;
  if(pkg.build){
    pkg.desktopRelease=1;
    pkg.build.buildVersion='8740001';
    pkg.build.dmg.title='SalaryMate v'+version;
    pkg.description='SalaryMate v'+version+' 個人薪資與投資管理';
  }
  await writeFile(file(name),JSON.stringify(pkg,null,2)+'\n');
}
let build=await read(builder);
if(!build.includes('import {patchDesktop874}')){
  build=once(build,"source:'releases/web/v8.7.3 +","source:'releases/web/v8.7.4 +");
  build=once(build,'new vm.Script(startup);','startup=patchDesktop874(startup);\nnew vm.Script(startup);');
  build=once(build,'const apiFiles=',`const service874=path.join(stage,'stocks-integrations.js');
const quotes874=classicMarket874(await fs.readFile(service874,'utf8'));
new vm.Script(quotes874);await fs.writeFile(service874,quotes874);
const apiFiles=`);
  await writeFile(file(builder),"import {patchDesktop874} from './v874/upgrade.mjs';\nimport {classicMarket874} from './v874/adapt.mjs';\n"+build);
}
const interfaces=await read(adapter);
if(!interfaces.includes('standalone-874.mjs'))await writeFile(file(adapter),once(interfaces,'standalone-873.mjs','standalone-874.mjs'));
const packer='native-desktop/scripts/build-content-update.cjs';
const packaging=await read(packer);
if(!packaging.includes('v874/release-gzip.cjs')){
  await writeFile(file(packer),once(packaging,'async function write(name,bytes,extra){',
    "async function write(name,bytes,extra){require('../../scripts/v874/release-gzip.cjs')(bytes);"));
}
