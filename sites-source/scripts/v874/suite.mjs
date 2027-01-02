// Reuse the v8.7.3 scenarios and fixtures with the v8.7.4 build identity.
// Do not modify the previous release's tracked sources, thresholds or cases.
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
const base=new URL('../../tests/v873/',import.meta.url),dest=new URL('../.qa-v874/',base);
await mkdir(dest,{recursive:true});
for(const name of await readdir(base)){
  if(!/\.[mc]js$/.test(name)||['release.test.mjs','benchmark.mjs'].includes(name))continue;
  const src=await readFile(new URL(name,base),'utf8');
  let suite=src.replaceAll('8.7.3','8.7.4').replaceAll('v873-results','v874-results');
  if(name==='electron.cjs'){
    const previous=String.raw`assert.match(updateTitle,/8\.7\.3/);`;
    if(!suite.includes(previous))throw Error('Check the installed version assertion in the Electron suite');
    suite=suite.replace(previous,String.raw`assert.match(updateTitle,/\bv8\.7\.4-desktop\.2\b/);`);
  }
  await writeFile(new URL(name,dest),suite);
}
