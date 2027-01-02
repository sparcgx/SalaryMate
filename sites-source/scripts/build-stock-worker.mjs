import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import {buildWebRelease} from './build-web-v76.mjs';
import './build-locales.mjs';
import './build-public-reference.mjs';
import './build-market-hours.mjs';
const root=path.resolve(import.meta.dirname,'..'),dist=path.join(root,'dist'),files={};
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.ico':'image/x-icon'};
async function scan(dir,prefix='') {for(const entry of await readdir(dir,{withFileTypes:true})){if(entry.name==='server'||entry.name.startsWith('.'))continue;const rel=prefix+'/'+entry.name,full=path.join(dir,entry.name);if(entry.isDirectory())await scan(full,rel);else{const bytes=await readFile(full);files[rel]={body:bytes.toString('base64'),type:types[path.extname(entry.name)]||'application/octet-stream'};}}}
if (process.argv.includes('--use-built-assets')) {
 // A web-only promotion can package the existing, tracked v5 desktop baseline.
 await readFile(path.join(dist,'dev/v5.0.0-dev.2/startup.js'));
} else {
 const {buildStartupBundle}=await import('./lib/startup-bundle.mjs');
 await buildStartupBundle(path.join(dist,'dev/v5.0.0-dev.2'));
}
await scan(dist);
const devBase='/dev/v5.0.0-dev.2/';
const devHtml=await readFile(path.join(dist,devBase,'index.html'),'utf8');
const web=await buildWebRelease();
for(const [name,content] of web.files){
 files[devBase+name]={body:Buffer.from(content).toString('base64'),type:types[path.extname(name)]};
}
// A Worker isolate only needs the bytes of the requested asset. Keep asset bodies
// in lazy functions and compress text at build time to reduce startup parsing.
const assetEntries=Object.entries(files).map(([route,file])=>{
  const textAsset=/^(text\/|application\/(json|manifest\+json)|image\/svg\+xml)/.test(file.type);
  const bytes=Buffer.from(file.body,'base64');
  const zipped=textAsset && bytes.length>=1024 ? gzipSync(bytes,{level:9}) : null;
  const compressed=zipped && zipped.length<bytes.length;
  const body=compressed ? zipped.toString('base64') : file.body;
  return JSON.stringify(route)+':{type:'+JSON.stringify(file.type)+',gzip:'+Boolean(compressed)+',body:()=>'+JSON.stringify(body)+'}';
});
const serviceVersion=web.version;
const versionedUrls=[...devHtml.matchAll(/(?:href|src)="\.\/([^"?]+\.(?:js|css))\?v=([^"]+)"/g)].map(match=>devBase+match[1]+'?v='+match[2]);
const swSource=await readFile(path.join(dist,devBase,'sw.js'),'utf8');
const optionalMatch=swSource.match(/const OPTIONAL=(\[[^\n;]*\]);/);
if(!optionalMatch)throw Error('Missing optional asset manifest');
const styleMatch=swSource.match(/const STYLE_PACKS=(\[[^\n;]*\]);/);
if(!styleMatch)throw Error('Missing style packages');
for(const asset of [...JSON.parse(optionalMatch[1]),...JSON.parse(styleMatch[1])]){if(!/^\.\/[a-z-]+\.(?:js|css)\?v=[a-zA-Z0-9.-]+$/.test(asset))throw Error('Unexpected optional asset');versionedUrls.push(devBase+asset.slice(2));}
const immutableArt=Object.keys(files).filter(name=>name.startsWith(devBase+'art/')&&/-(?:r\d+|r\d+-[a-d])\.(?:png|webp)$/.test(name));
const market=(await readFile(path.join(root,'server/stock-market.mjs'),'utf8')).replace(/^import .*;\r?\n/gm,'').replace('export function createStockMarket','function createStockMarket');
const history=(await Promise.all(["tpex-archive-874.mjs","tpex-history-874.mjs","market-reader-874.mjs","price-history.mjs","hosted-history-873.mjs"].map(async file=>
  (await readFile(path.join(root,'server',file),'utf8')).replace(/^import .*;\r?\n/gm,'').replace(/^export /gm,'')))).join('\n');
