// Use the already released desktop/offline asset without modifying desktop sources.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const name='SalaryMate_v8.7.2_offline.html';
const target=fileURLToPath(new URL('../releases/web/v8.7.2/SalaryMate.html',import.meta.url));
const expected='374855f064d6494754c4292eee758104141ea9a8e3ae943d1107705036086d58';
const sha=data=>createHash('sha256').update(data).digest('hex');
const source=process.argv[2]?resolve(process.argv[2]):target;
let input;
try { input=await readFile(source); }
catch(error) {
  if(error.code!=='ENOENT')throw error;
  throw Error('Pass a local copy of the v8.7.2 offline release, '+name);
}
if(sha(input)!==expected)throw Error('Offline asset is different from the tested v8.7.2 release. No files were changed.');
await mkdir(new URL('../releases/web/v8.7.2/',import.meta.url),{recursive:true});
try{await writeFile(target,input,{flag:'wx'});}
catch(error){
  if(error.code!=='EEXIST')throw error;
  if(sha(await readFile(target))!==expected)throw Error('Existing Android input is different. Refusing to overwrite it.');
}
console.log(JSON.stringify({version:'8.7.2',file:name,sha256:expected,bytes:input.length}));
