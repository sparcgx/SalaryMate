// The Windows job ships the single cross-platform .smupdate. ARM64 gzip
// can choose a different deflate stream. Pin every uncompressed byte on
// both hosts and the actual downloadable gzip stream on Windows.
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
assert.equal(stats.raw,'fdfacde837d4ff670109113707b3f1328a7999094adf58548438115d99b972ea');
assert.equal(manifest.contentHash,'a80c86a4d128c65b2702a30272ce9730ece2a52dbb220e949d49e581c16a3851');
assert.equal(base,null);
assert.equal(manifest.tag,'v8.7.4-desktop.1');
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
if(process.platform==='win32')assert.equal(stats.gzip,'2aa7d740dabaac51f162651a9f4764124bd11e28c9e310e4b6909a880d4b9378');
