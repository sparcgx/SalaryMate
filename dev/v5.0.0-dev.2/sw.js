const CACHE='salarymate-v5-full-7.6.1-167d43377844';
const BASE=new URL('./',self.location.href);
const SCENE_CACHE='salarymate-v5-backgrounds-r79';
const SCENES=new Map(['canyon','forest','harbor','aurora','sky','macaron'].map(id=>[id,new URL(`./art/background-${id}-r79.webp`,BASE).href]));
for(const id of ['cafe','fuji','desert','ocean'])SCENES.set('autumn-'+id,new URL(`./art/background-autumn-${id}-r91.webp`,BASE).href);
const SCENE_URLS=new Set(SCENES.values());
// Named art survives app releases. No mascot art belongs to mandatory install.
const ART_CACHE='salarymate-v5-art-v1';
const ART_FILES=['jingyu-hd2d-r74.png','jingyu-flight-r70.png',...['a','b','c','d'].map(id=>`jingyu-flight-r73-${id}.png`),'jingyu-cast-r76.png',...['blade','tornado'].map(id=>`jingyu-wind-${id}-r75.png`),...['bullet','spear','vortex'].map(id=>`jingyu-wind-${id}-r78.png`)];
const ART_URLS=new Set(ART_FILES.map(file=>new URL('./art/'+file,BASE).href));
const resourceRequests=new Map();
async function cacheFirst(cacheName,url,legacy=false){
  const key=cacheName+':'+url;
  if(resourceRequests.has(key))return (await resourceRequests.get(key)).clone();
  const pending=(async()=>{
    let cache,cached;
    try{cache=await caches.open(cacheName);cached=await cache.match(url);}catch{}
    if(!cached&&legacy)try{cached=await caches.match(url);if(cached&&cache)await cache.put(url,cached.clone());}catch{}
    if(cached)return cached;
    const response=await fetch(url);
    if(response.ok&&cache)try{await cache.put(url,response.clone());}catch{}
    return response;
  })();
  resourceRequests.set(key,pending);
  try{return (await pending).clone();}finally{if(resourceRequests.get(key)===pending)resourceRequests.delete(key);}
}
self.addEventListener('message',event=>{
  if(event.data?.type==='salarymate:cache-style-pack'){
    if(!event.source?.url||!['pixel-luxe','macaron-luxe','autumn','doodle','cream','dusk','pencil','studio'].includes(event.data.style))return;
    const source=new URL(event.source.url);if(source.origin!==BASE.origin||!source.pathname.startsWith(BASE.pathname))return;
    event.waitUntil(Promise.all(STYLE_PACKS.slice(0,event.data.style==='pixel-luxe'?2:1).map(path=>cacheFirst(CACHE,new URL(path,BASE).href))).catch(()=>{}));return;
  }
  const legal=event.data?.type==='salarymate:cache-legal';
  if(!event.source?.url||!legal&&(event.data?.type!=='salarymate:cache-background'||!SCENES.has(event.data.scene)))return;
  const source=new URL(event.source.url);
  if(source.origin!==BASE.origin||!source.pathname.startsWith(BASE.pathname))return;
  event.waitUntil((legal?cacheFirst(CACHE,new URL(OPTIONAL[0],BASE).href):cacheFirst(SCENE_CACHE,SCENES.get(event.data.scene))).catch(()=>{}));
});
const LOCALES=[];
const STOCKS=[];
const SHELL=["./","./index.html","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./v7.6-167d43377844/v7.js","./v7.6-167d43377844/v6.js","./v7.6-167d43377844/v5.js","./v7.6-167d43377844/shell.js","./v7.6-167d43377844/web-view.js","./v7.6-167d43377844/web-host.js","./v7.6-167d43377844/recipe.json"];
const OPTIONAL=["./legal-data.js?v=5.3.2-release1","./reference-data.js?v=5.3.2-release1","./reference-tools.js?v=5.3.2-release1"];
const STYLE_PACKS=["./styles.css?v=5.3.2-release1","./ornate-flight.js?v=5.3.2-release1"];
const VERSIONED_URLS=new Set([...SHELL,...STOCKS,...LOCALES,...OPTIONAL,...STYLE_PACKS].filter(path=>path.includes('?v=')||path.startsWith('./v7.6-')).map(path=>new URL(path,BASE).href));
function navigationResponse(event){
  const index=new URL('index.html',BASE).href;
  const cachePromise=caches.open(CACHE).catch(()=>null);
  // Check for releases without putting a slow network on the visible path.
  // Keep a cached shell coherent with its installed, versioned startup assets.
  const network=fetch(event.request).then(async response=>{
    if(response.ok){
      const text=await response.clone().text(),version=text.match(/<meta name="salarymate-build" content="([^"]+)">/)?.[1];
      if(version&&CACHE==='salarymate-v5-full-'+version){
        const cache=await cachePromise;if(cache)try{await cache.put(index,response.clone());}catch{}
      }
    }
    return response;
  });
  event.waitUntil(network.then(()=>{}).catch(()=>{}));
  return cachePromise.then(async cache=>{
    let cached;try{cached=await cache?.match(index);}catch{}
    if(cached?.ok)return cached;
    return network.catch(async()=>{try{return await caches.match(index)||Response.error();}catch{return Response.error();}});
  });
}
const CORE_HASHES={"./index.html":"sha256-/SxQjRpEauJHaBIKSyuHAlFvMhGg7mnmneo2sRbzIaM=","./manifest.webmanifest":"sha256-RgPTWW+0UML4OiZGQprZqofdkoq5lAzHcmop61Fqy/E=","./icons/icon-192.png":"sha256-RojJ8uHbKQvlp/N3B158ztkJVGoJujuVpym+50xrlQ0=","./icons/icon-512.png":"sha256-x1EzF//2qTb2ey++12jaVdZddxNJu+JQuqkGbw0EV7g=","./v7.6-167d43377844/v7.js":"sha256-NRGTQcYhWjQfhIdDeRB8PTcoKpKenL/F845V7mWmV58=","./v7.6-167d43377844/v6.js":"sha256-e3alPB0Ded4h+8Tud8xiMdM+Q0FgJN+LW6xISiYy8eA=","./v7.6-167d43377844/v5.js":"sha256-ysQCi+V11z74VSVuMvqLrX9kzG3H5sGyLGmway0pjcw=","./v7.6-167d43377844/shell.js":"sha256-+YHpO/rdCEswqlCRyHotJFImn5oEByX5h+/iudcxGns=","./v7.6-167d43377844/web-view.js":"sha256-fBQeHS7k/x3TrhErrcnJOn3kMxzik7zLq69AogueplA=","./v7.6-167d43377844/web-host.js":"sha256-BnCQ6biFsIILtpB7Y5T7l6kp+zsKhwWAB/tH3OH0NwE=","./v7.6-167d43377844/recipe.json":"sha256-8Bdj1aNHjOTnWpL+MYQ00g8SEYR03LY/xBljzagYBQg="};
const VIEW_PATCHES={"v5.js":{"from":"sha256-CYrSFJhDl/2m8Wf+mOzXTmvbwitSsxWp78O+/ba6BmQ=","to":"sha256-ysQCi+V11z74VSVuMvqLrX9kzG3H5sGyLGmway0pjcw=","edits":[{"offset":1448,"remove":42,"insert":"QVdqVhyrmgPvvqIqMBld/ZFgPu72NpPWYqNpMIvsaS"},{"offset":329184,"remove":199,"insert":"4/SalaryMate_v7.6.1_win_x64.exe\\\" target=\\\"_blank\\\" rel=\\\"noopener noreferrer\\\">Windows 64 \\u4f4d\\u5143\\u003c/a>\\u003ca href=\\\"https://github.com/sparcgx/SalaryMate/releases/download/v7.6.1-desktop.4"},{"offset":1471657,"remove":0,"insert":"appearance', 'backup', '"},{"offset":1796387,"remove":6079,"insert":"if(ui.tab==='appearance') return `\\u003csection class=\\\"view\\\">\\u003cbutton type=\\\"button\\\" class=\\\"btn btn-small\\\" data-tab=\\\"settings\\\">\\u8fd4\\u56de\\u8a2d\\u5b9a\\u003c/button>${v5Title('\\u5916\\u89c0')}\\u003cdiv class=\\\"v5-settings-content\\\">\\u003clabel class=\\\"v5-language-setting\\\">\\u003cspan>\\u4ecb\\u9762\\u8a9e\\u8a00\\u003c/span>\\u003cselect class=\\\"field-select\\\" data-language-preference>\\u003coption value=\\\"auto\\\">\\u8ddf\\u96a8\\u7cfb\\u7d71\\u003c/option>\\u003coption value=\\\"zh\\\">\\u7e41\\u9ad4\\u4e2d\\u6587\\u003c/option>\\u003coption value=\\\"en\\\">English\\u003c/option>\\u003c/select>\\u003c/label>${settingRow('\\u7248\\u9762\\u8a2d\\u5b9a',escapeHtml(INTERFACE_STYLES[normalizeInterfaceStyle(ui.interfaceStyle)].name)+' \\u00b7 \\u4ecb\\u9762\\u98a8\\u683c\\u3001\\u6587\\u5b57\\u8207\\u5bc6\\u5ea6\\u3001\\u91cd\\u9ede\\u8272','open-interface-settings','\\u8abf\\u6574')}${window.SalaryMateShell?settingRow('\\u4ecb\\u9762\\u7248\\u672c','\\u76ee\\u524d\\uff1a5.0 \\u7c21\\u7d04\\u5074\\u6b04\\uff08v5.3.2\\uff09\\u3002\\u53ef\\u5207\\u63db 7.0\\u30016.0\\uff0c\\u8cc7\\u6599\\u5171\\u7528','smx-switch-ui','\\u5207\\u63db','data-smx-ui=\\\"open\\\"'):''}\\u003c/div>\\u003c/section>`;\\n      if(ui.tab==='backup') return `\\u003csection class=\\\"view\\\">\\u003cbutton type=\\\"button\\\" class=\\\"btn btn-small\\\" data-tab=\\\"settings\\\">\\u8fd4\\u56de\\u8a2d\\u5b9a\\u003c/button>${v5Title('\\u5099\\u4efd')}\\u003cdiv class=\\\"v5-settings-content\\\">\\u003cp class=\\\"hint\\\">\\u55ae\\u4e00 HTML \\u7248\\uff1a\\u8cc7\\u6599\\u9810\\u8a2d\\u5132\\u5b58\\u5728\\u76ee\\u524d\\u700f\\u89bd\\u5668\\uff0c\\u4e0d\\u6703\\u96a8\\u7a0b\\u5f0f\\u66f4\\u65b0\\u81ea\\u52d5\\u5f9e\\u5176\\u4ed6\\u5165\\u53e3\\u540c\\u6b65\\u3002\\u66f4\\u63db\\u700f\\u89bd\\u5668\\uff0c\\u6216\\u79fb\\u52d5\\uff0f\\u66f4\\u540d\\u6a94\\u6848\\u524d\\uff0c\\u8acb\\u5148\\u532f\\u51fa\\u5099\\u4efd\\uff0c\\u518d\\u65bc\\u65b0\\u5165\\u53e3\\u532f\\u5165\\u4e26\\u6838\\u5c0d\\u3002\\u76f4\\u63a5\\u958b\\u555f\\u672c\\u6a5f HTML \\u6642\\uff0c\\u8acb\\u4f7f\\u7528\\u532f\\u51fa\\uff0f\\u532f\\u5165\\u5099\\u4efd\\uff1bGoogle Drive \\u9023\\u7dda\\u8acb\\u4f7f\\u7528\\u7db2\\u7ad9\\u7248\\u3002\\u80a1\\u50f9\\u3001\\u540d\\u7a31\\u3001\\u6de8\\u503c\\u3001\\u914d\\u606f\\u3001\\u6295\\u8cc7\\u5206\\u6790\\u8fd1\\u671f\\u50f9\\u683c\\u8207\\u6b77\\u53f2\\u532f\\u7387\\u67e5\\u8a62\\u9700\\u8981\\u9023\\u7dda\\u3002\\u003c/p>${settingRow('\\u5099\\u4efd\\u5168\\u90e8\\u8cc7\\u6599','\\u4e00\\u822c JSON \\u6216\\u5bc6\\u78bc\\u52a0\\u5bc6\\u5099\\u4efd\\uff0c\\u5305\\u542b\\u85aa\\u8cc7\\u8207\\u5168\\u90e8\\u6295\\u8cc7\\u8cc7\\u6599','export-json','\\u4e0b\\u8f09')}${settingRow('\\u532f\\u5165\\u5099\\u4efd','\\u4e00\\u822c\\u3001\\u52a0\\u5bc6\\u6216 SmartPortfolio \\u5099\\u4efd\\uff1b\\u53ef\\u9078\\u8986\\u84cb\\u6216\\u65b0\\u589e','restore-backup-file','\\u9078\\u64c7\\u6a94\\u6848')}${settingRow('\\u81ea\\u5df1\\u7684 Google Drive','\\u003cspan data-google-summary>'+escapeHtml(window.SalaryMateCloud?.summary()||'\\u5132\\u5b58\\u81f3\\u81ea\\u5df1\\u7684 Google Drive\\uff0c\\u53ef\\u9078\\u5bc6\\u78bc\\u52a0\\u5bc6')+'\\u003c/span>','open-google-drive','\\u958b\\u555f')}${settingRow('\\u532f\\u51fa\\u5831\\u8868','\\u85aa\\u8cc7\\u3001\\u8acb\\u5047\\u53ca\\u51fa\\u52e4\\u5206\\u6790 CSV','v5-export-options','\\u9078\\u64c7\\u5831\\u8868')}${settingRow('\\u8cc7\\u6599\\u6aa2\\u67e5','\\u6aa2\\u67e5\\u516c\\u53f8\\u95dc\\u806f\\u3001\\u91cd\\u8907\\u7d00\\u9304\\u8207\\u88dc\\u4f11\\u9918\\u984d','data-health','\\u6aa2\\u67e5')}\\u003c/div>\\u003c/section>`;\\n      return `\\u003csection class=\\\"view\\\">${v5Title('\\u8a2d\\u5b9a')}\\u003cdiv class=\\\"v5-settings-columns\\\">\\u003cdiv>\\u003cdetails class=\\\"v5-settings-section v5-settings-disclosure\\\">\\u003csummary class=\\\"v5-settings-summary\\\">\\u003cspan class=\\\"v5-group-title\\\">\\u5de5\\u4f5c\\u8207\\u516c\\u53f8\\u003c/span>\\u003c/summary>\\u003cdiv class=\\\"v5-settings-content\\\">${settingRow('\\u516c\\u53f8\\u7ba1\\u7406',c?`${userHtml(c.name)} \\u00b7 \\u5171 ${state.companies.length} \\u5bb6\\u516c\\u53f8`:'\\u5efa\\u7acb\\u4efb\\u8077\\u516c\\u53f8\\u8207\\u85aa\\u8cc7\\u57fa\\u790e','manage-companies')}${settingRow('\\u85aa\\u8cc7\\u898f\\u5247','\\u672c\\u85aa\\u3001\\u6d25\\u8cbc\\u3001\\u6263\\u9805\\u8207\\u8a08\\u85aa\\u5340\\u9593','company-salary-rules','\\u8a2d\\u5b9a',`data-id=\\\"${escapeAttr(c?.id||'')}\\\" ${c?'':'disabled'}`)}${settingRow('\\u8fa6\\u516c\\u65e5\\u66c6','\\u653f\\u5e9c\\u6a5f\\u95dc\\u4e0a\\u73ed\\u8207\\u653e\\u5047\\u65e5\\u53c3\\u8003','open-reference-calendar','\\u67e5\\u95b1')}${settingRow('\\u52de\\u4fdd\\uff0f\\u5065\\u4fdd\\u7d1a\\u8ddd\\u6838\\u5c0d','\\u6309\\u8eab\\u5206\\u8207\\u9069\\u7528\\u65e5\\u671f\\u6838\\u5c0d\\u6295\\u4fdd\\u91d1\\u984d','open-reference-insurance','\\u6838\\u5c0d')}${settingRow('\\u6b77\\u53f2\\u532f\\u7387','\\u4f9d\\u65e5\\u671f\\u67e5\\u95b1\\u53c3\\u8003\\u503c\\uff0c\\u4fdd\\u7559\\u5be6\\u969b\\u4ea4\\u6613\\u532f\\u7387','open-reference-fx','\\u67e5\\u8a62')}${settingRow('\\u5047\\u5225\\u984d\\u5ea6\\u7ba1\\u7406','\\u7279\\u4f11\\u3001\\u5171\\u7528\\u984d\\u5ea6\\u8207\\u5404\\u5047\\u5225\\u8a2d\\u5b9a','v5-leave-settings','\\u8a2d\\u5b9a',`data-id=\\\"${escapeAttr(c?.id||'')}\\\" ${c?'':'disabled'}`)}\\u003c/div>\\u003c/details>\\u003cbutton class=\\\"btn\\\" type=\\\"button\\\" data-tab=\\\"appearance\\\">\\u5916\\u89c0\\u003c/button>\\u003c/div>\\u003cdiv>\\u003csection class=\\\"v5-settings-section version-center-entry\\\">${settingRow('\\u7248\\u672c\\u4e2d\\u5fc3','v'+APP_VERSION+' \\u00b7 \\u66f4\\u65b0\\u5167\\u5bb9\\u8207\\u7248\\u672c\\u7d00\\u9304','open-version-center','\\u67e5\\u770b\\u66f4\\u65b0')}\\u003c/section>\\u003cbutton class=\\\"btn\\\" type=\\\"button\\\" data-tab=\\\"backup\\\">\\u5099\\u4efd\\u003c/button>\\u003cdetails class=\\\"v5-settings-section v5-settings-disclosure\\\">\\u003csummary class=\\\"v5-settings-summary\\\">\\u003cspan class=\\\"v5-group-title\\\">\\u4e0b\\u8f09\\u61c9\\u7528\\u7a0b\\u5f0f\\u003c/span>\\u003c/summary>\\u003cdiv class=\\\"v5-settings-content\\\">\\u003cdiv class=\\\"v5-setting-row\\\">\\u003cdiv>\\u003ch3>Windows 64 \\u4f4d\\u5143\\u003c/h3>\\u003cp>Windows 10\\uff0f11 \\u00b7 x64 \\u5b89\\u88dd\\u7248\\u003c/p>\\u003c/div>\\u003ca class=\\\"btn btn-small\\\" href=\\\"https://github.com/sparcgx/SalaryMate/releases/download/v7.6.1-desktop.4/SalaryMate_v7.6.1_win_x64.exe\\\" target=\\\"_blank\\\" rel=\\\"noopener noreferrer\\\" aria-label=\\\"\\u4e0b\\u8f09 Windows 64 \\u4f4d\\u5143\\u5b89\\u88dd\\u7248\\\">\\u4e0b\\u8f09\\u003c/a>\\u003c/div>\\u003cdiv class=\\\"v5-setting-row\\\">\\u003cdiv>\\u003ch3>Mac M \\u7cfb\\u5217\\u003c/h3>\\u003cp>macOS 13 \\u4ee5\\u4e0a \\u00b7 Apple Silicon \\u5b89\\u88dd\\u7248\\u003c/p>\\u003c/div>\\u003ca class=\\\"btn btn-small\\\" href=\\\"https://github.com/sparcgx/SalaryMate/releases/download/v7.6.1-desktop.4"},{"offset":1823960,"remove":0,"insert":"appearance: renderV5Settings, backup: renderV5Settings, "},{"offset":1824842,"remove":0,"insert":",appearance:'settings',backup:'settings'"}]},"v6.js":{"from":"sha256-tlYFO5yUcTZvyA5eJZUFv5lgKfqI5oFo+JC3fV+aCJ0=","to":"sha256-e3alPB0Ded4h+8Tud8xiMdM+Q0FgJN+LW6xISiYy8eA=","edits":[{"offset":194143,"remove":4696,"insert":"return window.SalaryMatePortfolio.calculate(state, year)"},{"offset":397790,"remove":94,"insert":"appearance' ? 'active' : ''}\\\" data-ann-sub=\\\"appearance\\\">\\u2699\\ufe0f \\u5916\\u89c0\\u003c/button>\\n            \\u003cbutton type=\\\"button\\\" class=\\\"sub-pill ${ui.annualSubTab === 'backup' ? 'active' : ''}\\\" data-ann-sub=\\\"backup\\\">\\u2699\\ufe0f "},{"offset":398133,"remove":0,"insert":"        if (ui.annualSubTab === 'appearance') return subTabsHtml + renderAppearanceSubView();\\n"},{"offset":425850,"remove":805,"insert":"AppearanceSubView() {\\n        return `\\u003cdiv class=\\\"view-header\\\">\\u003ch1>\\u5916\\u89c0\\u003c/h1>\\u003c/div"},{"offset":433421,"remove":0,"insert":"`;\\n      }\\n      function renderBackupSubView() {\\n        const totalItems = state.companies.length + state.records.length + state.overtimeLogs.length + state.leaveRecords.length + state.stockPortfolio.assets.length + state.stockPortfolio.transactions.length;\\n        return `\\u003cdiv class=\\\"view-header\\\">\\u003ch1>\\u5099\\u4efd\\u003c/h1>\\u003c/div>\\n"},{"offset":437726,"remove":23,"insert":""}]},"v7.js":{"from":"sha256-ric8/PyYlvV78UX+HyTH7Z/Na/G/6Rfm0bNeXVvoeTI=","to":"sha256-NRGTQcYhWjQfhIdDeRB8PTcoKpKenL/F845V7mWmV58=","edits":[{"offset":106120,"remove":220,"insert":"      .cal-note { font-size: .67rem; white-space: normal; }\\n       .cal-ev { font-size: .73rem; line-height: 1.25; padding: 1px 2px; white-space: normal; overflow-wrap: anywhere; }\\n      .cal-ev.ot { border-left: 2px solid var(--ot-mark); }\\n      .cal-ev.leave { border-left: 2px solid var(--leave-mark); }\\n"},{"offset":278329,"remove":4707,"insert":"        return window.SalaryMatePortfolio.calculate(state, year);\\n"},{"offset":289231,"remove":336,"insert":"        { tab: 'annual', label: '\\u5e74\\u5ea6\\u8207\\u8a2d\\u5b9a', short: '\\u8a2d\\u5b9a', icon: 'sliders', sub: 'annualSubTab', items: [['tax', '\\u5e74\\u5ea6\\u5831\\u7a05'], ['companies', '\\u516c\\u53f8\\u8207\\u85aa\\u8cc7\\u898f\\u5247'], ['brackets', '\\u52de\\u5065\\u4fdd\\u8207\\u532f\\u7387'], ['appearance', '\\u5916\\u89c0'], ['backup', '\\u5099\\u4efd']] }\\n"},{"offset":314881,"remove":176,"insert":"            \\u003cbutton type=\\\"button\\\" class=\\\"menu-item\\\" data-nav=\\\"annual:appearance\\\">${ic('sliders')}\\u5916\\u89c0\\u8a2d\\u5b9a\\u003c/button>`;\\n"},{"offset":372911,"remove":286,"insert":"                ? `\\u003cspan class=\\\"cal-ev ot\\\">\\u52a0\\u73ed ${fmtDec(ev.item.hours, 2)}h\\u003c/span>`\\n                : `\\u003cspan class=\\\"cal-ev leave\\\">${esc(leaveShort(ev.item.type))} ${fmtDec(ev.dayEntry.hours, 2)}h\\u003c/span>`\\n"},{"offset":428404,"remove":0,"insert":"        if (ui.annualSubTab === 'appearance') return renderAppearanceSubView();\\n"},{"offset":453407,"remove":748,"insert":"      function renderAppearanceSubView() {\\n        return `${viewHead('\\u5916\\u89c0', '\\u8a2d\\u5b9a\\u4ecb\\u9762\\u3001\\u4e3b\\u984c\\u3001\\u52d5\\u614b\\u6548\\u679c\\u8207\\u5b57\\u7d1a\\u3002', '', 'annual')}\\n"},{"offset":454192,"remove":41,"insert":"          \\u003cdiv>\\n"},{"offset":458596,"remove":0,"insert":"          \\u003c/div>`;\\n      }\\n\\n      function renderBackupSubView() {\\n        const totalItems = state.companies.length + state.records.length + state.overtimeLogs.length + state.leaveRecords.length + state.stockPortfolio.assets.length + state.stockPortfolio.transactions.length;\\n        const lastBackup = fmtLocal(ui.lastBackupAt);\\n        return `${viewHead('\\u5099\\u4efd', '\\u532f\\u51fa\\u5e33\\u672c\\u6216\\u5f9e JSON \\u5099\\u4efd\\u9084\\u539f\\u8cc7\\u6599\\u3002', '', 'annual')}\\n"},{"offset":462508,"remove":23,"insert":""}]}};
// Reuse bytes only after checking them against this release. Cached script URLs
// include the build directory, even when their contents did not change.
async function bodyHash(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return 'sha256-' + btoa(String.fromCharCode(...new Uint8Array(digest)));
}

