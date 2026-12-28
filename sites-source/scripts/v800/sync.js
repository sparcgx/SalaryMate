;(function(root){
 'use strict';
 const endpoint='https://salarymate.sparcgx2420.chatgpt.site/api/v8/vault';
 const linkKey='salarymate.v8.pair',previousKey='salarymate.v8.before-push',pendingKey='salarymate.v8.pending-push';
 const bytes=s=>new TextEncoder().encode(s), text=x=>new TextDecoder('utf-8',{fatal:true}).decode(x);
 const encode=x=>{const a=new Uint8Array(x);let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')};
 const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),x=>x.charCodeAt(0));
 const random=n=>crypto.getRandomValues(new Uint8Array(n)),newCode=()=>'SM8-'+encode(random(32));
 const fail=msg=>{const e=new Error(msg);e.explain=true;throw e};
 const ensure=()=>{if(!root.crypto?.subtle||!root.fetch)fail('此環境不支援安全同步，請使用 HTTPS 正式站或新版桌面程式。')};
 const list=a=>Array.isArray(a)?a:[];
 const sig=data=>JSON.stringify(data,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(z=>[z,x[z]])):x);
 function ledgerCheck(d){
   if(!d||!Array.isArray(d.companies)||!Array.isArray(d.records)||!root.SM8Money.validate(d.sm79?.finance8))fail('帳本格式不完整或含無效的財務資料。');
   for(const rows of [d.companies,d.records,d.overtimeLogs,d.leaveRecords,d.stockPortfolio?.assets,d.stockPortfolio?.transactions]){
     if(rows==null)continue;
     if(!Array.isArray(rows)||rows.some(x=>!x||typeof x!=='object'))fail('帳本含不支援的資料。');
     const ids=rows.map(x=>x.id).filter(Boolean);
     if(new Set(ids).size!==ids.length)fail('帳本含重複識別碼，請先檢查。')
   }
   return d
 }
 const safeJSON=s=>JSON.parse(s,(k,v)=>{if(['__proto__','prototype','constructor'].includes(k))fail('資料欄位無效。');return v});
 async function identity(code){
   ensure();
   if(!/^SM8-[A-Za-z0-9_-]{43}$/.test(code)||'SM8-'+encode(decode(code.slice(4)))!==code)fail('配對碼格式錯誤，請完整複製以 SM8- 開頭的代碼。');
   const m=await crypto.subtle.importKey('raw',decode(code.slice(4)),'HKDF',false,['deriveKey','deriveBits']);
   const params=label=>({name:'HKDF',salt:bytes('SalaryMate v8 / single ledger'),hash:'SHA-256',info:bytes(label)});
   const key=await crypto.subtle.deriveKey(params('ledger'),m,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   const auth=encode(await crypto.subtle.deriveBits(params('access'),m,256));
   const id=encode(await crypto.subtle.digest('SHA-256',bytes(auth))).slice(0,12);
   return {auth,key,id}
 }
 const cipher=iv=>({name:'AES-GCM',iv,additionalData:bytes('SalaryMate/sync/8'),tagLength:128});
 async function seal(id,data){
   const clear=bytes(JSON.stringify({data:ledgerCheck(data),at:new Date().toISOString()}));
   if(clear.length>4*1024*1024)fail('帳本超過同步上限 4 MB，請改用完整備份。');
   const iv=random(12);
   return {v:8,iv:encode(iv),box:encode(await crypto.subtle.encrypt(cipher(iv),id.key,clear))}
 }
 async function unseal(id,packet){
   if(packet?.v!==8||packet.iv?.length!==16||!packet.box||packet.box.length>6*1024*1024)fail('同步資料版本或大小不符。');
   let d;try{d=safeJSON(text(await crypto.subtle.decrypt(cipher(decode(packet.iv)),id.key,decode(packet.box))))}catch{fail('無法解密或資料已變動，保留本機帳本。')}
   ledgerCheck(d.data);if(!Number.isFinite(Date.parse(d.at)))fail('同步時間無效。');return d
 }
 async function request(id,method,rev,packet){
   const headers={'X-SM-Authorization':id.auth};
   if(rev)headers['X-SM-Revision']=rev;
   if(packet)headers['Content-Type']='application/json';
   const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),24000);
   try{
     const r=await root.fetch(endpoint,{method,headers,body:packet?JSON.stringify(packet):undefined,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:abort.signal});
     if(r.status===412)throw Object.assign(Error('另一台裝置已更新雲端版本，這次未寫入。請重新比對。'),{explain:true,conflict:true});
     if(r.status===404)fail('找不到帳本，請檢查配對碼，或先在主要裝置建立同步。');
     if(r.status===413)fail('同步封包不符合大小限制，請改用備份。');
     const revision=r.headers.get('x-sm-revision');
     if(!r.ok||!revision)fail('同步服務暫時無法使用（'+r.status+'），請稍後重新比對。');
     return {rev:revision,packet:method==='GET'?await r.json():null}
   }catch(e){if(e.explain)throw e;fail('無法確認雲端狀態，請檢查連線後重新比對。本機資料仍保留。')}
   finally{clearTimeout(timer)}
 }
 const exportLedger=api=>{
   if(root.SalaryMateShell?.fresh8?.()===false)fail('另一個分頁已更新帳本，請先重新整理。');
   const d=safeJSON(JSON.stringify(root.SalaryMateShell.completeExport(api.state())));
   delete d.marketSettings;return ledgerCheck(d)
 };
 const fingerprint=async d=>{const v={...d};for(const k of ['appVersion','updatedAt','uiPreferences','marketSettings'])delete v[k];return encode(await crypto.subtle.digest('SHA-256',bytes(sig(v))))};
 // The regular importer handles each layout's schema validation, locks and pre-import snapshot.
 function mix(local,incoming,candidate,mode){
   const source=incoming?.sm79?.finance8,base=local?.sm79?.finance8;
   if(!root.SM8Money.validate(source)||!root.SM8Money.validate(base))fail('財務帳本資料無效，已取消匯入。');
   if(mode==='replace'||mode==='restore'){candidate.sm79=JSON.parse(JSON.stringify(incoming.sm79||{}));return candidate}
   candidate.sm79=JSON.parse(JSON.stringify(local.sm79||{}));
   if(!source)return candidate;
   const f={};
   for(const k of ['accounts','entries']){
     const map=new Map(list(base?.[k]).map(x=>[x.id,x]));
     for(const r of source[k])if(['merge','overwrite'].includes(mode)||!map.has(r.id))map.set(r.id,r);
     f[k]=[...map.values()]
   }
   if(!root.SM8Money.validate(f))fail('財務帳本無法合併，請分開檢查。');
   candidate.sm79.finance8=f;return candidate
 }
 function read(k){try{return JSON.parse(root.localStorage.getItem(k)||'null')}catch{return null}}
 function write(k,v){try{if(v===null)root.localStorage.removeItem(k);else root.localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}
 let pair=read(linkKey);
 const persist=p=>{pair=p;return write(linkKey,p?.remember?p:null)};
 const forget=()=>{persist(null);write(previousKey,null);write(pendingKey,null)};
 const stats=d=>[d.companies.length,d.records.length,list(d.overtimeLogs).length+list(d.leaveRecords).length,list(d.stockPortfolio?.transactions).length,list(d.sm79?.finance8?.accounts).length,list(d.sm79?.finance8?.entries).length];
 const button=(k,t,primary=false)=>'<button type="button" data-sync="'+k+'" class="'+(primary?'n79-go':'s8b')+'">'+t+'</button>';
 const stamp=val=>new Date(val).toLocaleString('zh-TW',{hour12:false});
 function open(api){
   const d=api.dialog('跨裝置同步','<section class="sync8"><div role="status" class="s8notice"></div><div class="s8content"></div></section>');
   const q=s=>d.querySelector(s),content=q('.s8content'),notice=q('.s8notice');
   const message=t=>{notice.hidden=!t;notice.textContent=t;if(t)notice.scrollIntoView?.({block:'nearest'})};
   const esc=api.esc;
   let code=pair?.code||'',id=null,remote=null,local='',busy=false,remember=!!pair?.remember;
   const rememberHTML=()=>'<label class="s8check"><input type="checkbox" name="remember8" '+(remember?'checked':'')+'>在這台私人裝置記住配對碼</label><small>未勾選時，重新載入或切換介面後需重新輸入。</small>';
   const field=value=>'<div class="s8row"><input aria-label="配對碼" name="pair8" type="password" autocomplete="off" spellcheck="false" autocapitalize="none" maxlength="65" placeholder="SM8-…" value="'+esc(value)+'" '+(value?'readonly':'')+'>'+button('show','顯示')+(value?button('copy','複製'):'')+'</div>';
   function home(){
     remote=null;message('');
     content.innerHTML='<div class="s8intro"><b>'+(pair?'這台裝置已配對':'將同一份帳本帶到另一台裝置')+'</b><p>手動比對後再決定傳送方向。雲端僅保存一份加密帳本，包含所有公司、薪資、出勤、投資及個人財務。薪資單圖片不會上傳。</p></div>'+
     (pair?'<p>上次連線 '+esc(stamp(pair.at))+' · '+(pair.remember?'本機已記住':'限本次使用')+'</p>'+field(code)+'<div class="s8row">'+button('check','比對雲端帳本',true)+button('forget','解除本機配對')+'</div>':
     '<h3>第一台裝置</h3><p>打開要同步的帳本，建立專屬配對碼。</p>'+button('new','建立同步帳本',true)+'<h3>另一台裝置</h3>'+field('')+rememberHTML()+button('check','輸入後比對'))+
     '<p>配對碼等同帳本鑰匙，請另外保管。任何取得代碼的人皆可讀寫或清除雲端帳本，遺失後無法由伺服器找回。</p><div class="s8row">'+button('probe','測試連線')+(pair&&read(previousKey)?.id===pair.id?button('undo','預覽上次被取代的雲端版'):'')+(pair&&read(pendingKey)?.id===pair.id?button('pending','檢視上次傳輸前的暫存版'):'')+'</div>';
   }
   const assertFresh=()=>{if(!d.open||sig(exportLedger(api))!==local)fail('本機帳本已變動，請重新比對。')};
   const summary=(here,there)=>{
     const a=stats(here),b=stats(there);
     return '<div class="s8grid"><b>紀錄類型</b><b>本機</b><b>雲端</b>'+['公司','薪資單','加班／請假','投資交易','資產／負債','現金流'].map((n,i)=>'<span>'+n+'</span><strong>'+a[i]+'</strong><strong>'+b[i]+'</strong>').join('')+'</div>'
   };
   const ack=t=>'<label class="s8check"><input type="checkbox" name="ack8">'+t+'</label>';
   const approved=()=>{if(!q('[name=ack8]')?.checked)fail('請先勾選確認事項。')};
   async function compare(undo=false){
     const here=exportLedger(api);local=sig(here);
     id=await identity(code);
     const r=undo?read(undo==='pending'?pendingKey:previousKey):await request(id,'GET');
     if(!r?.packet)fail('找不到之前的版本。');
     const decrypted=await unseal(id,r.packet),other=decrypted.data;
     const hash=await fingerprint(here),same=hash===await fingerprint(other);
     const changed=pair?.id===id.id&&pair.rev&&r.rev!==pair.rev;
     const conflict=changed&&pair.hash!==hash&&!same;
     assertFresh();remote={...r,...decrypted};
     if(!undo){
       const linked=pair?.id===id.id?pair:{};
       if(!persist({...linked,id:id.id,code,remember,at:Date.now(),...(same?{hash,rev:r.rev}:{})}))message('無法記住配對碼，請另行保存。')
     }
     const diffs=root.SMMerge.diff(here,other);
     const changes=['新增','差異','移除'].map(t=>t+' '+diffs.filter(x=>x.type===t).length).join('　');
     content.innerHTML='<h3>'+(undo==='pending'?'上次傳輸前的暫存版':undo?'上次被取代的雲端版':same?'帳本內容相同':conflict?'兩台裝置各有變動':changed?'雲端已有新版本':'比對完成')+'</h3><p>雲端存檔 '+esc(stamp(decrypted.at))+'</p>'+summary(here,other)+
     '<p>若以此版本取代本機，主要紀錄會有以下變化。設定與跨介面格式可能另有差異。</p><b>'+changes+'</b>'+
     '<p>合併會保留本機設定、提醒、鎖定和排班，逐筆確認主要紀錄。完整還原會一併取代這些設定。套用前會建立本機快照。</p>'+
     '<div class="s8row">'+(!same?button('merge','合併到本機',true)+button('pull','完整還原到本機')+(undo?'':button('push','以本機更新雲端')):'')+button('back','返回')+'</div>'+
     (undo?'':'<details><summary>清除雲端</summary><p>刪除這個配對碼的雲端內容後，其他裝置也無法再使用此碼。</p>'+button('delete','清除雲端帳本')+'</details>');
   }
   async function upload(create){
     approved();assertFresh();
     const source=exportLedger(api),packet=await seal(id,source),hash=await fingerprint(source);
     assertFresh();
     const pending=!create&&{packet:remote.packet,id:id.id,rev:remote.rev,attempt:encode(random(12))};
     const ours=()=>pending&&read(pendingKey)?.attempt===pending.attempt;
     if(pending&&!write(pendingKey,pending))fail('無法備存舊雲端版，請先釋放本機空間。');
     let response;
     try{response=await request(id,'PUT',create?'new':remote.rev,packet)}
     catch(e){if(e.conflict&&ours())write(pendingKey,null);throw e}
     if(ours()&&write(previousKey,pending)&&ours())write(pendingKey,null);
     const stored=persist({id:id.id,code,at:Date.now(),remember,rev:response.rev,hash});
     home();message('加密帳本已寫入雲端。'+(stored?'':'未能儲存配對碼，請自行保管。'))
   }
   const act=async k=>{
     if(k==='back'){code=pair?.code||'';home();return}
     if(k==='show'){const x=q('[name=pair8]');x.type=x.type==='password'?'text':'password';q('[data-sync=show]').textContent=x.type==='text'?'隱藏':'顯示';return}
     if(k==='copy'){
       try{await navigator.clipboard.writeText(code);message('已複製，請只在你的另一台私人裝置貼上。')}catch{const i=q('[name=pair8]');i.type='text';i.select();message('請手動複製配對碼。')}return
     }
     if(k==='new'){
       ensure();code=newCode();id=await identity(code);local=sig(exportLedger(api));
       content.innerHTML='<h3>另存你的配對碼</h3><p>請先複製到安全位置。確認後才會上傳本機帳本，日後異動需手動比對。</p>'+field(code)+rememberHTML()+ack('我已另存配對碼，同意上傳加密帳本。')+'<div class="s8row">'+button('create','加密並上傳',true)+button('back','取消')+'</div>';return
     }
     if(k==='create'){remember=q('[name=remember8]').checked;return upload(true)}
     if(k==='check'){code=q('[name=pair8]').value.trim();remember=q('[name=remember8]')?.checked??!!pair?.remember;return compare()}
     if(k==='undo'||k==='pending')return compare(k);
     if(k==='forget'){
       forget();code='';remember=false;home();message(read(linkKey)?'無法解除，請清除網站配對設定。':'已解除本機配對，雲端帳本仍保留。');return
     }
     if(k==='push'||k==='delete'){
       const del=k==='delete';
       content.innerHTML='<h3>'+(del?'確定清除雲端帳本？':'確定以本機取代雲端？')+'</h3>'+summary(exportLedger(api),remote.data)+ack(del?'我了解此操作無法復原，本機帳本保留。':'我已核對差異，同意取代雲端帳本。舊雲端版會加密備存於這台裝置。')+'<div class="s8row">'+button(del?'erase':'confirm',del?'確認清除':'確認更新',true)+button('back','取消')+'</div>';return
     }
     if(k==='confirm'){
       const locks=root.navigator?.locks;
       return locks?locks.request('salarymate-v8-cloud-write',{ifAvailable:true},lock=>{
         if(!lock)fail('另一分頁正在同步，請稍後重新比對。');
         return upload(false)
       }):upload(false)
     }
     if(k==='erase'){approved();assertFresh();await request(id,'DELETE',remote.rev);forget();code='';remember=false;home();message('雲端內容已清除，本機帳本保留。');return}
     if(k==='pull'||k==='merge'){
       assertFresh();
       const f=new File([JSON.stringify(remote.data)],'SalaryMate_sync.json',{type:'application/json'});
       d.close();await root.SMMerge.launch8(f,k);return
     }
     if(k==='probe'){
       const demo=await identity(newCode()),data={companies:[],records:[],probe:'test'};
       const packet=await seal(demo,data);let r;
       try{
         r=await request(demo,'PUT','new',packet);
         const b=await request(demo,'GET');
         if(b.rev!==r.rev||(await unseal(demo,b.packet)).data.probe!=='test')fail('加密讀回檢查失敗。');
         let rejected=false;
         try{await request(demo,'PUT','new',packet)}catch(e){rejected=e.message.includes('另一台')}
         if(!rejected)fail('版本衝突檢查未通過。')
       }finally{if(r)await request(demo,'DELETE',r.rev)}
       message('測試通過。已驗證加密讀寫與衝突保護，測試內容已清除。未傳送你的帳本。')
     }
   };
   content.addEventListener('click',async e=>{
     const bt=e.target.closest('[data-sync]');if(!bt||busy)return;
     busy=true;message('');bt.disabled=true;d.setAttribute('aria-busy','true');
     const close=d.querySelector('.n79-close');if(close)close.disabled=true;
     try{await act(bt.dataset.sync)}catch(err){const m=err.explain?err.message:'操作未完成，請重新比對或使用備份。';if(d.open)message(m);else api.toast(m)}
     finally{busy=false;bt.disabled=false;if(close)close.disabled=false;d.removeAttribute('aria-busy')}
   });
   d.addEventListener('cancel',e=>{if(busy)e.preventDefault()});home()
 }
 root.SM8Sync=Object.freeze({open,mix,identity,newCode,seal,unseal,request,fingerprint,ledgerCheck,forget})
})(window);
