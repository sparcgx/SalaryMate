import test from 'node:test';
import assert from 'node:assert/strict';
import {androidDownload,androidRelease,isAndroidDownloadPath} from '../server/android-download.mjs';

const request=method=>new Request('https://salarymate.sparcgx2420.chatgpt.site/downloads/'+androidRelease.name,{method});
test('formal APK HEAD and unsupported methods do not download release bytes',async()=>{
  const never=()=>{throw Error('unexpected network');};
  const head=await androidDownload(request('HEAD'),never);
  assert.equal(head.headers.get('content-length'),String(androidRelease.bytes));
  assert.equal(head.headers.get('x-checksum-sha256'),androidRelease.sha256);
  assert.equal(await head.text(),'');
  assert.equal((await androidDownload(request('POST'),never)).status,405);
});
test('formal APK streams the exact ordered part lengths without preloading later parts',async()=>{
  const calls=[];
  const response=await androidDownload(request('GET'),async (url,options)=>{
    assert.equal(new Headers(options.headers).get('accept-encoding'),'identity');
    assert.equal(url,'https://sparcgx.github.io/SalaryMate/apk/data/v8.7.4-build2-'+String(calls.length).padStart(2,'0')+'.bin');
    const index=Number(url.match(/-(\d+)\.bin$/)[1]);calls.push(index);
    let left=androidRelease.parts[index];
    return new Response(new ReadableStream({pull(c){if(!left){c.close();return;}const size=Math.min(left,65536);left-=size;c.enqueue(new Uint8Array(size).fill(index+1));}}));
  });
  assert.deepEqual(calls,[0]);
  assert.match(response.headers.get('content-disposition'),/\.apk/);
  let total=0,index=0,part=0;
  for await(const bytes of response.body){
    assert.equal(bytes[0],index+1);assert.equal(bytes.at(-1),index+1);
    total+=bytes.length;part+=bytes.length;
    if(part===androidRelease.parts[index]){index++;part=0;}
  }
  assert.equal(total,androidRelease.bytes);assert.deepEqual(calls,androidRelease.parts.map((_,i)=>i));
});

test('v5.3.2 retains its own metadata and download path',async()=>{
  const url='https://salarymate.sparcgx2420.chatgpt.site/downloads/SalaryMate_v5.3.2_Android.apk';
  const response=await androidDownload(new Request(url),async source=>{
    assert.equal(source,'https://sparcgx.github.io/SalaryMate/apk/data/v5.3.2-00.bin');
    return new Response(new Uint8Array(12));
  });
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-length'),'47925028');
  assert.equal(response.headers.get('x-checksum-sha256'),'628e131eca4dddbe4d77dddd6faa0bc62f94ac62bfa6eb08608f737ca1786d85');
  await response.body.cancel();
});
test('versioned APK links retain their own identity and unknown versions cannot fetch data',async()=>{
  const oldRequest=new Request('https://salarymate.sparcgx2420.chatgpt.site/downloads/SalaryMate_v5.0.0_Android.apk',{method:'HEAD'});
  const never=()=>{throw Error('unexpected network');};
  const head=await androidDownload(oldRequest,never);
  assert.equal(head.headers.get('content-length'),'47842699');
  assert.match(head.headers.get('content-disposition'),/SalaryMate_v5\.0\.0_Android\.apk/);
  assert.equal(head.headers.get('x-checksum-sha256'),'fb2abe5c70e5e3672a0ea7d12549ab45b4e6a4325fbbe390e0c8b421c74601b9');
  assert.equal(isAndroidDownloadPath('/downloads/'+androidRelease.name),true);
  assert.equal(isAndroidDownloadPath(new URL(oldRequest.url).pathname),true);
  for(const path of ['/downloads/SalaryMate_v9.9.9_Android.apk','/downloads/../apk/data/v5.3.2-00.bin','/downloads/'+androidRelease.name+'/']){
    assert.equal(isAndroidDownloadPath(path),false);
    assert.equal((await androidDownload(new Request('https://salarymate.sparcgx2420.chatgpt.site'+path),never)).status,404);
  }
});
test('formal APK rejects unavailable and truncated releases',async()=>{
  assert.equal((await androidDownload(request('GET'),async()=>new Response('',{status:404}))).status,502);
  const response=await androidDownload(request('GET'),async()=>new Response(new Uint8Array(8)));
  await assert.rejects(response.arrayBuffer(),/Incomplete release/);
});
test('formal APK cancellation aborts its transfer without loading another part',async()=>{
  let calls=0,signal,cancelled=0;
  const response=await androidDownload(request('GET'),async(url,options)=>{
    calls++;signal=options.signal;
    return new Response(new ReadableStream({pull(c){c.enqueue(new Uint8Array(32));},cancel(){cancelled++;}}));
  });
  const reader=response.body.getReader();await reader.read();await reader.cancel();
  assert.equal(calls,1);assert.equal(signal.aborted,true);assert.equal(cancelled,1);
});

