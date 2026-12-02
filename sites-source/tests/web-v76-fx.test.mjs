import test from 'node:test';
import assert from 'node:assert/strict';
import {createReferenceApi} from '../server/reference-api.mjs';
import {createFxSnapshot} from '../server/fx-snapshot.mjs';
import {readFile} from 'node:fs/promises';

const date = '2025-10-01';
const request = () => new Request('https://test.invalid/api/reference/fx?date='+date+'&base=USD&quote=TWD');
test('historical FX from verified USD observations, cross rates and absent dates',async()=>{
  const observations=JSON.parse(await readFile(new URL('../server/fx-observations.json',import.meta.url),'utf8'));
  const lookup=createFxSnapshot(observations);
  assert.equal(lookup('2026-10-01','USD','TWD').rate,31.919);
  const cross=lookup('2026-10-01','EUR','TWD');
  assert.equal(cross.rate,31.919/0.88301);
  assert.equal(cross.date,'2026-10-01');
  assert.equal(lookup('1990-01-01','USD','TWD'),null);
  assert.equal(lookup('2027-01-01','USD','TWD'),null);
  const handler=createReferenceApi({snapshot:lookup,fetcher:()=>{throw Error('network disabled')}});
  const quote=await (await handler(request())).json();
  assert.equal(quote.requestedDate,date);
  assert.ok(quote.rate>0);
});
test('uses a verified historical quote and caches the dated archive when the primary source fails', async()=>{
  const urls = [];
  const handler = createReferenceApi({fetcher:async url=>{
    urls.push(url);
    return urls.length===1 ? new Response('',{status:502}) : Response.json({date,usd:{twd:31}});
  }});
  for(let i=0;i<2;i++){
    const quote = await (await handler(request())).json();
    assert.equal(quote.rate,31);
    assert.equal(quote.requestedDate,date);
    assert.match(quote.source,/dated archive/);
  }
  assert.equal(urls.length,2);
  assert.ok(urls[1].includes('@'+date+'/'));
});
test('rejects mismatched dates and unavailable values from the archive', async()=>{
  for(const invalid of [{date:'2025-10-02',usd:{twd:31}},{date,usd:{twd:0}}]){
    const handler=createReferenceApi({fetcher:async url=>url.includes('frankfurter')?Response.error():Response.json(invalid)});
    assert.equal((await handler(request())).status,502);
  }
});
