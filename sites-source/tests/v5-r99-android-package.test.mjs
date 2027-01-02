import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';

const root=new URL('../',import.meta.url),read=name=>fs.readFileSync(new URL(name,root),'utf8');
test('Android uses its own stable package and signer, with one launcher alongside the legacy app',()=>{
 const config=JSON.parse(read('native-android/capacitor.config.json'));
 assert.equal(config.appId,'com.sparcgx.salarymate');
 assert.deepEqual(config.server,{hostname:'salarymate.sparcgx2420.chatgpt.site',androidScheme:'https'});
 const gradle=read('native-android/android/app/build.gradle');
 assert.match(gradle,/applicationId "com.sparcgx.salarymate"/);
 const version=JSON.parse(read('native-android/package.json')).version;
 assert.equal(version,'8.7.4');
 assert.match(gradle,/versionCode 8070401/);assert.ok(gradle.includes('versionName "'+version+'"'));
 const signer='258b708bf3925bd85757e675e5dfdb5991533ec6019ff12b172650c11b77cb3a';
 assert.ok(gradle.includes(signer)&&read('scripts/verify-android-apk.py').includes(signer));
 assert.ok(gradle.includes('Wrong Android release signing certificate'));
 assert.equal(config.appName,'薪伴 SalaryMate');
 const res='native-android/android/app/src/main/res/';
 assert.match(read(res+'values/strings.xml'),/name="app_name">薪伴 SalaryMate</);
 assert.match(read(res+'mipmap-anydpi-v26/sm_launcher.xml'),/<monochrome/);
 assert.match(read(res+'drawable/sm_book.xml'),/@drawable\/sm_payslip/);
 assert.equal(createHash('sha256').update(fs.readFileSync(new URL(res+'drawable-nodpi/sm_payslip.png',root))).digest('hex'),'108347bfc56fd75ea01f597495d811e648dd566c5fdbf0ff9dc0fb4a5356e4e9');
 assert.equal(JSON.parse(read('native-android/package-lock.json')).packages[''].version,version);
 const manifest=read('native-android/android/app/src/main/AndroidManifest.xml');
 assert.match(manifest,/android:allowBackup="false"/);assert.match(manifest,/android:usesCleartextTraffic="false"/);
 assert.equal((manifest.match(/android.intent.category.LAUNCHER/g)||[]).length,1);
 assert.ok(manifest.indexOf('android:name=".ComposeShellActivity"')<manifest.indexOf('android:exported="false"'));
});
test('Android assets preserve the selected release, offline source and integration order',()=>{
 const meta=JSON.parse(read('native-android/www/android-asset-manifest.json'));
 const multi=meta.source.startsWith('releases/web/');
 const version=multi?JSON.parse(read('native-android/package.json')).version:read('dist/dev/v5.0.0-dev.2/app.js').match(/const APP_VERSION = '([^']+)'/)[1];assert.equal(meta.version,version);
 const baseline=meta.source.startsWith('verified APK:')?JSON.parse(read('tests/fixtures/android-assets-r101.json')):null;
 if(baseline)assert.equal(meta.version,baseline.version);
 for(const file of meta.files){
  const bytes=fs.readFileSync(new URL('native-android/www/'+file.path,root));
  assert.equal(bytes.length,file.bytes,file.path);assert.equal(createHash('sha256').update(bytes).digest('hex'),file.sha256,file.path);
  if(multi && file.path==='offline-source.bin'){
   assert.equal(file.sha256,'cca8a6fdf6a1cc253f6680ddd6f95e068034c9c33756521e61915ab51d7a33c3');
   assert.deepEqual(bytes,fs.readFileSync(new URL(meta.source,root)));
  }
  else if(multi && file.path.startsWith('art/'))assert.equal(bytes.toString('ascii',8,12),'WEBP');
  else if(multi && /^android-(?:v[567]|legal|appearance)\.js$/.test(file.path))new vm.Script(bytes.toString('utf8'));
  else if(file.path==='android-runtime.js'||file.path==='android-mobile.js')assert.deepEqual(bytes,fs.readFileSync(new URL('scripts/lib/'+file.path,root)),file.path);
  else if(baseline){
   const original=baseline.files.find(item=>item.path===file.path);assert.ok(original,file.path);
   assert.equal(file.sha256,original.sha256,file.path);assert.equal(file.bytes,original.bytes,file.path);
  }
  else if(file.path==='android-legacy-backup.js')assert.deepEqual(bytes,fs.readFileSync(new URL('scripts/lib/'+file.path,root)),file.path);
  else if(file.path!=='index.html')assert.deepEqual(bytes,fs.readFileSync(new URL('dist/dev/v5.0.0-dev.2/'+file.path,root)),file.path);
 }
 const html=read('native-android/www/index.html');
 if(multi){
  assert.equal(meta.source,'releases/web/v'+version+'/SalaryMate.html');
  assert.equal(meta.files.filter(f=>f.path.startsWith('art/')).length,21);
  assert.ok(html.includes("var SHELL_VERSION = '"+version+"';"));
  assert.ok(html.indexOf('android-legacy-backup.js')<html.indexOf('android-mobile.js'));
  assert.ok(html.indexOf('android-mobile.js')<html.indexOf('id="smx-shell"'));
  const policy=html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.doesNotMatch(policy,/script-src [^;]*unsafe-inline/);
  assert.doesNotMatch(html, /id="smx-ui-v[567]"|<script src="\.\/android-v[567]\.js"/);
  assert.ok(Buffer.byteLength(html) < 1100000);
  assert.ok(html.includes('src="./android-appearance.js"'));
  const context = {};
  vm.runInNewContext(read('native-android/www/android-appearance.js'), context);
  assert.equal(Object.keys(context.SalaryMateAndroidLooks.examples).length, 10);
  assert.match(context.SalaryMateAndroidLooks.css,/\.g87-grid/);
  assert.ok(html.includes('ORDER.includes(current)'));
  assert.ok(html.includes('Android v8.7.4'));
  assert.ok(html.includes('從舊版匯入備份') && html.includes('薪伴 SalaryMate'));
  assert.ok(html.includes('請保留舊 App'));
  assert.ok(!html.includes('直接覆蓋安裝'));
  assert.match(read('native-android/www/android-mobile.js'),/sm_android_import_once/);
  assert.match(read('native-android/www/android-legal.js'),/window.SalaryMateLegal/);
  for(const code of ['7','6','5']){
   const script=read('native-android/www/android-v'+code+'.js');
   const ui=JSON.parse(script.match(/^document\.write\((.+)\);\n$/s)[1]);
   if(code==='5') {
    assert.ok(ui.includes("new URL('./android-legal.js',document.baseURI)"));
    assert.doesNotMatch(ui,/window.SalaryMateLegal = Object.freeze/);
   }
   assert.match(ui,/salarymate_v5_full_state/);
   assert.match(ui,/SCHEMA_VERSION = 15/);
   if(code==='5')assert.match(ui,/id="jsonImport" type="file" accept="application\/json,application\/octet-stream,\.json,\.salarymate"/);
   else{
    assert.match(ui,/SalaryMateMobile\.saveFile/);
    assert.match(ui,/SalaryMateMobile\.reviewImport/);
    assert.doesNotMatch(ui,/showToast\('已匯出薪資 CSV/);
   }
   for(const [,body] of ui.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)){
    new vm.Script(body);
    assert.ok(policy.includes("'sha256-"+createHash('sha256').update(body).digest('base64')+"'"));
   }
  }
 }else{
 for(const file of ['styles-core.css','styles.css','ornate-flight.js','startup.js','legal-data.js','release-history.js','art/jingyu-flight-r70.png'])assert.ok(meta.files.some(item=>item.path===file));
 assert.match(html,/data-startup-style/);assert.match(html,/data-style-core media="print"/);
 assert.match(html,/<input id="jsonImport" type="file" accept="application\/json,application\/octet-stream,\.json,\.salarymate"/);
 assert.ok(html.indexOf('android-legacy-backup.js')<html.indexOf('legal-data.js'));
 assert.ok(html.indexOf('legal-data.js')<html.indexOf('startup.js?v='));
 }
 assert.ok(html.indexOf('android-runtime.js')<html.indexOf('android-legacy-backup.js'));
 assert.match(html,/frame-src 'none'/);assert.match(html,/object-src 'none'/);
 for(const file of meta.files.filter(item=>item.path.endsWith('.js')))new vm.Script(read('native-android/www/'+file.path),{filename:file.path});
});