test('v7.7.8 build 2 keeps its endpoint, checksum and byte count',async()=>{
  const link='https://salarymate.sparcgx2420.chatgpt.site/downloads/SalaryMate_v7.7.8_Android_build2.apk';
  const res=await androidDownload(new Request(link),async source=>{
    assert.equal(source,'https://sparcgx.github.io/SalaryMate/apk/data/v7.7.8-build2-00.bin');
    return new Response(new Uint8Array(12));
  });
  assert.equal(res.status,200);
  assert.equal(res.headers.get('content-length'),'30613416');
  assert.equal(res.headers.get('x-checksum-sha256'),'3320f22f65bbb4714a50c33e2d06684f6db21c23aca1f7dc010f32d6fa72bd4d');
  await res.body.cancel();
});

test('a missing Pages chunk falls back to the same numbered file at the reviewed commit',async()=>{
  for(const failure of ['missing','wrong-size','offline']){
    const calls=[];
    const response=await androidDownload(request('GET'),async (url,options)=>{
      assert.equal(new Headers(options.headers).get('accept-encoding'),'identity');
      const part=Number(url.match(/-(\d+)\.bin$/)[1]);
      calls.push([new URL(url).hostname,part]);
      if(part===1&&url.startsWith('https://sparcgx.github.io/')){
        if(failure==='offline')throw new Error('unavailable');
        if(failure==='missing')return new Response('',{status:404});
        return new Response('error',{headers:{'content-length':'5'}});
      }
      if(part)assert.equal(url,'https://raw.githubusercontent.com/sparcgx/SalaryMate/973f2ac290a0bb424dd9c6703021eada06e4b8fb/apk/data/v8.7.4-build2-'+String(part).padStart(2,'0')+'.bin');
      return new Response(new Uint8Array(androidRelease.parts[part]).fill(part));
    });
    let n=0,index=0;
    for await(const chunk of response.body){
      assert.equal(chunk[0],index++);n+=chunk.length;
    }
    assert.equal(n,androidRelease.bytes);
    assert.deepEqual(calls,[['sparcgx.github.io',0],['sparcgx.github.io',1],...androidRelease.parts.slice(1).map((_,i)=>['raw.githubusercontent.com',i+1])]);
  }
});
test('failed legacy requests stay on their original version',async()=>{
  let count=0;
  const r=await androidDownload(new Request('https://salarymate.sparcgx2420.chatgpt.site/downloads/SalaryMate_v7.7.8_Android_build2.apk'),async url=>{
    count++;
    assert.ok(url.startsWith('https://sparcgx.github.io/SalaryMate/apk/data/v7.7.8-build2-'));
    return new Response('',{status:404});
  });
  assert.equal(r.status,502);assert.equal(count,1);
});

test('8.7.1 build 1 keeps its original bytes and independent fallback',async()=>{
  const url='https://salarymate.sparcgx2420.chatgpt.site/downloads/SalaryMate_v8.7.1_Android.apk';
  const head=await androidDownload(new Request(url,{method:'HEAD'}),async()=>assert.fail('Unexpected request'));
  assert.equal(head.headers.get('content-length'),'31753253');
  assert.equal(head.headers.get('x-checksum-sha256'),'661caeb3ccceac69482ab312514ea93534ad657eb6f456ddf7be7be4cbc1cbc3');
  const calls=[];
  const res=await androidDownload(new Request(url),async u=>{
    calls.push(u);
    if(calls.length===1)return new Response('offline',{status:503});
    const part=calls.length-2;
    assert.equal(u,'https://raw.githubusercontent.com/sparcgx/SalaryMate/31d74050fa5d943b5a5da235b550d08edb5f0950/apk/data/v8.7.1-'+String(part).padStart(2,'0')+'.bin');
    return new Response(new Uint8Array(part===7?2393125:4194304));
  });
  let bytes=0;
  for await(const part of res.body)bytes+=part.length;
  assert.equal(calls.length,9);
  assert.equal(bytes,31753253);
});

