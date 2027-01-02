import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {additionalEstimates874} from '../../scripts/v874/legacy-year.mjs';

const base={companyId:'a',year:2025,months:3.25,baseMode:'fixed',detail:{rate:5,items:[1,3]}};
const classic={id:'classic-b',year:2025,companyId:'b',customBase:47600};
const reverse={detail:{items:[1,3],rate:5},baseMode:'fixed',year:2025,months:3.25,companyId:'a'};
const changes=[{...base,companyId:'b'},{...base,year:2026},{...base,months:4},
  {...base,detail:{rate:5,items:[3,1]}},{...base,future:{note:'legacy'}},{...base,id:'a-1'}];
test('a local and incoming legacy estimate with the same fields is not appended again',()=>{
  assert.deepEqual(additionalEstimates874([base],[reverse]),[]);
  assert.deepEqual(additionalEstimates874([base],[base,classic,...changes]),[classic,...changes]);
});
test('prior multiplicities and conflicting estimates survive repeated imports',()=>{
  const initial=structuredClone([base,base,changes[2]]),incoming=[reverse,base,base,changes[1]];
  const once=[...initial,...additionalEstimates874(initial,incoming)];
  assert.deepEqual(once,[base,base,changes[2],base,changes[1]]);
  assert.deepEqual(additionalEstimates874(once,incoming),[]);
  assert.deepEqual(initial,[base,base,changes[2]]);
  assert.deepEqual(incoming,[reverse,base,base,changes[1]]);
});
test('only complete legacy identities are eligible, preserving incomplete and identified records',()=>{
  const other=[null,{}, {year:2026}, {companyId:'a'}, {id:0}, classic];
  assert.deepEqual(additionalEstimates874(other,other),other);
});
test('the actual released import adapter separates ID matching, hidden legacy rows and unrelated transactions',async()=>{
  const html=await readFile(new URL('../../releases/web/v8.7.4/SalaryMate.html',import.meta.url),'utf8');
  const shell=html.match(/<script id="smx-shell">([\s\S]+?)<\/script>/)[1];
  const start=shell.indexOf('function additionalEstimates874(');
  const end=shell.indexOf('var pendingImport =',start);
  assert.ok(start>0&&end>start);
  const input={yearEndEstimates:[reverse,{...classic,customBase:51000},changes[2]],
     records:[{id:'salary',amount:123}],stockPortfolio:{assets:[],transactions:[{id:'x2',quantity:1}]}};
  const prior={yearEndEstimates:[base,classic],records:[{id:'salary',amount:100}],
    stockPortfolio:{assets:[],transactions:[{id:'x1',quantity:3}]}};
  const helper='const isObj=o=>o&&typeof o==="object"&&!Array.isArray(o),hasId=o=>isObj(o)&&o.id!=null&&o.id!=="",clone=o=>JSON.parse(JSON.stringify(o)),arr=a=>Array.isArray(a)?a:[];';
  for(const current of ['v5','v6','v7']){
    const merged=JSON.parse(runInNewContext(helper+shell.slice(start,end)+';JSON.stringify(unionById(prior,input))',{current,prior,input},{timeout:1500}));
    assert.deepEqual(merged.yearEndEstimates,[base,input.yearEndEstimates[1],...(current==='v5'?[]:[reverse]),changes[2]]);
    assert.deepEqual(merged.records,input.records);
    assert.deepEqual(merged.stockPortfolio.transactions,[...prior.stockPortfolio.transactions,...input.stockPortfolio.transactions]);
  }
  assert.equal(prior.yearEndEstimates.length,2);
  assert.equal(input.yearEndEstimates.length,3);
});
