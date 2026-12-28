// Opaque per-vault capability. The server has no decryption key and no listing endpoint.
export async function salaryMateVault(request,env){
 const origin=request.headers.get('Origin'),m=request.method,h=request.headers;
 const allow=['https://salarymate.sparcgx2420.chatgpt.site','salarymate://app','null'];
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Origin','Content-Type':'application/json; charset=utf-8','Access-Control-Expose-Headers':'X-SM-Revision'};
 const result=(status,body=null,rev)=>new Response(body,{status,headers:rev?{...headers,'X-SM-Revision':rev}:headers});
 if(origin&&!allow.includes(origin))return result(403);
 if(origin)headers['Access-Control-Allow-Origin']=origin;
 if(m==='OPTIONS'){
   headers['Access-Control-Allow-Methods']='GET, PUT, DELETE, OPTIONS';
   headers['Access-Control-Allow-Headers']='Content-Type, X-SM-Authorization, X-SM-Revision';
   headers['Access-Control-Max-Age']='600';return result(204);
 }
 if(!['GET','PUT','DELETE'].includes(m))return result(405);
 if(new URL(request.url).search)return result(400);
 const capability=h.get('X-SM-Authorization')||'';
 if(!/^[A-Za-z0-9_-]{43}$/.test(capability))return result(401);
 const bucket=env?.BUCKET;if(!bucket)return result(503);
 const cap=6*1024*1024;
 try{
   const token=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('salarymate/v8/'+capability));
   const path='sync/v8/'+Array.from(new Uint8Array(token),x=>x.toString(16).padStart(2,'0')).join('');
   if(m==='GET'){
     const row=await bucket.get(path);
     if(!row||!row.size)return result(404);
     if(row.size>cap)return result(413);
     return result(200,row.body,row.etag);
   }
   const rev=h.get('X-SM-Revision')||'';
   if(!/^[A-Za-z0-9_-]{8,128}$/.test(rev)&&!(m==='PUT'&&rev==='new'))return result(428);
   let value='';
   if(m==='PUT'){
     if(!/^application\/json(?:;|$)/i.test(h.get('Content-Type')||''))return result(415);
     const size=h.has('Content-Length')?Number(h.get('Content-Length')):null;
     if(!request.body||(size!==null&&(!Number.isSafeInteger(size)||size<60||size>cap)))return result(413);
     // A browser or proxy may omit Content-Length. Bound the bytes actually received.
     const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
     let count=0,json='',obj;
     try{
       for(;;){
         const part=await reader.read();if(part.done)break;
         count+=part.value.byteLength;
         if(count>cap){await reader.cancel();return result(413)}
         json+=decoder.decode(part.value,{stream:true})
       }
       if(count<60||(size!==null&&size!==count))return result(413);
       obj=JSON.parse(json+decoder.decode())
     }catch{return result(400)}
     if(obj?.v!==8||typeof obj.iv!=='string'||!/^[A-Za-z0-9_-]{16}$/.test(obj.iv)||typeof obj.box!=='string'||obj.box.length<36||!/^[A-Za-z0-9_-]+$/.test(obj.box))return result(400);
     value=JSON.stringify({v:8,iv:obj.iv,box:obj.box});if(value.length>cap)return result(413);
   }
   // A deleted ledger leaves a zero-byte marker. Even its current ETag must
   // never authorize another write. Keep the conditional PUT to cover a race
   // between reading the metadata and committing an update or deletion.
   if(rev!=='new'){
     const current=await bucket.head(path);
     if(!current||!current.size||current.etag!==rev)return result(412);
   }
   const onlyIf=rev==='new'?new Headers({'If-None-Match':'*'}):{etagMatches:rev};
   const saved=await bucket.put(path,value,{onlyIf,httpMetadata:{contentType:'application/json',cacheControl:'no-store'}});
   return saved?result(204,null,m==='DELETE'?'retired-code':saved.etag):result(412)
 }catch{return result(503)}
}