test('8.7.1 build 2 keeps its original bytes and independent fallback',async()=>{
  const url='https://salarymate.sparcgx2420.chatgpt.site/downloads/SalaryMate_v8.7.1_Android_build2.apk';
  const head=await androidDownload(new Request(url,{method:'HEAD'}),async()=>assert.fail('Unexpected request'));
  assert.equal(head.headers.get('content-length'),'31753869');
  assert.equal(head.headers.get('x-checksum-sha256'),'a95b73b6248abe6f6ac87eadeea35ee640bdb891bd6a1cc3e0d976684c8fe3d7');
  const calls=[];
  const res=await androidDownload(new Request(url),async u=>{
    calls.push(u);
    if(calls.length===1)return new Response('offline',{status:503});
    const part=calls.length-2;
    assert.equal(u,'https://raw.githubusercontent.com/sparcgx/SalaryMate/2e7f1824c3f123c2fa50ab9a31c715097e4604c8/apk/data/v8.7.1-build2-'+String(part).padStart(2,'0')+'.bin');
    return new Response(new Uint8Array(part===7?2393741:4194304));
  });
  let bytes=0;
  for await(const part of res.body)bytes+=part.length;
  assert.equal(calls.length,9);
  assert.equal(bytes,31753869);
});

test('8.7.2 keeps its original bytes and independent fallback',async()=>{
  const url='https://salarymate.sparcgx2420.chatgpt.site/downloads/SalaryMate_v8.7.2_Android.apk';
  const head=await androidDownload(new Request(url,{method:'HEAD'}),async()=>assert.fail('Unexpected request'));
  assert.equal(head.headers.get('content-length'),'31786749');
  assert.equal(head.headers.get('x-checksum-sha256'),'0a06c1cb27f4a4e9ac4932a8813438a7a3c7a86852c4fb0df619c7b3813cd37f');
  const calls=[];
  const res=await androidDownload(new Request(url),async u=>{
    calls.push(u);
    if(calls.length===1)return new Response('offline',{status:503});
    const part=calls.length-2;
    assert.equal(u,'https://raw.githubusercontent.com/sparcgx/SalaryMate/76ced614e0ce5e69122be9ec8f2fbed735eed5b8/apk/data/v8.7.2-'+String(part).padStart(2,'0')+'.bin');
    return new Response(new Uint8Array(part===7?2426621:4194304));
  });
  let bytes=0;
  for await(const part of res.body)bytes+=part.length;
  assert.equal(calls.length,9);
  assert.equal(bytes,31786749);
});

test('8.7.3 keeps its original bytes and independent fallback',async()=>{
  const url='https://salarymate.sparcgx2420.chatgpt.site/downloads/SalaryMate_v8.7.3_Android.apk';
  const head=await androidDownload(new Request(url,{method:'HEAD'}),async()=>assert.fail('Unexpected request'));
  assert.equal(head.headers.get('content-length'),'31811449');
  assert.equal(head.headers.get('x-checksum-sha256'),'86848720a53c382a03b97fec46f63c20c45922429e537aacdda024f4cea2bc8f');
  const calls=[];
  const res=await androidDownload(new Request(url),async u=>{
    calls.push(u);
    if(calls.length===1)return new Response('offline',{status:503});
    const part=calls.length-2;
    assert.equal(u,'https://raw.githubusercontent.com/sparcgx/SalaryMate/10adb717e2304abcb478fe037ce5ec98b2fde174/apk/data/v8.7.3-'+String(part).padStart(2,'0')+'.bin');
    return new Response(new Uint8Array(part===7?2451321:4194304));
  });
  let bytes=0;
  for await(const part of res.body)bytes+=part.length;
  assert.equal(calls.length,9);
  assert.equal(bytes,31811449);
});

test('8.7.4 keeps its original bytes and independent fallback',async()=>{
  const url='https://salarymate.sparcgx2420.chatgpt.site/downloads/SalaryMate_v8.7.4_Android.apk';
  const head=await androidDownload(new Request(url,{method:'HEAD'}),async()=>assert.fail('Unexpected request'));
  assert.equal(head.headers.get('content-length'),'31822985');
  assert.equal(head.headers.get('x-checksum-sha256'),'92f6efb5388268eb821f135c0f8773d44d474bcabcaca82ea9b268793c30ab8c');
  const calls=[];
  const res=await androidDownload(new Request(url),async u=>{
    calls.push(u);
    if(calls.length===1)return new Response('offline',{status:503});
    const part=calls.length-2;
    assert.equal(u,'https://raw.githubusercontent.com/sparcgx/SalaryMate/a0917fcd07ee43af6d40ece2ae19ab581914f134/apk/data/v8.7.4-'+String(part).padStart(2,'0')+'.bin');
    return new Response(new Uint8Array(part===7?2462857:4194304));
  });
  let bytes=0;
  for await(const part of res.body)bytes+=part.length;
  assert.equal(calls.length,9);
  assert.equal(bytes,31822985);
});
