// Apply the shared signals controller to the native classic adapter in a clean build tree.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {once} from './v873/upgrade.mjs';
import {version} from './standalone-873.mjs';
const file=name=>new URL('../'+name,import.meta.url);
const read=name=>readFile(file(name),'utf8');
const builder='scripts/build-desktop-assets.mjs';
const adapter='native-desktop/scripts/build-interfaces.mjs';
if(!(await read(builder)).includes('import {patchDesktop872}')){
  const expected=process.env.SM_OFFLINE_SHA256;
  delete process.env.SM_OFFLINE_SHA256;
  try{await import('./desktop-872.mjs')}
  finally{if(expected!==undefined)process.env.SM_OFFLINE_SHA256=expected}
}
await import('./v873/build.mjs');
for(const name of ['native-desktop/package.json','native-desktop/package-lock.json']){
  const pkg=JSON.parse(await read(name));
  assert.ok(['8.7.2',version].includes(pkg.version));
  pkg.version=version;
  if(pkg.packages)pkg.packages[''].version=version;
  if(pkg.build){
    pkg.desktopRelease=1;
    pkg.build.buildVersion='8730001';
    pkg.build.dmg.title='SalaryMate v'+version;
    pkg.description='SalaryMate v'+version+' 個人薪資與投資管理';
  }
  await writeFile(file(name),JSON.stringify(pkg,null,2)+'\n');
}
let build=await read(builder);
if(!build.includes('import {patchDesktop873}')){
  build=once(build,"source:'releases/web/v8.7.2 +","source:'releases/web/v8.7.3 +");
  build=once(build,'new vm.Script(startup);','startup=patchDesktop873(startup);\nnew vm.Script(startup);');
  await writeFile(file(builder),"import {patchDesktop873} from './v873/upgrade.mjs';\n"+build);
}
const interfaces=await read(adapter);
if(!interfaces.includes('standalone-873.mjs'))await writeFile(file(adapter),once(interfaces,'standalone-872.mjs','standalone-873.mjs'));
