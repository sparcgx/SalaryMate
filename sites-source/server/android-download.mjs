// Public release bytes are streamed with backpressure; never buffered in the Worker.
export const androidRelease=Object.freeze({
 version:'8.7.4',build:2,name:'SalaryMate_v8.7.4_Android_build2.apk',bytes:31824389,
 sha256:'fa47bb10a9b37f255f392c60fc6a60d6cb805d4d7113dd23307291a66305f172',
 mirror:'973f2ac290a0bb424dd9c6703021eada06e4b8fb',
 parts:Object.freeze([4194304,4194304,4194304,4194304,4194304,4194304,4194304,2464261])
});
const android874First=Object.freeze({
 version:'8.7.4',name:'SalaryMate_v8.7.4_Android.apk',bytes:31822985,
 sha256:'92f6efb5388268eb821f135c0f8773d44d474bcabcaca82ea9b268793c30ab8c',
 mirror:'a0917fcd07ee43af6d40ece2ae19ab581914f134',
 parts:Object.freeze([4194304,4194304,4194304,4194304,4194304,4194304,4194304,2462857])
});
const android873=Object.freeze({
 version:'8.7.3',name:'SalaryMate_v8.7.3_Android.apk',bytes:31811449,
 sha256:'86848720a53c382a03b97fec46f63c20c45922429e537aacdda024f4cea2bc8f',
 mirror:'10adb717e2304abcb478fe037ce5ec98b2fde174',
 parts:Object.freeze([4194304,4194304,4194304,4194304,4194304,4194304,4194304,2451321])
});
const android872=Object.freeze({
 version:'8.7.2',name:'SalaryMate_v8.7.2_Android.apk',bytes:31786749,
 sha256:'0a06c1cb27f4a4e9ac4932a8813438a7a3c7a86852c4fb0df619c7b3813cd37f',
 mirror:'76ced614e0ce5e69122be9ec8f2fbed735eed5b8',
 parts:Object.freeze([4194304,4194304,4194304,4194304,4194304,4194304,4194304,2426621])
});
const android871Build2=Object.freeze({
  version:'8.7.1',build:2,name:'SalaryMate_v8.7.1_Android_build2.apk',bytes:31753869,
  sha256:'a95b73b6248abe6f6ac87eadeea35ee640bdb891bd6a1cc3e0d976684c8fe3d7',
  mirror:'2e7f1824c3f123c2fa50ab9a31c715097e4604c8',
  parts:Object.freeze([4194304,4194304,4194304,4194304,4194304,4194304,4194304,2393741])
});
const android871First=Object.freeze({
  mirror:'31d74050fa5d943b5a5da235b550d08edb5f0950',
  version:'8.7.1',name:'SalaryMate_v8.7.1_Android.apk',bytes:31753253,
  sha256:'661caeb3ccceac69482ab312514ea93534ad657eb6f456ddf7be7be4cbc1cbc3',
  parts:Object.freeze([4194304,4194304,4194304,4194304,4194304,4194304,4194304,2393125])
});
const android778=Object.freeze({
  version:'7.7.8',build:2,name:'SalaryMate_v7.7.8_Android_build2.apk',bytes:30613416,
  sha256:'3320f22f65bbb4714a50c33e2d06684f6db21c23aca1f7dc010f32d6fa72bd4d',
  parts:Object.freeze([...Array(7).fill(4194304),1253288])
});
const android532=Object.freeze({
  version:'5.3.2',name:'SalaryMate_v5.3.2_Android.apk',bytes:47925028,
  sha256:'628e131eca4dddbe4d77dddd6faa0bc62f94ac62bfa6eb08608f737ca1786d85',
  parts:Object.freeze([...Array(11).fill(4194304),1787684])
});
const previousAndroidRelease=Object.freeze({
  version:'5.0.0',
  name:'SalaryMate_v5.0.0_Android.apk',bytes:47842699,
  sha256:'fb2abe5c70e5e3672a0ea7d12549ab45b4e6a4325fbbe390e0c8b421c74601b9',
  parts:[16777216,16777216,14288267]
});
const releases=[androidRelease,android874First,android873,android872,android871Build2,android871First,android778,android532,previousAndroidRelease];
const releaseForPath=pathname=>releases.find(release=>pathname==='/downloads/'+release.name);
export const isAndroidDownloadPath=pathname=>Boolean(releaseForPath(pathname));
export async function androidDownload(request,fetcher=fetch){
  const release=releaseForPath(new URL(request.url).pathname);
  if(!release)return new Response('Not found',{status:404});
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
  const headers={'content-type':'application/vnd.android.package-archive',
    'content-disposition':'attachment; filename="'+release.name+'"',
    'content-length':String(release.bytes),'cache-control':'no-store',
    'x-content-type-options':'nosniff','x-checksum-sha256':release.sha256};
  if(request.method==='HEAD')return new Response(null,{headers});
  const abort=new AbortController();let reader;
  // Each current or archived APK has its own commit-pinned copy. Do not retry a
  // partially consumed stream or prefetch the remaining chunks.
  let mirror=false;
  const source=async index=>{
    const tag=release.version+(release.build?'-build'+release.build:'');
    const path='apk/data/v'+tag+'-'+String(index).padStart(2,'0')+'.bin';
    const load=async base=>{
      // Check the original APK fragment length, not a CDN gzip transfer length.
      const reply=await fetcher(base+path,{signal:abort.signal,headers:{'accept-encoding':'identity'}});
      const size=reply.headers.get('content-length');
      if(reply.status!==200||!reply.body||(size!==null&&Number(size)!==release.parts[index])){
        await reply.body?.cancel().catch(()=>{});
        throw new Error('Release download unavailable');
      }
      return reply;
    };
    if(!mirror){
      try{return await load('https://sparcgx.github.io/SalaryMate/');}
      catch(error){
        if(!release.mirror||abort.signal.aborted)throw error;
        mirror=true;
      }
    }
    return load('https://raw.githubusercontent.com/sparcgx/SalaryMate/'+release.mirror+'/');
  };
  let first;
  try{first=await source(0);}catch{return new Response('Download temporarily unavailable; please retry.',{status:502,headers:{'cache-control':'no-store'}});}
  let index=0,received=0;reader=first.body.getReader();
  const body=new ReadableStream({async pull(controller){
    try{
      for(;;){
        const item=await reader.read();
        if(!item.done){received+=item.value.byteLength;if(received>release.parts[index])throw new Error('Invalid release size');controller.enqueue(item.value);return;}
        if(received!==release.parts[index])throw new Error('Incomplete release');
        reader.releaseLock();reader=null;index++;received=0;
        if(index===release.parts.length){controller.close();return;}
        reader=(await source(index)).body.getReader();
      }
    }catch(error){abort.abort();await reader?.cancel().catch(()=>{});controller.error(error);}
  },async cancel(){abort.abort();await reader?.cancel().catch(()=>{});}});
  return new Response(body,{headers});
}
