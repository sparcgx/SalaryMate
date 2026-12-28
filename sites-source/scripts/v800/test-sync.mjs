// Node 24, no network, no real account. Simulate R2 conditional writes with one
// shared bucket and run the actual UI modules in independent web/desktop realms.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createContext,runInContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {salaryMateVault} from './vault.mjs';

const read=f=>readFileSync(new URL(f,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const finance=read('./finance.js'),sync=read('./sync.js');
const site='https://salarymate.sparcgx2420.chatgpt.site',desktop='salarymate://app',url=site+'/api/v8/vault';
const cap=6*1024*1024;
const account={id:'acc_a',kind:'asset',name:'Coffee Fund 測試儲蓄',date:'2026-12-29',category:'存款',amount:123456.78};
const entry={id:'cash_a',kind:'expense',name:'車票',date:'2026-12-28',category:'交通',amount:1680};
const ledger=()=>({schemaVersion:15,companies:[{id:'a',name:'明月測試公司'}],records:[{id:'pay_a',year:2026,month:12,companyId:'a',baseSalary:48761.58}],sm79:{finance8:{accounts:[{...account}],entries:[{...entry}]},reminders:{backup:30}}});
const plain=v=>JSON.parse(JSON.stringify(v));
function bucket(){
 const rows=new Map();
 let revision=0;
 const store={
   async get(k){return rows.get(k)??null},
   async head(k){
     const row=rows.get(k);
     return row?{etag:row.etag,size:row.size}:null
   },
   async put(k,body,{onlyIf,httpMetadata}){
     assert.match(k,/^sync\/v8\/[a-f0-9]{64}$/);
     assert.match(httpMetadata.cacheControl,/no-store/);
     const old=rows.get(k);
     if(onlyIf instanceof Headers){
       assert.equal(onlyIf.get('If-None-Match'),'*');
       if(old)return null
     }else{
       assert.equal(typeof onlyIf.etagMatches,'string');
       if(!old||old.etag!==onlyIf.etagMatches)return null;
     }
     const row={etag:(++revision).toString(16).padStart(32,'0'),body,size:Buffer.byteLength(body)};
     rows.set(k,row);return row;
   }
 };
 const wire=[];
 async function route(origin,method,{body,auth,rev,size,mime='application/json',env={BUCKET:store},suffix=''}={}){
   const headers=new Headers({Origin:origin});
   if(method==='OPTIONS'){
     headers.set('Access-Control-Request-Method','PUT');
     headers.set('Access-Control-Request-Headers','content-type,x-sm-authorization,x-sm-revision');
   }
   if(auth)headers.set('X-SM-Authorization',auth);
   if(rev)headers.set('X-SM-Revision',rev);
   if(body!==undefined){
     headers.set('Content-Type',mime);
     if(size!==null)headers.set('Content-Length',String(size??Buffer.byteLength(body)));
   }
   const req=new Request(url+suffix,{method,body,headers});
   const r=await salaryMateVault(req,env);
   wire.push({method,status:r.status,body});
   assert.match(r.headers.get('Cache-Control'),/no-store/);
   if([desktop,site,'null'].includes(origin)){
     assert.equal(r.headers.get('Access-Control-Allow-Origin'),origin);
     assert.equal(r.headers.get('Access-Control-Allow-Credentials'),null);
     assert.match(r.headers.get('Access-Control-Expose-Headers'),/X-SM-Revision/i);
   }
   return r;
 }
 function device(origin){
   const data=new Map();
   const localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
   const c=createContext({crypto:webcrypto,TextEncoder,TextDecoder,AbortController,atob,btoa,setTimeout,clearTimeout,localStorage,
     async fetch(endpoint,options){
       assert.equal(endpoint,url);assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');
       assert.equal(options.redirect,'error');assert.equal(options.referrerPolicy,'no-referrer');
       const h=new Headers(options.headers);
       assert(!h.has('Cookie'));
       if(options.method==='PUT')assert.equal(h.get('Content-Type'),'application/json');
       return route(origin,options.method,{body:options.body,auth:h.get('X-SM-Authorization'),rev:h.get('X-SM-Revision')});
     }
   });
   c.window=c;
   runInContext(finance,c,{filename:'finance.js'});
   runInContext(sync,c,{filename:'sync.js'});
   return c.SM8Sync;
 }
 return {device,route,wire,rows};
}
test('Shipped HTML uses these client modules', {skip:!process.argv[2]},()=>{
 const shell=readFileSync(process.argv[2],'utf8').replace(/\r\n?/g,'\n').match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
 for(const source of [finance,sync])assert(shell.includes(source.trim()),'Unexpected or missing v8 client module');
});
test('Pairing, confidentiality and correct-recipient readback across desktop, website and offline file',async()=>{
 const {device,wire,rows}=bucket(),a=device(site),b=device(desktop),c=device('null');
 const code=a.newCode(),one=await a.identity(code),two=await b.identity(code),other=await c.identity(c.newCode());
 assert.notEqual(one.id,other.id);assert.equal(one.id,two.id);assert.equal(one.key.extractable,false);
 await assert.rejects(a.identity('SM8-'),/配對碼/);
 assert.equal(wire.length,0);
 const original=ledger(),packet=await a.seal(one,original);
 assert.equal(wire.length,0);
 await assert.rejects(b.unseal(other,packet),/解密/);
 const saved=await a.request(one,'PUT','new',packet);
 assert.equal(wire[0].status,204);
 const read=await b.request(two,'GET');assert.equal(read.rev,saved.rev);
 const imported=await b.unseal(two,read.packet);
 assert.deepEqual(plain(imported.data),original);
 assert.equal(await a.fingerprint(original),await b.fingerprint(imported.data));
 const third=await c.identity(code);
 assert.deepEqual(plain((await c.unseal(third,(await c.request(third,'GET')).packet)).data),original);
 await assert.rejects(c.request(other,'GET'),/找不到/);
 assert.equal(rows.size,1);
 const [row]=rows.values();
 assert.equal(row.body,wire[0].body);
 assert.deepEqual(Object.keys(JSON.parse(row.body)).sort(),['box','iv','v']);
 for(const value of [code,one.auth,original.companies[0].name,'48761.58',account.name,'123456.78','finance8','baseSalary'])assert(!row.body.includes(value),'Plaintext field exposed');
});
test('Compare-and-write, two concurrent writers, stale overwrite/delete rejection and retired code',async()=>{
 const {device,wire,rows}=bucket(),a=device(desktop),b=device(site);
 const code=a.newCode(),one=await a.identity(code),two=await b.identity(code);
 const base=ledger(),packet=await a.seal(one,base);
 const created=await a.request(one,'PUT','new',packet);
 const duplicate=await b.seal(two,base);
 await assert.rejects(b.request(two,'PUT','new',duplicate),/另一台/);
 assert.equal(wire.at(-1).status,412);
 const bGet=await b.request(two,'GET');
 const change=ledger();change.sm79.finance8.accounts[0].amount=510.55;
 const updated=await b.request(two,'PUT',bGet.rev,await b.seal(two,change));
 assert.notEqual(updated.rev,created.rev);
 for(const method of ['PUT','DELETE']){
   await assert.rejects(a.request(one,method,created.rev,method==='PUT'?packet:undefined),/另一台/);
   assert.equal(wire.at(-1).status,412)
 }
 const newest=await a.request(one,'GET');
 assert.deepEqual(plain((await a.unseal(one,newest.packet)).data),change);
 const contenders=await Promise.allSettled([a.request(one,'PUT',newest.rev,packet),b.request(two,'PUT',newest.rev,duplicate)]);
 assert.deepEqual(contenders.map(r=>r.status).sort(),['fulfilled','rejected']);
 assert.deepEqual(wire.slice(-2).map(r=>r.status).sort(),[204,412]);
 const last=await a.request(one,'GET');
 const deleted=await a.request(one,'DELETE',last.rev);
 const [marker]=rows.values();
 assert.equal(wire.at(-1).status,204);assert.equal(marker.size,0);
 assert.equal(deleted.rev,'retired-code');assert.notEqual(deleted.rev,marker.etag);
 await assert.rejects(b.request(two,'GET'),/找不到/);
 for(const rev of [created.rev,updated.rev,last.rev,deleted.rev,marker.etag,'new']){
   await assert.rejects(b.request(two,'PUT',rev,duplicate),/另一台/);
   assert.equal(wire.at(-1).status,412)
 }
 await assert.rejects(a.request(one,'DELETE',marker.etag),/另一台/);
 assert.equal(wire.at(-1).status,412);
 assert.equal([...rows.values()][0],marker);
});
test('Origin and method contract, no authorization, invalid revision and service unavailable',async()=>{
 const {device,route,rows}=bucket(),ui=device(site);
 const id=await ui.identity(ui.newCode()),auth=id.auth,body=JSON.stringify(await ui.seal(id,ledger()));
 for(const origin of [site,desktop,'null']){
   const pre=await route(origin,'OPTIONS');assert.equal(pre.status,204);
   const methods=pre.headers.get('Access-Control-Allow-Methods').split(/,\s*/);
   const headers=pre.headers.get('Access-Control-Allow-Headers').toLowerCase().split(/,\s*/);
   for(const key of ['content-type','x-sm-authorization','x-sm-revision'])assert(headers.includes(key));
   for(const verb of ['GET','DELETE','PUT']){
     assert(methods.includes(verb));
     assert.equal((await route(origin,verb)).status,401);
     assert.equal((await route(origin,verb,{auth:'short'})).status,401)
   }
 }
 for(const verb of ['OPTIONS','GET','PUT','DELETE']){
   const denied=await route('https://example.invalid',verb,{auth});
   assert.equal(denied.status,403);assert.equal(denied.headers.get('Access-Control-Allow-Origin'),null)
 }
 assert.equal((await route(site,'POST',{auth})).status,405);
 assert.equal((await route(site,'GET',{auth,suffix:'?ignored=1'})).status,400);
 assert.equal((await route(site,'GET',{auth,env:{}})).status,503);
 for(const verb of ['PUT','DELETE'])assert.equal((await route(site,verb,{auth})).status,428);
 assert.equal((await route(site,'DELETE',{auth,rev:'new'})).status,428);
 assert.equal((await route(site,'PUT',{auth,rev:'new',body,mime:'text/plain'})).status,415);
 assert.equal(rows.size,0);
});
test('Validate size, version and ledger fields before write or restore',async()=>{
 const {device,route,wire,rows}=bucket(),ui=device(site);
 const id=await ui.identity(ui.newCode()),auth=id.auth;
 const packet=await ui.seal(id,ledger()),body=JSON.stringify(packet);
 await assert.rejects(ui.seal(id,{...ledger(),note:'甲'.repeat(1400000)}),/4 MB/);
 await assert.rejects(ui.seal(id,{...ledger(),records:[{id:'r'},{id:'r'}]}),/重複/);
 await assert.rejects(ui.seal(id,{...ledger(),sm79:{finance8:{accounts:'bad'}}}),/財務/);
 await assert.rejects(ui.unseal(id,{...packet,v:7}),/版本/);
 await assert.rejects(ui.unseal(id,{...packet,box:'x'.repeat(cap+1)}),/大小/);
 assert.equal(wire.length,0);
 const put=changes=>route(site,'PUT',{rev:'new',body,auth,...changes});
 for(const size of [2,body.length+1,cap+1])assert.equal((await put({size})).status,413);
 assert.equal((await put({size:null,body:' '.repeat(cap+1)})).status,413);
 assert.equal((await put({body:' '.repeat(120)})).status,400);
 assert.equal((await put({body:JSON.stringify({...packet,v:7})})).status,400);
 assert.equal((await put({body:JSON.stringify({...packet,iv:'short'})})).status,400);
 assert.equal(rows.size,0);
 assert.equal((await put({size:null})).status,204);
 [...rows.values()][0].size=cap+1;
 await assert.rejects(ui.request(id,'GET'),/大小/);
 assert.equal(wire.at(-1).status,413)
});
test('Manual finance merge preserves local history, respects mode, and fails on invalid data',()=>{
 const api=bucket().device(site),old=ledger(),incoming=ledger();
 incoming.sm79.reminders.backup=7;
 incoming.sm79.finance8.accounts[0].amount=100;
 incoming.sm79.finance8.entries.push({...entry,id:'cash_b'});
 const merge=mode=>plain(api.mix(old,incoming,{},mode));
 const combined=merge('merge');
 assert.equal(combined.sm79.finance8.entries.length,2);
 assert.equal(combined.sm79.finance8.accounts[0].amount,100);
 assert.equal(combined.sm79.reminders.backup,30);
 assert.equal(merge('keep').sm79.finance8.accounts[0].amount,account.amount);
 assert.deepEqual(merge('replace').sm79,incoming.sm79);
 assert.deepEqual(merge('restore').sm79,incoming.sm79);
 assert.deepEqual(old,ledger());
 incoming.sm79.finance8.accounts[0].amount=-1;
 assert.throws(()=>merge('merge'),/財務/);
});

