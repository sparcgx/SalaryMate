// Require the exact same artifact, including both gzip headers, on every host.
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const sha=b=>createHash('sha256').update(b).digest('hex');
const path=new URL('../../native-desktop/release/SalaryMate_v8.7.4_content',import.meta.url);
const bytes=await readFile(new URL(path.href+'.smupdate'));
const metadata=JSON.parse(await readFile(new URL(path.href+'.json'),'utf8'));
const raw=gunzipSync(bytes,{maxOutputLength:64*1024*1024});
const {manifest,entries,base}=JSON.parse(raw.toString('utf8'));
const stats={host:process.platform,arch:process.arch,zlib:process.versions.zlib,
 gzip:sha(bytes),gzipBytes:bytes.length,raw:sha(raw),rawBytes:raw.length,files:entries.length,contentHash:manifest.contentHash};
console.log(JSON.stringify(stats));
assert.equal(stats.raw,'0f5111e62102d879342815845172b20fcc9c90fa5af1f7e4514aa6d3f5dd0766');
assert.equal(manifest.contentHash,'0c4be45d2aac336ad6d4914e0e8dba501005776b2a1912df90f7739afdd550dc');
assert.equal(base,null);
assert.equal(manifest.tag,'v8.7.4-desktop.2');
assert.equal(metadata.contentHash,manifest.contentHash);
assert.equal(metadata.runtimeId,manifest.runtimeId);
assert.deepEqual(metadata.packages,[{name:'SalaryMate_v8.7.4_content.smupdate',size:bytes.length,sha256:stats.gzip,kind:'full'}]);
assert.equal(entries.length,75);
assert.equal(manifest.files.length,entries.length);
for(const file of manifest.files){
  const entry=entries.find(v=>v.path===file.path);
  const data=Buffer.from(entry.data,'base64');
  assert.equal(data.length,file.bytes,file.path);
  assert.equal(sha(data),file.sha256,file.path);
  const disk=await readFile(new URL('../'+file.path,path));
  assert.ok(data.equals(disk),file.path);
}
assert.equal(stats.gzip,'67415cba99c06a66740b41e45cca6c16191827463bd32a0815adaa3b9eda1a52');
