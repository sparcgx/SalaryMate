import test from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync,gzipSync} from 'node:zlib';
import releaseGzip from '../../scripts/v874/release-gzip.cjs';
test('the nested offline file and the whole desktop package match across build OS identifiers',()=>{
  const input=Buffer.from('SalaryMate v8.7.4 台股與美股行情');
  const encode=(data,os)=>{const bytes=gzipSync(data,{level:9});bytes[9]=os;return bytes};
  const expected=encode(encode(input,10),10);
  for(const id of [3,10,19,255]){
    const inner=releaseGzip(encode(input,id));
    const outer=releaseGzip(encode(inner,id));
    assert.deepEqual(outer,expected);
    assert.deepEqual(gunzipSync(gunzipSync(outer)),input);
  }
  assert.throws(()=>releaseGzip(Buffer.from('invalid')));
  const withExtra=encode(input,19);withExtra[3]=2;
  assert.throws(()=>releaseGzip(withExtra));
});
