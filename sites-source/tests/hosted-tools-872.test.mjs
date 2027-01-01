import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {hostedToolsPolicy,versionUrl} from '../server/hosted-tools.mjs';
import {salaryMateCsp} from '../server/security-policy.mjs';

test('the version feed can be read by the hosted app but is never a script source',async()=>{
  const options={marketOrigin:'https://salarymate.sparcgx2420.chatgpt.site',scriptHashes:["'sha256-a'"]};
  const policy=hostedToolsPolicy(options);
  const old=salaryMateCsp({...options,webV76:true});
  const connect=policy.split('; ').find(s=>s.startsWith('connect-src '));
  assert.equal(policy.replace(' '+versionUrl,''),old);
  assert.equal(new URL(versionUrl).pathname,'/sparcgx/SalaryMate/stable/v4.2.0-web/versions.json');
  assert(connect.split(' ').includes(versionUrl));
  assert(!connect.split(' ').includes(new URL(versionUrl).origin));
  assert(!policy.split('; ').find(s=>s.startsWith('script-src ')).includes(new URL(versionUrl).hostname));
  assert(!salaryMateCsp({...options,portable:true}).includes(versionUrl));
  const update=await readFile(new URL('../scripts/v872/updates.js',import.meta.url),'utf8');
  assert(update.includes("root.fetch('"+versionUrl+"'"));
});
