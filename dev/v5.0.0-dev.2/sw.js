const CACHE='salarymate-v5-full-7.6.1-bd70651069f7';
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
const SHELL=["./","./index.html","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./v7.6-bd70651069f7/v7.js","./v7.6-bd70651069f7/v6.js","./v7.6-bd70651069f7/v5.js","./v7.6-bd70651069f7/shell.js","./v7.6-bd70651069f7/web-view.js","./v7.6-bd70651069f7/web-host.js","./v7.6-bd70651069f7/recipe.json"];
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
const CORE_HASHES={"./index.html":"sha256-MKetS7drJA9ClP1moClJQS0XRUVd0UXVmVOltJ+GDE4=","./manifest.webmanifest":"sha256-RgPTWW+0UML4OiZGQprZqofdkoq5lAzHcmop61Fqy/E=","./icons/icon-192.png":"sha256-RojJ8uHbKQvlp/N3B158ztkJVGoJujuVpym+50xrlQ0=","./icons/icon-512.png":"sha256-x1EzF//2qTb2ey++12jaVdZddxNJu+JQuqkGbw0EV7g=","./v7.6-bd70651069f7/v7.js":"sha256-w9OtSNav2ZEeOwP6K8ORq9WA4u98B0NjaV+Muer0Imc=","./v7.6-bd70651069f7/v6.js":"sha256-mefOld6gEk1WI98YZIjy9W8w1StHFji5V26yyjRRX0o=","./v7.6-bd70651069f7/v5.js":"sha256-TxLWKglz2BN21Kpb3Zcib7xpBKVtRiqiUnNBoRM8DE0=","./v7.6-bd70651069f7/shell.js":"sha256-Z3dS8FQdKhueoavSIs8gL8XbgqTZD1ikE3bLv7mywT4=","./v7.6-bd70651069f7/web-view.js":"sha256-31faFdH93AwyUqY7eYPnoxgwJ6P7k6bEqrTK3Zuf0F0=","./v7.6-bd70651069f7/web-host.js":"sha256-3y+TnLWekCt/cJVQb4GpdEnAq7yTajb7hSQn6JnZ8bo=","./v7.6-bd70651069f7/recipe.json":"sha256-f6w1f9OwWCiyR08t/0oBtLUJb7gwztq8ojH+AfvTRMI="};
const VIEW_PATCHES={"v5.js":{"from":"sha256-CYrSFJhDl/2m8Wf+mOzXTmvbwitSsxWp78O+/ba6BmQ=","to":"sha256-TxLWKglz2BN21Kpb3Zcib7xpBKVtRiqiUnNBoRM8DE0=","edits":[{"offset":1448,"remove":43,"insert":"tylIQBeaCGbg+AdQUKzGPgTNIayVjBo4KHVbpONIV98"},{"offset":329184,"remove":1,"insert":"4"},{"offset":329382,"remove":1,"insert":"4"},{"offset":1802002,"remove":1,"insert":"4"},{"offset":1802465,"remove":1,"insert":"4"}]},"v6.js":{"from":"sha256-tlYFO5yUcTZvyA5eJZUFv5lgKfqI5oFo+JC3fV+aCJ0=","to":"sha256-mefOld6gEk1WI98YZIjy9W8w1StHFji5V26yyjRRX0o=","edits":[{"offset":194143,"remove":4696,"insert":"return window.SalaryMatePortfolio.calculate(state, year)"}]},"v7.js":{"from":"sha256-ric8/PyYlvV78UX+HyTH7Z/Na/G/6Rfm0bNeXVvoeTI=","to":"sha256-w9OtSNav2ZEeOwP6K8ORq9WA4u98B0NjaV+Muer0Imc=","edits":[{"offset":278337,"remove":4696,"insert":"return window.SalaryMatePortfolio.calculate(state, year)"}]}};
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
