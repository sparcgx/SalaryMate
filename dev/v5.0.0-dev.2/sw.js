const CACHE='salarymate-v5-full-7.6.1-31b71d25c1df';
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
const SHELL=["./","./index.html","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./v7.6-31b71d25c1df/v7.js","./v7.6-31b71d25c1df/v6.js","./v7.6-31b71d25c1df/v5.js","./v7.6-31b71d25c1df/shell.js","./v7.6-31b71d25c1df/web-view.js","./v7.6-31b71d25c1df/web-host.js","./v7.6-31b71d25c1df/recipe.json"];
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
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll([...SHELL,...STOCKS,...LOCALES])).then(()=>self.skipWaiting())));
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
