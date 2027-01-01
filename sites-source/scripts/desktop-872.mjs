// Run in a clean build tree. Derive each release from its pinned predecessor.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {once} from './v872/upgrade.mjs';
import {version} from './standalone-872.mjs';
const file=name=>new URL('../'+name,import.meta.url);
const read=name=>readFile(file(name),'utf8');
const builder='scripts/build-desktop-assets.mjs';
const adapter='native-desktop/scripts/build-interfaces.mjs';
if (!(await read(builder)).includes('import {patchClassic871}')) {
  const expected=process.env.SM_OFFLINE_SHA256;
  delete process.env.SM_OFFLINE_SHA256;
  try {await import('./desktop-871.mjs');}
  finally {if (expected!==undefined) process.env.SM_OFFLINE_SHA256=expected;}
}
await import('./v872/build.mjs');
for (const name of ['native-desktop/package.json','native-desktop/package-lock.json']) {
  const pkg=JSON.parse(await read(name));
  assert.ok(['8.7.1',version].includes(pkg.version));
  pkg.version=version;
  if (pkg.packages) pkg.packages[''].version=version;
  if (pkg.build) {
    pkg.desktopRelease=1;
    pkg.build.buildVersion='8720001';
    pkg.build.dmg.title='SalaryMate v'+version;
    pkg.description='SalaryMate v'+version+' 個人薪資與投資管理';
  }
  await writeFile(file(name),JSON.stringify(pkg,null,2)+'\n');
}
let build=await read(builder);
if (!build.includes('import {patchDesktop872}')) {
  build=once(build,"source:'releases/web/v8.7.1 +","source:'releases/web/v8.7.2 +");
  build=once(build,'new vm.Script(startup);','startup=patchDesktop872(startup);\nnew vm.Script(startup);');
  build=once(build,"path.join(native,'renderer/features.js')","new URL('./v872/desktop-features.js',import.meta.url)");
  build="import {patchDesktop872} from './v872/upgrade.mjs';\n"+build;
  await writeFile(file(builder),build);
}
const interfaces=await read(adapter);
if (!interfaces.includes('standalone-872.mjs')) {
  await writeFile(file(adapter),once(interfaces,'standalone-871.mjs','standalone-872.mjs'));
}
