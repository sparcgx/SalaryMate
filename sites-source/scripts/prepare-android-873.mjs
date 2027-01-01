// Use the already released desktop/offline asset without modifying desktop sources.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const name='SalaryMate_v8.7.3_offline.html';
const target=fileURLToPath(new URL('../releases/web/v8.7.3/SalaryMate.html',import.meta.url));
const expected='0851bbb84eb9eb1e85e5c19a0a6d59850263164079db78f00255f5dee646b47a';
const sha=data=>createHash('sha256').update(data).digest('hex');
const source=process.argv[2]?resolve(process.argv[2]):target;
let input;
try { input=await readFile(source); }
catch(error) {
  if(error.code!=='ENOENT')throw error;
  throw Error('Pass a local copy of the v8.7.3 offline release, '+name);
}
if(sha(input)!==expected)throw Error('Offline asset is different from the tested v8.7.3 release. No files were changed.');
await mkdir(new URL('../releases/web/v8.7.3/',import.meta.url),{recursive:true});
try{await writeFile(target,input,{flag:'wx'});}
catch(error){
  if(error.code!=='EEXIST')throw error;
  if(sha(await readFile(target))!==expected)throw Error('Existing Android input is different. Refusing to overwrite it.');
}
console.log(JSON.stringify({version:'8.7.3',file:name,sha256:expected,bytes:input.length}));
