/* Independent estimates. Only the explicitly saved scenario belongs to the ledger. */
;(function (root) {
  'use strict';
  const list=v=>Array.isArray(v)?v:[];
  const n=x=>Number.isFinite(+x)?+x:0;
  const round=x=>Math.round(n(x)*100)/100;
  const sum=(a,fn)=>round(a.reduce((s,i)=>s+n(fn(i)),0));
  const money=x=>x==null?'—':(x<0?'−':'')+'$'+Math.abs(round(x)).toLocaleString('zh-TW');
  const delta=x=>x==null?'—':(x>0?'+':'')+money(x);
  const ym=(y,m)=>y+'-'+String(m).padStart(2,'0');
  const offset=(year,month,amount)=>[year+Math.floor((month-1+amount)/12),((month-1+amount)%12+12)%12+1];
  const key=(c,y,m)=>JSON.stringify([c.id,+y,+m]);
  const clamp=v=>Math.max(0,Math.min(1e9,n(v)));
  const limit=46;
  function goalFor(data,c,y,m){
    const g=data.sm79?.goals?.[key(c,y,m)]||{};
    return {target:clamp(g.target),extra:clamp(g.extra),deduct:clamp(g.deduct)};
  }
  function payBase(api,c,end){
    const p=api.view===5&&api.profile?api.profile(c,end):c;
    const isHourly=p.employmentMode==='dispatch_hourly';
    const regular=n(p.regularHours||p.defaultRegularHours||174);
    const base=isHourly?Math.round(n(p.baseHourlyRate)*regular):n(p.baseSalary);
    const items=list(p.fixedEarnings);
    let allowances=n(p.mealAllowance)+n(p.positionAllowance)+sum(items,r=>r.amount);
    // Classic adapts attendance and night premiums into fixed earnings on load.
    if(!items.some(r=>r.id==='smx-attendance'))allowances+=n(p.attendanceBonus);
    if(!items.some(r=>r.id==='smx-night'))allowances+=n(p.nightAllowance);
    const deductions=n(c.laborIns)+n(c.healthIns)+n(c.taxWithheld)+sum(list(c.fixedDeductions),r=>r.amount);
    return {base,allowances:round(allowances),fixed:round(base+allowances),deductions:round(deductions),isHourly,regular};
  }
  function recorded(api,c,y,m){
    const rows=list(api.state().records).filter(r=>r.companyId===c.id&&+r.year===y&&+r.month===m);
    return {total:rows.length?sum(rows,r=>api.net(r)):null,count:rows.length};
  }
  function monthData(api,c,y,m,editing){
    const data=api.state(),g=editing||goalFor(data,c,y,m);
    const {start,end}=api.period(c,y,m);
    const all=list(data.overtimeLogs).filter(r=>r.companyId===c.id);
    const logs=all.filter(r=>r.date>=start&&r.date<=end);
    const hours=sum(logs,o=>o.hours);
    const overtime=api.otTotal?api.otTotal(logs):Math.round(sum(logs,o=>api.otPay(o)));
    // The monthly extension indicator follows calendar dates, even for a split pay cycle.
    const extended=sum(all.filter(r=>String(r.date).slice(0,7)===ym(y,m)&&['weekday','restday','weekend'].includes(r.type)),o=>o.hours);
    const pay=payBase(api,c,end),leave=n(api.leave(c,y,m));
    const actual=recorded(api,c,y,m);
    const employed=!c.employmentStartDate||String(c.employmentStartDate)<=end;
    const net=employed?round(pay.fixed+overtime+g.extra-pay.deductions-leave-g.deduct):0;
    const diff=actual.total===null?null:round(actual.total-net);
    const gap=Math.max(0,round(g.target-net));
    return {...pay,start,end,employed,hours,overtime,extended,leave,...g,net,diff,gap,actual:actual.total,count:actual.count};
  }
  function summary(api){
    const c=api.company();
    if(!c)return {net:0,hours:0,diff:null};
    const {net,hours,diff}=monthData(api,c,+api.year(),+api.month());
    return {net,hours,diff};
  }
  function yearBonus(api,c,y){
    const saved=list(api.state().yearEndEstimates);
    const isClassic=api.view===5;
    const match=saved.find(r=>!!r.id===isClassic&&r.companyId===c.id&&+r.year===y)||
      (!isClassic&&saved.find(r=>!r.id&&!r.year&&!r.companyId&&r.legacyCompany===c.id&&+r.legacyYear===y));
    if(!match)return null;
    if(isClassic)return api.yearEnd?n(api.yearEnd(match,c)):null;
    const pay=payBase(api,c,y+'-12-31');
    const gross=Math.round((match.baseMode==='base'?pay.base:pay.fixed)*n(match.months??2.5));
    const threshold=root.SalaryMatePeriods?.threshold(y)?.value??match.threshold;
    if(!Number.isFinite(+threshold))return null;
    return gross-(gross>=+threshold?Math.round(gross*n(match.rate??5)/100):0);
  }
  function annual(api,c,y,selected,entry){
    const rows=Array.from({length:12},(_,i)=>entry&&selected===i+1?entry:monthData(api,c,y,i+1));
    const confirmed=rows.filter(r=>r.actual!==null);
    const pending=rows.filter(r=>r.actual===null&&r.employed);
    const paid=sum(confirmed,r=>r.actual),estimate=sum(pending,r=>r.net);
    const bonus=yearBonus(api,c,y);
    return {rows,paid,estimate,posted:confirmed.length,planned:pending.length,total:round(paid+estimate),bonus};
  }
  function simulate(api,c,r,type,h){
    const hourlyRate=n(api.hourly(c,r.end));
    // Use an id which cannot match a manual credit's empty source id.
    const unit=hours=>api.otPay({id:'@sm79-forecast-'+c.id+'-'+r.end,type,date:r.end,hours,hourlyRate,companyId:c.id});
    const increase=Math.round(type==='weekday'?unit(2)*h/2:unit(h));
    return {hours:h,increase,net:round(r.net+increase)};
  }
  const css=`
  .sf79 {container:salary79 / inline-size;min-width:0;color:var(--n-ink);font-size:14px;font-variant-numeric:tabular-nums;line-height:1.55;text-align:left;overflow-wrap:anywhere}
  .sf79 *{box-sizing:border-box;min-width:0}
  .sf79 .sf-flow{display:grid;gap:14px}
  .sf79 .sf-heading,.sf79 .sf-line{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:5px 12px}
  .sf79 .sf-heading strong{font-size:1.12em}
  .sf79 .sf-heading button{min-height:40px}
  .sf79 .sf-month{display:grid;gap:6px;grid-template-columns:42px minmax(9em,1fr) 42px}
  .sf79 :is(button,select,input:not([type=checkbox])){appearance:auto;font:inherit;color:var(--n-ink);background:var(--n-card);border:1px solid var(--n-line);border-radius:10px;padding:8px;line-height:1.4;max-width:100%;width:100%;min-height:42px}
  .sf79 select,.sf79 button{cursor:pointer}
  .sf79 :is(button,select,input):focus-visible{outline:2px solid var(--n-accent);outline-offset:2px}
  .sf79 button.sf-go{color:var(--n-on);background:var(--n-accent);font-weight:700;border-color:transparent}
  .sf79 .sf-stats,.sf79 .sf-inputs,.sf79 .sf-sim{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
  .sf79 .sf-sim{grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin-top:10px}
  .sf79 .sf-stat,.sf79 .sf-piece,.sf79 .sf-sim>div{padding:13px 15px;border:1px solid var(--n-line);border-radius:14px;background:var(--n-card)}
  .sf79 .sf-stat:first-child{background:linear-gradient(118deg,color-mix(in srgb,var(--n-accent) 15%,var(--n-card)),var(--n-card))}
  .sf79 .sf-stat>strong{display:block;font-size:clamp(1.17em,3.8cqi,1.55em);line-height:1.25;margin:.25em 0;letter-spacing:-.02em}
  .sf79 .sf-line{padding:4px 0;gap:2px 12px}
  .sf79 .sf-sum{font-weight:700;border-top:1px solid var(--n-line);margin-top:5px;padding-top:9px}
  .sf79 .sf-sim>div{background:var(--n-bg);padding:9px 8px;border-radius:10px}
  .sf79 .sf-sim b{display:block;font-size:1.1em}
  .sf79 .sf-caption{color:var(--n-muted);font-size:.91em}
  .sf79 .sf-body{margin-top:10px}
  .sf79 .sf-label{font-weight:720;font-size:1.1em;margin-bottom:8px}
  .sf79 input,.sf79 button,.sf79 select{margin:0}
  .sf79 .sf-inputs input{margin-top:5px;font-size:16px}
  .sf79 .sf-inline{display:flex;align-items:center;gap:7px;margin-top:8px}
  .sf79 .sf-inline input[type=checkbox]{width:18px;height:18px;flex:none;accent-color:var(--n-accent);margin:0}
  .sf79 .sf-bar{height:7px;background:var(--n-line);border-radius:7px;overflow:hidden;margin:8px 0}
  .sf79 .sf-bar i{display:block;height:100%;background:var(--n-accent)}
  .sf79 .sf-bar.sf-over i{background:#d98030}
  .sf79 details summary{cursor:pointer;padding:8px 0}
  .sf79 .sf-picker{display:grid;grid-template-columns:1fr 1fr;align-items:center;gap:8px}
  .sf79 .sf-feedback{font-size:.94em;margin:8px 0}
  .sf79 .sf-feedback:empty{display:none}
  .sf79 .sf-gap{margin-top:10px;padding:10px;border-radius:9px;background:var(--n-bg)}
  @container salary79 (max-width:520px){
    .sf79 .sf-sim,.sf79 .sf-stats,.sf79 .sf-inputs{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
    .sf79 .sf-inputs label:first-child,.sf79 .sf-stats>div:first-child{grid-column:1 / -1}
    .sf79 .sf-stat:first-child strong{font-size:1.62em}
    .sf79 .sf-piece,.sf79 .sf-stat{padding:10px 11px}
    .sf79 .sf-month,.sf79 .sf-heading strong{width:100%}
    .sf79 .sf-flow{gap:11px}
    .sf79 .sf-picker{grid-template-columns:1fr}
    .sf79 select{font-size:16px}
  }
  @container salary79 (max-width:285px){
    .sf79 .sf-inputs,.sf79 .sf-stats,.sf79 .sf-sim{grid-template-columns:minmax(0,1fr)}
    .sf79 .sf-month{grid-template-columns:36px minmax(0,1fr) 36px}
  }`;
  const line=(label,value,total=false)=>`<div class="sf-line${total?' sf-sum':''}"><span>${label}</span><b>${value}</b></div>`;
  const stat=(name,amount,text)=>`<div class="sf-stat"><div class="sf-caption">${name}</div><strong>${amount}</strong><div class="sf-caption">${text}</div></div>`;
  const field=(name,label,val)=>`<label>${label}<input type="number" data-sf-field="${name}" inputmode="decimal" value="${n(val)||''}" min="0" step="0.01" max="1000000000" placeholder="0"></label>`;
  function open(api){
    const c=api.company(),esc=api.esc;
    if(!c){api.toast('請先建立任職公司');return;}
    let y=+api.year(),m=+api.month();
    const d=api.dialog('智慧薪資預估',`<style>${css}</style><div class="sf79"></div>`);
    const host=d.querySelector('.sf79');
    const $=s=>host.querySelector(s);
    function draw(){
      const g=goalFor(api.state(),c,y,m);
      const current=monthData(api,c,y,m,g);
      const prev=recorded(api,c,...offset(y,m,-1)).total;
      const plan=annual(api,c,y,m,current);
      const cap=round(limit-current.extended);
      const bonus=plan.bonus;
      host.innerHTML=`<div class="sf-flow">
        <div class="sf-heading"><strong>${esc(c.name||'任職公司')}</strong><div class="sf-month">
          <button type="button" data-sf-back aria-label="上一個薪資月">‹</button>
          <input type="month" min="1900-01" max="2200-12" data-sf-date aria-label="預估薪資月份" value="${ym(y,m)}">
          <button type="button" data-sf-next aria-label="下一個薪資月">›</button></div></div>
        <div class="sf-caption">計薪期間　${esc(current.start)} 至 ${esc(current.end)}${api.locked?.(c.id,y,m)?'　·　已鎖定，試算不改動薪資單':''}</div>
        <div class="sf-stats" data-sf-stats></div>
        <div class="sf-piece">
          <div class="sf-label">實領組成</div>
          ${current.employed?`${line(current.isHourly?'基本薪資 · '+current.regular+' 小時':'基本薪資',money(current.base))}
          ${line('津貼及固定加項',delta(current.allowances))}
          ${line('加班費 · '+current.hours+' 小時',delta(current.overtime))}
          ${line('勞健保、預扣稅與固定扣項',delta(-current.deductions))}
          ${line('請假與全勤扣款',delta(-current.leave))}<div data-sf-total></div>`:'<div>本期早於到職日期，預估收入為零。</div>'}
          <div class="sf-caption sf-body">以公司預設項目、已登記加班與請假估算。加班轉補休的時數不重複計薪。未按到職首月天數比例折算，額外扣款可填入勞退自提等差額。</div>
        </div>
        <div class="sf-piece" data-sf-editor>
          <div class="sf-label">本月目標與試算調整</div>
          <div class="sf-inputs">${field('target','目標實領',g.target)}${field('extra','額外加項',g.extra)}${field('deduct','額外扣項',g.deduct)}</div>
          <div class="sf-gap" data-sf-gap aria-live="polite"></div>
          <div class="sf-caption sf-body">只調整這家公司的本月預估，不會寫入正式薪資單。未儲存的變更會在切換月份時清除。</div>
          <div role="status" class="sf-feedback"></div>
          <div class="sf-body"><button type="button" class="sf-go">儲存本月試算</button></div>
        </div>
        <div class="sf-piece" data-sf-case>
          <div class="sf-picker"><strong>再加班後的實領</strong><select aria-label="假設加班方式" data-sf-type>
          <option value="restday">休息日，單次出勤</option><option value="weekday">平日，每天 2 小時</option></select></div>
          <div class="sf-sim" data-sf-sim></div>
          <div class="sf-caption sf-body">以時薪 ${money(api.hourly(c,current.end))} 試算，未增加扣款或轉補休。僅供比較，不會新增出勤。</div>
        </div>
        <div class="sf-piece"><div class="sf-heading"><b>${m} 月延長工時</b><strong>${current.extended} / ${limit} h</strong></div>
          <div class="sf-bar ${cap<0?'sf-over':''}"><i style="width:${Math.min(100,Math.max(0,current.extended*100/limit))}%"></i></div>
          <div class="sf-caption">${cap<0?'超出參考值 '+(-cap):'距參考值尚有 '+cap} 小時。按自然月統計平日及休息日出勤，與上方計薪區間分開。</div>
        </div>
        <div class="sf-piece" data-sf-annual>
          <div class="sf-label">${y} 年度收入預測</div>
          ${line('已登錄 · '+plan.posted+' 個月',money(plan.paid))}
          <div data-sf-year></div>
          <div class="sf-caption sf-body">各月優先採薪資單實領，缺漏月份用預估值補足。僅計本公司，不含副業與投資。</div>
          <div class="sf-body">${field('bonus','另計年終實領',bonus)}</div>
          <label class="sf-inline"><input type="checkbox" data-sf-include>確認年終尚未入帳，另加至年度預測</label>
          <div class="sf-caption">${bonus==null?'此介面尚未儲存本年度年終規則，可填入預估實領。':'已帶入此介面儲存的年終試算。'}年終欄位僅供本次預覽。${root.SalaryMatePeriods?.threshold(y)?.known===false?'本年度門檻待核對。':''}</div>
          <details><summary>查看逐月來源</summary><div data-sf-rows></div></details>
        </div></div>`;
      const moneyInput=k=>$('[data-sf-field="'+k+'"]');
      const read=k=>clamp(moneyInput(k).value);
      const fields=['target','extra','deduct'];
      const getDraft=()=>Object.fromEntries(fields.map(k=>[k,read(k)]));
      const feedback=$('.sf-feedback');
      function refresh(){
        const {extra,deduct,target}=getDraft();
        const net=current.employed?round(current.net-current.extra+current.deduct+extra-deduct):0;
        const gap=round(target-net),hasActual=current.actual!==null;
        $('[data-sf-stats]').innerHTML=stat('本月預估實領',money(net),'加班 '+current.hours+' 小時')+
          stat('上月薪資單',money(prev),prev===null?'尚未登錄':'本月預估差額 '+delta(net-prev))+
          stat('本月薪資單',money(current.actual),!hasActual?'尚未登錄':(current.count>1?current.count+' 筆合計 · ':'')+'實領差額 '+delta(current.actual-net));
        if(current.employed){
          $('[data-sf-total]').innerHTML=(extra?line('額外加項',delta(extra)):'')+(deduct?line('額外扣項',delta(-deduct)):'')+line('預估實領',money(net),true);
          const scenarios=[2,4,8,10].map(h=>simulate(api,c,{...current,net},$('[data-sf-type]').value,h));
          $('[data-sf-sim]').innerHTML=scenarios.map(r=>`<div><span class="sf-caption">+${r.hours} h</span><b>${money(r.net)}</b><span class="sf-caption">${delta(r.increase)}</span></div>`).join('');
          const gapText=!target?'輸入目標實領，即可試算還需要的收入。':gap>0?'若扣款不變，尚需增加 '+money(gap)+' 收入。':gap===0?'預估剛好達標。':'預估超過目標 '+money(-gap)+'。';
          $('[data-sf-gap]').textContent=gapText;
        }else{
          $('[data-sf-editor]').hidden=true;
          $('[data-sf-case]').hidden=true;
        }
        const est=round(plan.estimate+(hasActual?0:net-current.net));
        const withBonus=$('[data-sf-include]').checked;
        const add=withBonus?read('bonus'):0;
        $('[data-sf-year]').innerHTML=line('其餘預估 · '+plan.planned+' 個月',money(est))+
          (withBonus?line('另計年終',delta(add)):'')+line(withBonus?'年度預測（另加年終）':'年度預測（未另加年終）',money(plan.paid+est+add),true)+
          (!withBonus&&read('bonus')>0?line('若年終尚未入帳，另計後為',money(plan.paid+est+read('bonus'))):'');
        $('[data-sf-rows]').innerHTML=plan.rows.map((r,i)=>line((i+1)+' 月　'+(r.actual!==null?'薪資單':r.employed?'預估':'未到職'),money(r.actual??(i+1===m?net:r.net)))).join('');
      }
      function change(year,month){
        if(year<1900||year>2200||month<1||month>12){$('[data-sf-date]').value=ym(y,m);return;}
        y=year;m=month;draw();
      }
      $('[data-sf-back]').onclick=()=>change(...offset(y,m,-1));
      $('[data-sf-next]').onclick=()=>change(...offset(y,m,1));
      $('[data-sf-date]').onchange=e=>{
        const value=e.target.value;
        if(/^\d{4}-\d\d$/.test(value))change(...value.split('-').map(Number));
        else e.target.value=ym(y,m);
      };
      for(const k of fields)moneyInput(k).oninput=()=>{
        feedback.textContent='變更尚未儲存';refresh();
      };
      $('[data-sf-type]').onchange=refresh;
      moneyInput('bonus').oninput=refresh;
      $('[data-sf-include]').onchange=refresh;
      $('.sf-go').onclick=()=>{
        for(const k of fields){
          const input=moneyInput(k);
          if(!input.checkValidity()){input.reportValidity();return;}
        }
        const draft=getDraft(),id=key(c,y,m);
        const saved=api.commit(state=>{
          state.sm79=state.sm79||{};
          const goals={...state.sm79.goals};
          if(Object.values(draft).some(Boolean))goals[id]=draft;
          else delete goals[id];
          state.sm79.goals=goals;
        });
        if(saved){feedback.textContent='本月試算已儲存';api.toast('已儲存 '+y+' 年 '+m+' 月試算');}
        else feedback.textContent='無法儲存，請檢查帳本或儲存空間。';
      };
      refresh();
    }
    draw();
  }
  root.SMForecast=Object.freeze({open,summary,monthData,annual,simulate});
})(window);
