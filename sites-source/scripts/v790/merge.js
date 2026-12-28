/* Compare the candidate produced by this interface's native backup reader.
   Neither the original file nor its decrypted contents are written to the snapshot. */
(function(root){
  'use strict';
  const KEY='salarymate_before_import_v79';
  const names={companies:'公司',records:'薪資',overtimeLogs:'加班',leaveRecords:'請假',compTimeCredits:'補休來源',compTimeSettlements:'補休折現',salaryAdjustments:'調薪',yearEndEstimates:'年終設定',investmentRecords:'投資收入',assets:'股票',transactions:'交易'};
  const fields={name:'名稱',date:'日期',companyId:'公司',year:'年度',month:'月份',payDate:'發薪日',hours:'時數',hourlyRate:'時薪',type:'類型',baseSalary:'本薪',amount:'金額',overtime:'加班費',bonus:'獎金',note:'備註',status:'狀態',quantity:'股數',price:'價格',fee:'手續費',tax:'稅額',quotePrice:'市價',assetId:'標的',startDate:'開始',endDate:'結束',earnedAt:'取得日',expiresAt:'到期日',mealAllowance:'伙食津貼',attendanceBonus:'全勤',nightAllowance:'夜班津貼',positionAllowance:'職務加給',otherDeduction:'其他扣款',laborIns:'勞保',healthIns:'健保',pensionSelf:'勞退自提',taxWithheld:'預扣稅額',customDeductions:'自訂扣項',customEarnings:'自訂加項',reconciliation:'月結核對',annualPayTables:'年度設定',salary:'薪資',account:'帳戶',symbol:'代號'};
  const rows=(s,k)=>(k==='assets'||k==='transactions'?s.stockPortfolio:s)?.[k]||[];
  const sig=v=>JSON.stringify(v,(_k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(key=>[key,x[key]])):x);
  const key=(k,r)=>r.id?'id:'+r.id:k==='yearEndEstimates'&&r.companyId&&r.year?JSON.stringify([r.companyId,Number(r.year)]):sig(r);
  const clone=x=>JSON.parse(JSON.stringify(x));
  function diff(state,candidate){
    const list=[];
    for(const k of Object.keys(names)){
      const prev=new Map(rows(state,k).map(x=>[key(k,x),x]));
      const seen=new Set();
      rows(candidate,k).forEach((b,index)=>{
        const code=key(k,b),a=prev.get(code);
        if(b.id&&seen.has(code))throw Error('備份含重複識別碼，請檢查 '+names[k]);
        seen.add(code);
        if(a&&sig(a)===sig(b))return;
        list.push({k,index,a,b,type:a?'差異':'新增',take:!a});
      });
      for(const [code,a] of prev)if(!seen.has(code))list.push({k,a,type:'移除',take:true});
    }
    return list;
  }
  function apply(candidate,changes,merge){
    const result=clone(candidate),kept=[];
    if(merge)for(const c of changes){
      if(c.a&&c.b&&!c.take){
        rows(result,c.k)[c.index]=clone(c.a);
        kept.push([c.k,key(c.k,c.b)]);
      }
    }
    return {result,kept};
  }
  function filterRaw(raw,kept){
    const omit=new Map();
    for(const [k,code] of kept||[]){
      if(!omit.has(k))omit.set(k,new Set());
      omit.get(k).add(code);
    }
    for(const [k,drop] of omit){
      const target=k==='assets'||k==='transactions'?raw.stockPortfolio:raw;
      if(Array.isArray(target?.[k]))target[k]=target[k].filter(x=>!drop.has(key(k,x)));
    }
    delete raw.sm79;
    return raw;
  }
  function clear(){try{localStorage.removeItem(KEY)}catch(e){}}
  function checkpoint(state){
    const full=root.SalaryMateShell?.completeExport?.(state)||state;
    const old=localStorage.getItem(KEY);
    const text=JSON.stringify({at:new Date().toISOString(),data:full});
    localStorage.setItem(KEY,text);
    return function rollback(){
      if(localStorage.getItem(KEY)!==text)return;
      if(old===null)clear();else localStorage.setItem(KEY,old);
    };
  }
  function title(c,companies,stocks){
    const r=c.b||c.a;
    return [names[c.k],r.companyId?companies.get(r.companyId):'',r.assetId?stocks.get(r.assetId):'',r.name,r.symbol,r.account,r.date||r.startDate||r.earnedAt||r.effectiveDate||(r.year?[r.year,r.month].filter(Boolean).join('/'):'')].filter(Boolean).join(' · ');
  }
  function describe(c,esc){
    const a=c.a||{},b=c.b||{};
    const keys=[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>k!=='id'&&sig(a[k])!==sig(b[k]));
    const render=x=>esc(x==null?'—':x===''?'空白':typeof x==='object'?JSON.stringify(x):String(x));
    return keys.map(k=>'<div class="sm-d-field"><b>'+esc(Object.hasOwn(fields,k)?fields[k]:k)+'</b><span>'+render(a[k])+'</span><span>'+render(b[k])+'</span></div>').join('');
  }
  const style='<style>.sm-d{color:var(--n-ink);min-width:0;overflow-wrap:anywhere;line-height:1.55}.sm-d :is(button,select){border-radius:9px;border:1px solid var(--n-line);background:var(--n-card);color:var(--n-ink);padding:8px 12px;font:inherit;font-size:.86rem;min-height:40px;cursor:pointer;max-width:100%;white-space:normal}.sm-d button:disabled{opacity:.5;cursor:default}.sm-d .sm-d-ok{background:var(--n-accent);color:var(--n-on)}.sm-d p{margin:5px 0 12px}.sm-d small{font-size:.82rem;color:var(--n-muted)}.sm-d .sm-d-items{max-height:min(40vh,440px);overflow:auto;overscroll-behavior:contain}.sm-d .sm-d-controls,.sm-d .sm-d-title{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin:8px 0}.sm-d .sm-d-box{background:var(--n-card);border:1px solid var(--n-line);border-radius:12px;padding:6px 12px;margin-bottom:8px;min-width:0}.sm-d .sm-d-title b{flex:1 1 145px}.sm-d .sm-d-field{display:grid;grid-template-columns:1fr 1fr;gap:4px 12px;min-width:0;padding:5px 0;font-size:.87rem;border-top:1px solid var(--n-line)}.sm-d .sm-d-field b{grid-column:1/-1;font-size:.8rem}.sm-d .sm-d-field span{min-width:0;white-space:pre-wrap}.sm-d .sm-d-field span:last-child{font-weight:650}.sm-d summary{cursor:pointer}.sm-d [role=alert]{color:var(--n-ink);font-weight:650}</style>';
  async function review(before,candidate,mode,api=root.SM79api){
    const merge=mode==='merge'||mode==='overwrite',replace=mode==='replace'||mode==='restore';
    const baseline=JSON.stringify(before);
    const changes=diff(before,candidate);
    const conflicts=changes.filter(c=>c.type==='差異');
    const adds=changes.filter(c=>c.type==='新增').length,removes=changes.length-adds-conflicts.length;
    const companies=new Map([...(before.companies||[]),...(candidate.companies||[])].map(x=>[x.id,x.name]));
    const stocks=new Map([...rows(before,'assets'),...rows(candidate,'assets')].map(x=>[x.id,x.symbol]));
    const esc=s=>api.esc(String(s));
    const editable=merge&&conflicts.length;
    const dialog=api.dialog(replace?'完整還原確認':merge?'合併差異確認':'新增副本確認',style+
       '<section class="sm-d"><p><b>新增 '+adds+' 筆 ｜ 差異 '+conflicts.length+' 筆 ｜ 移除 '+removes+' 筆</b></p><p>'+
       (replace?'完整還原會取代本機帳本和偏好設定。若要逐筆決定保留哪份資料，請取消並改選合併匯入。':merge?'有差異時預設保留本機。新紀錄會加入，班表、目標及月結設定沿用本機。':'另建副本後，總覽將計入兩份資料。')+'</p>'+
       (editable?'<div class="sm-d-controls"><button type="button" data-reset>全保留本機</button><button type="button" data-take>全採用備份</button><small data-count></small></div>':'')+
       '<div class="sm-d-items" tabindex="0" aria-label="逐筆差異"></div><div class="sm-d-controls" data-pagination></div>'+
       '<p><small>確認前會在此裝置保留一份未加密的原帳本快照，下次匯入將取代這份快照。可從「匯入前快照」還原或移除。</small></p>'+
       (replace?'<label><input type="checkbox" data-ack> 我確認以備份取代本機資料</label>':'')+
       '<div role="alert"></div><div class="sm-d-controls"><button type="button" data-abort>取消</button><button type="button" data-confirm class="sm-d-ok" '+(replace?'disabled':'')+'>'+(replace?'確認全部還原':'確認套用')+'</button></div></section>');
    const el=dialog.querySelector('.sm-d'),$=s=>el.querySelector(s),per=20;
    let page=0;
    const ordered=[...conflicts,...changes.filter(c=>c.type!=='差異')];
    function count(){if(editable)$('[data-count]').textContent='採用備份 '+conflicts.filter(c=>c.take).length+' / '+conflicts.length;}
    function paint(){
      count();
      const list=$('.sm-d-items');
      list.innerHTML=ordered.slice(page*per,page*per+per).map((c,i)=>{
        const editableRow=merge&&c.type==='差異';
        return '<div class="sm-d-box"><div class="sm-d-title"><b>'+esc(c.type+' · '+title(c,companies,stocks))+'</b>'+
          (editableRow?'<select aria-label="第 '+(page*per+i+1)+' 筆採用來源" data-row="'+(page*per+i)+'"><option value="local">保留本機</option><option value="backup" '+(c.take?'selected':'')+'>採用備份</option></select>':'')+
          '</div><details '+(editableRow?'open':'')+'><summary>欄位對照</summary><div class="sm-d-field"><span>本機</span><span>備份</span></div>'+describe(c,esc)+'</details></div>';
      }).join('')||'<p>沒有不同的帳本紀錄。設定或行情偏好仍可能更新。</p>';
      list.scrollTop=0;
      $('[data-pagination]').innerHTML=ordered.length>per?'<button type="button" data-prev '+(page?'':'disabled')+'>上一頁</button><span>'+(page+1)+' / '+Math.ceil(ordered.length/per)+'</span><button type="button" data-next '+((page+1)*per>=ordered.length?'disabled':'')+'>下一頁</button>':'';
    }
    paint();
    return new Promise(resolve=>{
      let done=false;
      function end(result){if(done)return;done=true;resolve(result);if(dialog.open)dialog.close();}
      dialog.addEventListener('close',()=>end(null),{once:true});
      dialog.addEventListener('cancel',()=>end(null),{once:true});
      el.addEventListener('change',e=>{
        if(e.target.matches('[data-row]')){ordered[+e.target.dataset.row].take=e.target.value==='backup';count();}
        if(e.target.matches('[data-ack]'))$('[data-confirm]').disabled=!e.target.checked;
      });
      el.addEventListener('click',e=>{
        const btn=e.target.closest('button');if(!btn||btn.disabled||done)return;
        if(btn.matches('[data-next],[data-prev]')){page+=btn.matches('[data-next]')?1:-1;paint();}
        if(btn.matches('[data-take],[data-reset]')){for(const c of conflicts)c.take=btn.matches('[data-take]');paint();}
        if(btn.matches('[data-abort]'))end(null);
        if(btn.matches('[data-confirm]')&&(!replace||$('[data-ack]').checked)){
          if(JSON.stringify(api.state())!==baseline){$('[role=alert]').textContent='本機資料已變更，請取消後重新匯入。';btn.disabled=true;return;}
          end(apply(candidate,changes,merge));
        }
      });
    });
  }
  let rerun=null;
  function restore(api=root.SM79api){
    let saved;
    try{saved=JSON.parse(localStorage.getItem(KEY)||'null');}catch{}
    if(!saved?.data?.companies||!saved.data.records){api.toast('尚無可還原的匯入前快照。');return;}
    const d=api.dialog('匯入前快照',style+'<section class="sm-d"><b>'+api.esc(new Date(saved.at).toLocaleString('zh-TW'))+'</b><p>'+saved.data.companies.length+' 家公司、'+saved.data.records.length+' 筆薪資、'+(saved.data.overtimeLogs||[]).length+' 筆加班。</p><p>開啟後仍須預覽並確認才會還原。下載的 JSON 未加密，請妥善保管。</p><div class="sm-d-controls"><button type="button" data-download>下載 JSON</button><button type="button" data-restore class="sm-d-ok">預覽還原</button><button type="button" data-clear>移除快照</button></div></section>');
    const text=JSON.stringify(saved.data),name='SalaryMate_before_import_'+saved.at.slice(0,10)+'.json';
    d.querySelector('[data-download]').onclick=()=>{
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download=name;d.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    };
    d.querySelector('[data-clear]').onclick=()=>{if(root.confirm('確定移除此裝置的匯入前快照？現有帳本不受影響。')){clear();d.close();}};
    d.querySelector('[data-restore]').onclick=()=>{
      try{
        const file=new File([text],name,{type:'application/json'});
        if(!rerun)throw Error();
        rerun(file);d.close();
      }catch{api.toast('無法直接預覽，請下載 JSON 後使用備份匯入。');}
    };
  }
  root.SMMerge=Object.freeze({review,clear,restore,register:fn=>{rerun=fn;},checkpoint,filterRaw,diff,apply});
})(window);
