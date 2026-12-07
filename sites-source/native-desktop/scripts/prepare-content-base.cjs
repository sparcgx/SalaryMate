'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {RELEASES,releaseInfo,compare,downloadVerified}=require('../src/updates.cjs');
const {decodePackage}=require('../src/content-updates.cjs');
async function main(){
 const root=path.resolve(__dirname,'..'),pkg=require('../package.json'),tag='v'+pkg.version+'-desktop.'+pkg.desktopRelease;
 const headers={'Accept':'application/vnd.github+json','User-Agent':'SalaryMate-Content-Builder'};
 if(process.env.GITHUB_TOKEN)headers.Authorization='Bearer '+process.env.GITHUB_TOKEN;
 const response=await fetch(RELEASES,{headers,redirect:'error',signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error('Unable to verify previous published package: '+response.status);
 const releases=await response.json();
 const candidates=releases.map(r=>releaseInfo(r,'win32','x64')).filter(r=>r?.contentManifest&&compare(r.tag,tag)<0).sort((a,b)=>compare(b.tag,a.tag));
 const requested=[...new Set(process.argv.slice(2))];
 const selected=requested.length?requested.map(tag=>{
  const found=candidates.find(candidate=>candidate.tag===tag);
  if(!found)throw Error('Unavailable published baseline '+tag);
  return found;
 }):candidates.slice(0,1);
 if(!selected.length){console.log('First content-package release: full content only.');return;}
 const directory=process.env.SALARYMATE_CONTENT_BASE_DIR;
 if(selected.length>1&&!directory)throw Error('Multiple baselines require SALARYMATE_CONTENT_BASE_DIR');
 if(directory)await fs.mkdir(directory,{recursive:true});
 for(const candidate of selected){
  const asset=candidate.contentAssets.find(a=>a.name==='SalaryMate_v'+candidate.version+'_content.smupdate');
  if(!asset)throw Error('Missing full content baseline '+candidate.tag);
  const file=directory?path.join(directory,candidate.tag+'.smupdate'):path.join(root,'.content-base.smupdate');
  await downloadVerified(asset,file);
  const base=decodePackage(await fs.readFile(file));
  if(base.base||base.manifest.tag!==candidate.tag)throw Error('Invalid baseline '+candidate.tag);
  console.log(JSON.stringify({baseline:candidate.tag,size:asset.size,sha256:asset.sha256}));
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
