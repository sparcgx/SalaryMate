import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {entry,version} from '../../scripts/standalone-873.mjs';
import {androidRelease,androidDownload} from '../../server/android-download.mjs';

const read=async path=>readFile(new URL('../../'+path,import.meta.url));
const sha=data=>createHash('sha256').update(data).digest('hex');
const web='releases/web/v8.7.3/';
const expected='0851bbb84eb9eb1e85e5c19a0a6d59850263164079db78f00255f5dee646b47a';
test('release 8.7.3 retains the exact offline source for 8.7.1 and 8.7.2 and binds all new downloads',async()=>{
  assert.equal(version,'8.7.3');
  assert.equal(sha(await read('releases/web/v8.7.1/SalaryMate.html')),'6f4821fdaebc30dae5c3d275b282e6b720695a23da68d153382d348576f452df');
  assert.equal(sha(await read('releases/web/v8.7.2/SalaryMate.html')),'374855f064d6494754c4292eee758104141ea9a8e3ae943d1107705036086d58');
  for(const file of ['SalaryMate.html','SalaryMate_v8.7.3_offline.html'])
    assert.equal(sha(await read(web+file)),expected);
  const file=await entry({offline:true});
  assert.equal(sha(file.html),expected);
  assert.doesNotMatch(file.html,/<script defer src="\.\/pwa-\d+\.js">/);
  const hosted=await entry();
  const tag='<meta name="salarymate-build" content="8.7.3"><link rel="manifest" href="./manifest.webmanifest"><script defer src="./pwa-873.js"></script>';
  assert.equal(hosted.html.split(tag).length,2);
  assert.equal(sha(hosted.html.replace('\n'+tag,'')),expected);
  assert(hosted.html.includes('https://raw.githubusercontent.com/sparcgx/SalaryMate/stable/v4.2.0-web/versions.json'));
  const release=hosted.html.match(/var RELEASE_BASE = '([^']+)';/)[1];
  const installers=hosted.html.match(/var DESKTOP_BASE = RELEASE_BASE \+ '([^']+)';/)[1];
  assert.equal(release+installers,'https://github.com/sparcgx/SalaryMate/releases/download/v8.7.3-desktop.1/SalaryMate_v8.7.3_');
  for(const ext of ['win_x64.exe','mac_arm64.dmg'])
    assert(hosted.html.includes("href: DESKTOP_BASE + '"+ext+"'"));
});

test('Android release metadata, manifest and retained signed downloads agree',async()=>{
  const meta=JSON.parse(await read('releases/android/v8.7.3/release.json'));
  const gradle=String(await read('native-android/android/app/build.gradle'));
  assert.equal(meta.sha256,androidRelease.sha256);
  assert.equal(androidRelease.version,version);
  assert.equal(androidRelease.name,meta.file);
  assert.deepEqual(meta.parts.map(p=>p.bytes),androidRelease.parts);
  assert.equal(meta.bytes,androidRelease.parts.reduce((a,n)=>a+n,0));
  assert.match(gradle,/versionCode\s+8070301/);
  assert.equal(meta.applicationId,'com.sparcgx.salarymate');
  assert.equal(meta.versionCode,8070301);
  const guide=String(await read('releases/android/v8.7.3/index.html'));
  assert(guide.includes(meta.url)&&guide.includes(meta.github));
  for(const previous of ['v8.7.2','v8.7.1','v8.7.1-build2','v7.7.8-build2']){
    const old=JSON.parse(await read('releases/android/'+previous+'/release.json'));
    assert(guide.includes(old.url),previous);
    const response=await androidDownload(new Request(old.url,{method:'HEAD'}),()=>assert.fail('HEAD must not fetch a package'));
    assert.equal(response.status,200);
    assert.equal(response.headers.get('x-checksum-sha256'),old.sha256);
    if(previous.startsWith('v8.7.')){
      assert.equal(old.certificateSHA256,meta.certificateSHA256);
      assert(old.versionCode<meta.versionCode);
      assert(meta.inPlaceUpdateFrom.supportedVersionCodes.includes(old.versionCode));
    }
  }
});
