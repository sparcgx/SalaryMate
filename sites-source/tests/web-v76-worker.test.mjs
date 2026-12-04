import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildWebRelease} from '../scripts/build-web-v76.mjs';
import worker from '../dist/server/index.js';

const base='https://salarymate.test/dev/v5.0.0-dev.2/';
const request=(path,method='GET')=>worker.fetch(new Request(new URL(path,base),{method}));
const web=await buildWebRelease();

test('Worker serves the exact Pages bytes for the entry, views, scripts, service worker and manifest',async()=>{
  for(const [file,expected] of web.files) {
    const response=await request(file);
    assert.equal(response.status,200,file);
    assert.equal(await response.text(),expected,file);
    assert.equal(response.headers.get('content-security-policy'),web.policy);
    if(file.startsWith(web.folder)) assert.match(response.headers.get('cache-control'),/immutable/);
  }
  const head=await request('index.html','HEAD');
  assert.equal(head.status,200);assert.equal(await head.text(),'');
});

test('Worker retains artwork bytes, original redirect, API health and historical FX',async()=>{
  const name=web.assets[0].file;
  const art=await request('art/'+name);
  assert.deepEqual(Buffer.from(await art.arrayBuffer()),await readFile(new URL('../dist/dev/v5.0.0-dev.2/art/'+name,import.meta.url)));
  const home=await request('/');assert.equal(home.status,302);assert.equal(home.headers.get('location'),base);
  assert.equal((await (await request('/api/health')).json()).version,web.version);
  const fx=await request('/api/reference/fx?date=2022-05-06&base=USD&quote=TWD');
  assert.equal(fx.status,200);assert.ok((await fx.json()).rate>0);
});