async function cachedCoreFile(path, integrity, previous) {
  const versioned = /^\.\/v7\.6-[a-f0-9]{12}\/(.+)$/.exec(path);
  const patch = versioned && VIEW_PATCHES[versioned[1]];
  for (const {cache, folder} of previous) {
    const priorPath = versioned ? folder + versioned[1] : path;
    const response = await cache.match(new URL(priorPath, BASE));
    if (!response?.ok) continue;
    const bytes = await response.clone().arrayBuffer();
    const hash = await bodyHash(bytes);
    if (hash === integrity) return response;
    // Apply small release-specific edits against the exact verified source.
    if (!patch || patch.from !== hash || patch.to !== integrity) continue;
    const parts = [];
    let cursor = 0;
    for (const edit of patch.edits) {
      parts.push(bytes.slice(cursor, edit.offset), edit.insert);
      cursor = edit.offset + edit.remove;
    }
    parts.push(bytes.slice(cursor));
    const blob = new Blob(parts, {type: 'text/javascript;charset=utf-8'});
    if (await bodyHash(await blob.arrayBuffer()) === integrity) {
      return new Response(blob, {headers: {'X-Content-Type-Options': 'nosniff'}});
    }
  }
  return null;
}

async function installCore() {
  const previous = [];
  for (const name of (await caches.keys()).reverse()) {
    const build = /^salarymate-v5-full-[\d.]+-([a-f0-9]{12})$/.exec(name);
    if (build && name !== CACHE) previous.push({cache: await caches.open(name), folder: './v7.6-' + build[1] + '/'});
  }
  const cache = await caches.open(CACHE);
  const tasks = Object.entries(CORE_HASHES).map(async ([path, integrity]) => {
    const url = new URL(path, BASE);
    let response;
    try { response = await cachedCoreFile(path, integrity, previous); } catch { /* Retry from the network. */ }
    if (!response) {
      response = await fetch(new Request(url, {cache: 'reload', integrity, credentials: 'same-origin'}));
      if (!response.ok) throw new Error('Offline resource unavailable: ' + path);
    }
    if (path === './index.html') await cache.put(BASE.href, response.clone());
    await cache.put(url, response);
  });
  try {
    await Promise.all(tasks);
  } catch (error) {
    // An interrupted install must leave the active version usable. Finish
    // pending puts before removing the incomplete candidate and allowing retry.
    await Promise.allSettled(tasks);
    await caches.delete(CACHE);
    throw error;
  }
}
self.addEventListener('install', event => event.waitUntil(installCore().then(() => self.skipWaiting())));

