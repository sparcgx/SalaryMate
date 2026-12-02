import test from 'node:test';
import assert from 'node:assert/strict';
import {createReferenceApi} from '../server/reference-api.mjs';

const date = '2025-10-01';
const request = () => new Request('https://test.invalid/api/reference/fx?date='+date+'&base=USD&quote=TWD');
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
