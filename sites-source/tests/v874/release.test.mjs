import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {entry,version} from '../../scripts/standalone-874.mjs';
import {androidRelease,androidDownload} from '../../server/android-download.mjs';

const read=async path=>readFile(new URL('../../'+path,import.meta.url));
const sha=data=>createHash('sha256').update(data).digest('hex');
const web='releases/web/v8.7.4/';
const expected='b3dcfeffd9ac714d653c654005c95627ebdee0ba21a886677dee5f02b8f866d1';
test('release 8.7.4 retains the exact offline source for 8.7.1 through 8.7.3 and binds all new downloads',async()=>{
  assert.equal(version,'8.7.4');
  assert.equal(sha(await read('releases/web/v8.7.1/SalaryMate.html')),'6f4821fdaebc30dae5c3d275b282e6b720695a23da68d153382d348576f452df');
  assert.equal(sha(await read('releases/web/v8.7.2/SalaryMate.html')),'374855f064d6494754c4292eee758104141ea9a8e3ae943d1107705036086d58');
  assert.equal(sha(await read('releases/web/v8.7.3/SalaryMate.html')),'0851bbb84eb9eb1e85e5c19a0a6d59850263164079db78f00255f5dee646b47a');
  for(const file of ['SalaryMate.html','SalaryMate_v8.7.4_offline.html'])
    assert.equal(sha(await read(web+file)),expected);
  const file=await entry({offline:true});
  assert.equal(sha(file.html),expected);
  assert.doesNotMatch(file.html,/<script defer src="\.\/pwa-\d+\.js">/);
  const hosted=await entry();
  const tag='<meta name="salarymate-build" content="8.7.4"><link rel="manifest" href="./manifest.webmanifest"><script defer src="./pwa-874.js"></script>';
  assert.equal(hosted.html.split(tag).length,2);
  assert.equal(sha(hosted.html.replace('\n'+tag,'')),expected);
  assert(hosted.html.includes('https://raw.githubusercontent.com/sparcgx/SalaryMate/stable/v4.2.0-web/versions.json'));
  const release=hosted.html.match(/var RELEASE_BASE = '([^']+)';/)[1];
  const installers=hosted.html.match(/var DESKTOP_BASE = RELEASE_BASE \+ '([^']+)';/)[1];
  assert.equal(release+installers,'https://github.com/sparcgx/SalaryMate/releases/download/v8.7.4-desktop.2/SalaryMate_v8.7.4_');
  for(const ext of ['win_x64.exe','mac_arm64.dmg'])
    assert(hosted.html.includes("href: DESKTOP_BASE + '"+ext+"'"));
});

test('Android release metadata, manifest and retained signed downloads agree',async()=>{
  const meta=JSON.parse(await read('releases/android/v8.7.4-build2/release.json'));
  const gradle=String(await read('native-android/android/app/build.gradle'));
  assert.equal(meta.sha256,'fa47bb10a9b37f255f392c60fc6a60d6cb805d4d7113dd23307291a66305f172');
  assert.equal(meta.sha256,androidRelease.sha256);
  assert.deepEqual(meta.inPlaceUpdateFrom.supportedVersionCodes,[8070101,8070102,8070201,8070301,8070401]);
  assert.equal(meta.certificateSHA256,'258b708bf3925bd85757e675e5dfdb5991533ec6019ff12b172650c11b77cb3a');
  assert.equal(androidRelease.version,version);
  assert.equal(androidRelease.name,meta.file);
  assert.deepEqual(meta.parts.map(p=>p.bytes),androidRelease.parts);
  assert.equal(meta.bytes,androidRelease.parts.reduce((a,n)=>a+n,0));
  assert.match(gradle,/versionCode\s+8070402/);
  assert.equal(meta.applicationId,'com.sparcgx.salarymate');
  assert.equal(meta.versionCode,8070402);
  const guide=String(await read('releases/android/v8.7.4-build2/index.html'));
  assert(guide.includes(meta.url)&&guide.includes(meta.github));
  for(const previous of ['v8.7.4','v8.7.3','v8.7.1','v8.7.1-build2','v7.7.8-build2']){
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