self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const previous=(await caches.keys()).filter(key=>key.startsWith('salarymate-v5-full-')&&key!==CACHE);
  for(const key of previous){
    try{
      const old=await caches.open(key),art=await caches.open(ART_CACHE);
      // Retain already-downloaded R79 images without a network or image decode.
      for(const url of ART_URLS){
        if(await art.match(url))continue;
        const cached=await old.match(url);if(cached?.ok)await art.put(url,cached);
      }
      // A previously active worker may have fetched the current optional URL.
      const current=await caches.open(CACHE);
      for(const path of [...OPTIONAL,...STYLE_PACKS]){const url=new URL(path,BASE).href,cached=await old.match(url);if(cached?.ok&&!await current.match(url))await current.put(url,cached);}
      await caches.delete(key);
    }catch{} // Preserve the old cache if migration fails; art can still reuse it.
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==BASE.origin||!url.pathname.startsWith(BASE.pathname))return;
  if(event.request.mode==='navigate'&&(url.pathname===BASE.pathname||url.pathname===new URL('index.html',BASE).pathname)){event.respondWith(navigationResponse(event));return;}
  if(SCENE_URLS.has(url.href)){event.respondWith(cacheFirst(SCENE_CACHE,url.href));return;}
  if(ART_URLS.has(url.href)){event.respondWith(cacheFirst(ART_CACHE,url.href,true));return;}
  if(VERSIONED_URLS.has(url.href)){event.respondWith(cacheFirst(CACHE,url.href));return;}
  // Other scoped files retain normal network/offline behavior; APIs stay outside.
  event.respondWith(fetch(event.request).then(response=>{
    if(response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(event.request,copy)).catch(()=>{}));}
    return response;
  }).catch(()=>caches.match(event.request).then(cached=>cached||(event.request.mode==='navigate'?caches.match(new URL('index.html',BASE).href):Response.error()))));
});