const hours=(await readFile(path.join(root,'server/market-hours.mjs'),'utf8')).replace(/^export /gm,'');
const twseClose=(await readFile(path.join(root,'server/twse-close.mjs'),'utf8')).replace(/^export /gm,'');
const dividends=(await readFile(path.join(root,'server/dividend-market.mjs'),'utf8')).replace('export function createDividendLookup','function createDividendLookup');
const intraday=(await readFile(path.join(root,'server/intraday-nav.mjs'),'utf8')).replace('export function createIntradayNavLookup','function createIntradayNavLookup');
const portable=(await readFile(path.join(root,'server/portable-market.mjs'),'utf8')).replace('export function createPortableMarket','function createPortableMarket');
const android=(await readFile(path.join(root,'server/android-download.mjs'),'utf8')).replace(/^export /gm,'');
const reference=(await readFile(path.join(root,'server/reference-api.mjs'),'utf8')).replace(/^export /gm,'');
const fxSnapshot=(await readFile(path.join(root,'server/fx-snapshot.mjs'),'utf8')).replace(/^export /gm,'');
const fxData=JSON.parse(await readFile(path.join(root,'server/fx-observations.json'),'utf8'));
const runtime=`
function decodeStaticBody(encoded){
 const binary=atob(encoded),bytes=new Uint8Array(binary.length);
 for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
 return bytes;
}
${fxSnapshot}
let referenceApi;
function handleReference(request){
 if(!referenceApi) referenceApi=createReferenceApi({snapshot:createFxSnapshot(${JSON.stringify(fxData)})});
 return referenceApi(request);
}
const handleMarket=createStockMarket();
const handlePortable=createPortableMarket(handleMarket);
const DEV_SECURITY_HEADERS=${JSON.stringify({'content-security-policy':web.policy,'permissions-policy':'camera=(), microphone=(), geolocation=()'})};
const IMMUTABLE_ART=new Set(${JSON.stringify(immutableArt)});
const VERSIONED_ASSETS=new Set(${JSON.stringify(versionedUrls)});
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(['/','/index.html','/v5.0.0','/v5.0.0/','/v5.0.0/index.html'].includes(url.pathname)&&['GET','HEAD'].includes(request.method)){
  const target=new URL('/dev/v5.0.0-dev.2/',url);target.search=url.search;
  return new Response(null,{status:302,headers:{location:target.href,'cache-control':'no-store'}});
 }
 if(['/apk','/apk/','/apk/index.html'].includes(url.pathname)&&['GET','HEAD'].includes(request.method))return new Response(null,{status:302,headers:{location:'https://sparcgx.github.io/SalaryMate/apk/','cache-control':'no-store'}});
 if(isAndroidDownloadPath(url.pathname))return androidDownload(request);
 if(url.pathname==='/api/health'){
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
  return new Response(request.method==='HEAD'?null:JSON.stringify({ok:true,service:'salarymate-market',version:${JSON.stringify(serviceVersion)}}),{headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
 }
 if(['/api/stocks/history','/api/stocks/sessions','/api/stocks/quotes','/api/stocks/nav','/api/stocks/lookup','/api/stocks/dividends','/api/stocks/catalog'].includes(url.pathname))return handleMarket(request,env?.BUCKET);
 if(['/api/stocks/portable/history','/api/stocks/portable/sessions','/api/stocks/portable/quotes','/api/stocks/portable/nav','/api/stocks/portable/lookup','/api/stocks/portable/dividends','/api/stocks/portable/catalog'].includes(url.pathname))return handlePortable(request,env?.BUCKET);
 if(url.pathname==='/api/reference/fx')return handleReference(request);
 if(url.pathname.startsWith('/api/'))return new Response('Not found',{status:404});
 if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
 const route=url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname;
 const file=STATIC_FILES[route];if(!file)return new Response('Not found',{status:404});
 const headers={'content-type':file.type,'cache-control':'no-cache','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin'};
 if(route.startsWith(${JSON.stringify(devBase+web.folder)})||IMMUTABLE_ART.has(route)||VERSIONED_ASSETS.has(route+url.search))headers['cache-control']='public, max-age=31536000, immutable';
 if(route.startsWith('/dev/v5.0.0-dev.2/'))Object.assign(headers,DEV_SECURITY_HEADERS);
 const body=request.method==='HEAD'?null:decodeStaticBody(file.body());
 if(body && file.gzip){
  const decoded=new Response(body).body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(decoded,{headers});
 }
 return new Response(body,{headers});
}};`;
await mkdir(path.join(dist,'server'),{recursive:true});
await writeFile(path.join(dist,'server/index.js'),`const STATIC_FILES={${assetEntries.join(',\n')}};\n${hours}\n${dividends}\n${intraday}\n${twseClose}\n${history}\n${market}\n${portable}\n${android}\n${reference}\n${runtime}`);
console.log(`Stock API + ${Object.keys(files).length} existing static assets packaged.`);
