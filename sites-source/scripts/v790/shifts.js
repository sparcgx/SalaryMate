/* Attendance workspace shared by SalaryMate 5, 6 and 7. */
(function (root) {
  'use strict';
  const pad=n=>String(n).padStart(2,'0');
  const key=(y,m)=>y+'-'+pad(m);
  const DAY=86400000;
  const epoch=d=>Date.parse(d+'T00:00:00Z');
  const iso=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(epoch(d))&&new Date(epoch(d)).toISOString().slice(0,10)===d;
  const uid=()=>root.crypto?.randomUUID?.()||Date.now().toString(36)+'_'+Math.random().toString(36).slice(2);
  const list=a=>Array.isArray(a)?a:[];
  const names={auto:'依班表建議',weekday:'平日',restday:'休息日',holiday:'假日',spring:'春節'};
  const modes={day:'固定日班',night:'固定夜班',four:'四班二輪',two:'做二休二',custom:'自訂循環'};
  const validSchedule=v=>v&&Object.hasOwn(modes,v.mode)&&iso(v.anchor)&&/^[日夜休]{1,56}$/.test(v.cycle);
  const profile=(s,id)=>list(s.sm79?.shifts).find(x=>x?.companyId===id)||{};
  function saveProfile(s,id,patch){
    const core=s.sm79??={};
    core.shifts=[...list(core.shifts).filter(p=>p?.companyId!==id),{...profile(s,id),companyId:id,...patch}];
  }
  function shift(schedule,date){
    if(!validSchedule(schedule)||!iso(date))return '';
    if(['day','night'].includes(schedule.mode))return [0,6].includes(new Date(epoch(date)).getUTCDay())?'休':schedule.mode==='day'?'日':'夜';
    const c=schedule.cycle;
    return c[((epoch(date)-epoch(schedule.anchor))/DAY%c.length+c.length)%c.length];
  }
  function shiftFor(s,id,d){return shift(profile(s,id).schedule,d)}
  function scope(api,c,date){
    const [yr,mo]=date.split('-').map(Number);
    for(const n of [mo,mo+1]){
      const y=yr+(n>12?1:0),m=n>12?1:n;
      const p=api.period(c,y,m);
      if(p&&p.start<=date&&date<=p.end)return {month:key(y,m),locked:api.locked(c.id,y,m)};
    }
    return null;
  }
  function monthDays(api,c,y,m,schedule){
    const state=api.state();
    const gov=new Map(list(root.SalaryMateReference?.govRows?.(y)||root.SalaryMateReferenceData?.calendar?.[y]).map(([d,off,note])=>[d,{off:!!off,note:String(note||'')}]));
    const logs=list(state.overtimeLogs).filter(x=>x.companyId===c.id);
    const absences=list(state.leaveRecords).filter(x=>x.companyId===c.id&&x.status!=='cancelled');
    return Array.from({length:new Date(Date.UTC(y,m,0)).getUTCDate()},(_,i)=>{
      const date=key(y,m)+'-'+pad(i+1),dow=new Date(epoch(date)).getUTCDay(),weekend=dow===6||dow===0;
      const g=gov.get(date),national=!!g?.off&&(!weekend||!!g.note&&!/^(週六|週日|星期六|星期日|休息日|例假日|放假日|週末)$/.test(g.note));
      const leave=absences.some(x=>{
        const a=x.startDate||x.date,b=x.endDate||a;
        if(x.durationMode!=='range'&&(x.durationMode||a===b))return a===date;
        return a<=date&&date<=b&&(x.includeWeekends||!(g?.off??weekend));
      });
      const on=shift(schedule,date),p=scope(api,c,date);
      const blocked=!p?'未歸期':p.locked?'已鎖定':logs.some(x=>x.date===date)?'有加班':'';
      const type=national?'holiday':on?on==='休'?'restday':'weekday':(g?.off??weekend)?'restday':'weekday';
      return {date,dow,on,type,national,leave,blocked,note:g?.note||'',unknown:!g,period:p?.month};
    });
  }
  function quick(days,kind){
    return days.filter(d=>!d.blocked&&!d.leave&&!d.national&&(
      kind==='sat'?d.dow===6:kind==='work'?d.on&&d.on!=='休':d.dow>0&&d.dow<6&&d.on!=='休'
    )).map(d=>d.date);
  }
  function plan(api,c,days,selected,form){
    const entries=[],issues=[],hours=Number(form.hours);
    if(!Number.isFinite(hours)||hours<0.5||hours>24||!Number.isInteger(hours*2))issues.push('請輸入 0.5～24 小時，以半小時為單位。');
    if(!Object.hasOwn(names,form.type))issues.push('請重新選擇加班類型。');
    if(!selected.size)issues.push('請先點選日期。');
    let special=false;
    const chosen=days.filter(d=>selected.has(d.date));
    if(chosen.length!==selected.size)issues.push('選取日期不在當月。');
    for(const d of chosen){
      const type=form.type==='auto'?d.type:form.type;
      const hourlyRate=Math.round(1000*Number(form.rate===''?api.hourly(c,d.date):form.rate))/1000;
      if(d.blocked)issues.push(d.date+' '+d.blocked);
      if(!Number.isFinite(hourlyRate)||hourlyRate<=0)issues.push('請設定有效的時薪基準。');
      if(type==='restday'&&hours>12)issues.push('休息日最多 12 小時。');
      if(d.leave||d.national)special=true;
      entries.push({companyId:c.id,date:d.date,type,hours,hourlyRate,customRate:1.34,note:String(form.note||'').trim().slice(0,160)});
    }
    return {entries,issues:[...new Set(issues)],special};
  }
  const signature=r=>JSON.stringify([r.id,r.companyId,r.date,r.type,Number(r.hours),Number(r.hourlyRate),Number(r.customRate||1.34),r.note||'']);
  function storeBatch(api,c,entries){
    const logs=entries.map(r=>({...r,id:'ot_'+uid()}));
    return api.commit(s=>{
      s.overtimeLogs.push(...logs);
      saveProfile(s,c.id,{undo:logs.map(signature)});
    });
  }
  function undoCheck(api,c){
    const state=api.state(),sigs=list(profile(state,c.id).undo);
    if(!sigs.length)return {message:'尚無可復原的批次。'};
    const matches=new Set(sigs);
    const rows=state.overtimeLogs.filter(x=>x.companyId===c.id&&matches.has(signature(x)));
    const ids=new Set(rows.map(x=>x.id));
    if(rows.length!==sigs.length||ids.size!==rows.length||rows.length>31||state.overtimeLogs.filter(x=>ids.has(x.id)).length!==rows.length)return {message:'上批紀錄已異動，請逐筆確認。'};
    if(list(state.compTimeCredits).some(x=>ids.has(x.sourceId)))return {message:'上批有紀錄已轉補休，請先處理補休來源。'};
    if(rows.some(r=>scope(api,c,r.date)?.locked!==false))return {message:'上批含已鎖定或無法歸期的日期。'};
    return {ids};
  }
  function undo(api,c){
    const {ids}=undoCheck(api,c);
    return !!ids&&api.commit(s=>{
      s.overtimeLogs=s.overtimeLogs.filter(o=>!ids.has(o.id));
      saveProfile(s,c.id,{undo:[]});
    });
  }


  const css=`
  .smb79{--b-weak:color-mix(in srgb,var(--n-accent) 8%,var(--n-bg));color:var(--n-ink);min-width:0;line-height:1.5;container:sb79 / inline-size;overflow-wrap:anywhere}
  .smb79 *{box-sizing:border-box;min-width:0}
  .smb79 [hidden]{display:none!important}
  .smb79 .sb-top,.smb79 .sb-row,.smb79 .sb-body,.smb79 .sb-meta,.smb79 .sb-pair,.smb79 .sb-grid{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
  .smb79 .sb-top,.smb79 .sb-meta{justify-content:space-between}
  .smb79 .sb-meta{margin:8px 0}
  .smb79 .sb-row{margin:10px 0}
  .smb79 label{display:block;font-size:.88rem;font-weight:600}
  .smb79 label>input,.smb79 label>select{display:block;width:100%;margin-top:4px}
  .smb79 :is(button,input,select){appearance:auto;margin:0;font:inherit;font-size:.92rem;min-height:39px;color:var(--n-ink);max-width:100%;background:var(--n-card);border:1px solid var(--n-line);border-radius:10px;padding:7px 10px;box-shadow:none}
  .smb79 [type=checkbox]{min-height:0;width:18px;height:18px;vertical-align:middle;accent-color:var(--n-accent)}
  .smb79 button{cursor:pointer;font-weight:600}
  .smb79 button:hover:enabled{border-color:var(--n-accent)}
  .smb79 button:focus-visible{outline:2px solid var(--n-accent);outline-offset:1px}
  .smb79 button:disabled{cursor:not-allowed;opacity:.58}
  .smb79 button.sb-main,.smb79 button[aria-pressed=true]{background:var(--n-accent);border-color:var(--n-accent);color:var(--n-on)}
  .smb79 .sb-body{display:grid;align-items:start;gap:14px}
  .smb79 .sb-pair{display:grid;align-items:end;grid-template-columns:1fr 1fr;margin:10px 0}
  .smb79 .sb-wrap{margin:14px 0;padding:12px;border:1px solid var(--n-line);border-radius:14px;background:var(--n-bg)}
  .smb79 .sb-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;text-align:center;margin:8px 0}
  .smb79 .sb-grid .sb-day{display:flex;min-height:54px;padding:4px 0;align-items:center;justify-content:center;flex-direction:column;gap:1px;line-height:1.3;font-size:.95rem}
  .smb79 .sb-day span{font-size:.69rem;line-height:1.4;white-space:normal}
  .smb79 .sb-day[data-off]:not([aria-pressed=true]){background:var(--b-weak)}
  .smb79 .sb-day[aria-pressed=true]{text-decoration:underline;text-underline-offset:2px}
  .smb79 .sb-hours{display:flex;gap:5px;margin:7px 0 10px}
  .smb79 .sb-hours button{flex:1;padding-inline:0}
  .smb79 .sb-hint{margin:6px 0;color:var(--n-muted);font-weight:400;font-size:.82rem}
  .smb79 .sb-kpi{padding:12px;background:var(--b-weak);border-radius:10px;margin-bottom:8px}
  .smb79 .sb-list{max-height:210px;overflow-y:auto;font-size:.86rem}
  .smb79 .sb-item{padding:6px 1px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px;border-top:1px solid var(--n-line)}
  .smb79 .sb-tip:not(:empty){margin:8px 0;padding:8px;border-left:3px solid var(--n-accent);background:var(--b-weak);font-size:.86rem}
  .smb79 details>summary{cursor:pointer;font-size:.94rem;font-weight:600}
  .smb79 button[data-cmd=save]{width:100%;margin-top:10px;min-height:44px}
  @container sb79 (min-width:660px){.smb79 .sb-body{grid-template-columns:1.16fr 1fr;gap:20px}}
  @container sb79 (max-width:410px){.smb79 .sb-grid{gap:3px}.smb79 .sb-wrap{padding:9px}.smb79 button{font-size:.83rem;padding-inline:7px}.smb79 input,.smb79 select{font-size:1rem}.smb79 .sb-day span{font-size:.66rem}.smb79 .sb-grid .sb-day{min-height:47px;border-radius:7px}}
  `;
  function open(api){
    const c=api.company(), esc=api.esc;
    if(!c?.id){api.toast('請先建立並選擇任職公司。');return;}
    const prefs=()=>profile(api.state(),c.id);
    let y=+api.year(),m=+api.month();
    if(!(m>=1&&m<=12))m=new Date().getMonth()+1;
    let saved=prefs().schedule;
    let chosen=new Set(),currentDays=[],previous='',selectedProfile='';
    const opt=obj=>Object.entries(obj).map(([key,value])=>`<option value="${key}">${value}</option>`).join('');
    const btn=(cmd,t,main='')=>`<button type="button" data-cmd="${cmd}" class="${main}">${t}</button>`;
    const dia=api.dialog('批次加班與排班',`<div class="smb79"><style>${css}</style>
      <div class="sb-top"><b>${esc(c.name)}</b>
        <div class="sb-row">${btn('prev','‹ 上月')}<input data-s="month" type="month" min="1900-01" max="2199-12" aria-label="出勤月份" value="${key(y,m)}">${btn('next','下月 ›')}</div>
      </div>
      <details class="sb-wrap"><summary data-s="caption">班表設定</summary>
        <div class="sb-pair"><label>班別<select data-s="mode">${opt(modes)}</select></label><label>循環第一天<input data-s="anchor" type="date" value="${key(y,m)}-01"></label></div>
        <label data-s="cycle-box">循環順序<input data-s="cycle" type="text" maxlength="56" autocomplete="off"></label>
        <p class="sb-hint" data-s="explain"></p>
        <div class="sb-row">${btn('schedule','儲存班表','sb-main')}${btn('reset','清除班表')}</div>
        <div class="sb-tip" role="status" data-s="schedmsg"></div>
      </details>
      <div class="sb-body"><section>
        <b>選擇加班日期</b>
        <div class="sb-row">${btn('week','平日')}${btn('sat','週六')}${btn('work','依班表上班日')}${btn('clear','清空')}</div>
        <div class="sb-grid" data-s="calendar"></div>
        <p class="sb-hint">日、夜、休表示班別。快速選取會略過放假日、請假、已有加班及鎖定日期。一般週六可用「週六」選取。</p>
        <div class="sb-tip" data-s="msg" role="status"></div>
      </section><section>
        <b>加班設定</b>
        <div class="sb-pair"><label>加班類型<select data-s="type">${opt(names)}</select></label>
        <label>每日時數<input data-s="hours" type="number" min=".5" max="24" step=".5" value="2" inputmode="decimal"></label></div>
        <div class="sb-hours">${[1,1.5,2,3,4,8,10].map(n=>btn('h'+n,n+'h')).join('')}</div>
        <label>時薪（元）<input type="number" data-s="rate" step=".001" min="0.001" inputmode="decimal" placeholder="依公司基準自動帶入"></label>
        <label style="margin-top:8px">備註<input data-s="note" maxlength="160" type="text" placeholder="選填"></label>
        <details class="sb-wrap"><summary>常用加班範本</summary>
          <label>已存範本<select data-s="tpl"></select></label>
          <div class="sb-row">${btn('use','套用')}${btn('delete','刪除')}</div>
          <label>新增範本名稱<input data-s="tplname" maxlength="28" type="text" placeholder="例如：夜班支援"></label>
          <p class="sb-hint">儲存類型、時數和備註，套用後時薪依公司基準帶入。</p>
          ${btn('add','儲存範本')}
          <div class="sb-tip" data-s="tplmsg" role="status"></div>
        </details>
        <div data-s="preview"></div>
        <label data-s="warn"><span><input data-s="ack" type="checkbox"> 已確認所選放假日或請假日確有加班，時段沒有衝突。</span></label>
        <div class="sb-tip" data-s="result" role="alert"></div>
        ${btn('save','確認新增','sb-main')}
      </section></div>
      <div class="sb-wrap" data-s="undo-panel"></div>
    </div>`);
    const host=dia.querySelector('.smb79'),el=k=>host.querySelector('[data-s="'+k+'"]'),cmd=k=>host.querySelector('[data-cmd="'+k+'"]');
    const set=(k,msg)=>{el(k).textContent=msg};
    const commit=(fn,sink)=>{if(api.commit(fn))return true;set(sink,'儲存未完成，請確認帳本狀態。');return false};
    function scheduleUI(reset){
      const mode=el('mode').value,fixed=mode==='day'||mode==='night';
      el('anchor').disabled=fixed;
      el('cycle-box').hidden=fixed;
      if(reset)el('cycle').value=({day:'日',night:'夜',four:'日日休休夜夜休休',two:'日日休休',custom:''})[mode];
      set('explain',fixed?'固定班預設週一至週五上班，週六、日休息。':'循環第一天對應第一格，向前及向後重複。可編輯範例，最多 56 天，每天輸入「日」「夜」或「休」。請依實際輪班順序確認。');
      set('caption','班表設定 · '+(validSchedule(saved)?modes[saved.mode]:'尚未設定'));
      cmd('work').disabled=!validSchedule(saved);
      cmd('reset').disabled=!validSchedule(saved);
    }
    if(validSchedule(saved)){el('mode').value=saved.mode;el('anchor').value=saved.anchor;el('cycle').value=saved.cycle}
    scheduleUI(!validSchedule(saved));
    function templates(){
      const items=list(prefs().templates).filter(x=>x&&Object.hasOwn(names,x.type));
      el('tpl').innerHTML=items.length?items.map((x,i)=>`<option value="${i}">${esc(x.title)} · ${esc(x.hours)}h</option>`).join(''):'<option>尚無範本</option>';
      cmd('use').disabled=cmd('delete').disabled=!items.length;
      return items;
    }
    let items=templates();
    function renderUndo(){
      const n=list(prefs().undo).length;
      const status=undoCheck(api,c);
      el('undo-panel').hidden=!n;
      el('undo-panel').innerHTML=`<div class="sb-top"><b>上一批 · ${n} 筆</b>${status.ids?btn('undo','復原上一批'):''}</div><div class="sb-hint">${esc(status.message||'只會移除上次批次新增的加班紀錄。')}</div><div data-s="umsg" role="status"></div>`;
    }


    function data(){
      return {type:el('type').value,hours:el('hours').value,rate:el('rate').value,note:el('note').value};
    }
    const fingerprint=(days,p)=>JSON.stringify([days.filter(d=>chosen.has(d.date)),p.entries]);
    function preview(){
      set('result','');
      const p=plan(api,c,currentDays,chosen,data());
      previous=fingerprint(currentDays,p);
      const byDate=new Map(currentDays.map(d=>[d.date,d]));
      const total=p.entries.reduce((n,e)=>n+e.hours,0);
      const rows=p.entries.map(o=>{
        const d=byDate.get(o.date);
        const badges=[d.leave?'有假單':'',d.national?d.note||'放假日':'',d.blocked].filter(Boolean).join(' · ');
        return `<div class="sb-item"><span>${o.date.slice(5).replace('-','/')} · ${names[o.type]} ${o.hours}h</span><span>時薪 $${o.hourlyRate} · ${d.period||'未歸期'}</span>${badges?'<b>'+esc(badges)+'</b>':''}</div>`;
      }).join('');
      el('preview').innerHTML=`<div class="sb-kpi" aria-live="polite"><strong>${p.entries.length} 天 · ${total} 小時</strong>
      <div class="sb-hint">預覽日期、類型、時薪與歸屬薪資月份。請依實際出勤確認日別。</div></div>
      <div class="sb-list">${rows}</div>`;
      if(p.issues.length&&chosen.size)set('result',p.issues.join('　'));
      el('warn').hidden=!p.special;
      cmd('save').disabled=!!p.issues.length||(p.special&&!el('ack').checked);
      cmd('save').textContent=chosen.size?'確認新增 '+chosen.size+' 筆':'請選擇日期';
    }
    function paint(message=''){
      el('month').value=key(y,m);
      currentDays=monthDays(api,c,y,m,saved);
      const offset=(currentDays[0].dow+6)%7;
      const buttons=currentDays.map(d=>{
        const badge=d.blocked||(d.leave?'有假單':d.national?'放假':d.on?d.on+'班':names[d.type]);
        const label=d.date+' '+[d.on?d.on+'班':'',d.note,badge].filter(Boolean).join(' ');
        return `<button type="button" class="sb-day" data-at="${d.date}" aria-label="${esc(label)}" title="${esc(label)}" aria-pressed="${chosen.has(d.date)}" ${d.blocked?'disabled':''} ${d.type!=='weekday'?'data-off':''}>${Number(d.date.slice(-2))}<span>${esc(badge==='休班'?'休':badge)}</span></button>`;
      }).join('');
      el('calendar').innerHTML=Array.from('一二三四五六日').map(w=>'<small>'+w+'</small>').join('')+'<i></i>'.repeat(offset)+buttons;
      const noData=currentDays.some(d=>d.unknown);
      set('msg',[message,noData?'本月部分日期缺少政府日曆，請確認放假日。':''].filter(Boolean).join(' '));
      el('ack').checked=false;
      for(const node of host.querySelectorAll('.sb-hours button'))node.setAttribute('aria-pressed',String(Number(el('hours').value)===Number(node.dataset.cmd.slice(1))));
      preview();renderUndo();
    }
    function move(yy,mm){
      if(!Number.isInteger(yy)||!Number.isInteger(mm)||yy<1900||yy>2199||mm<1||mm>12){
        el('month').value=key(y,m);return;
      }
      if(y===yy&&m===mm)return;
      y=yy;m=mm;chosen.clear();paint();
    }
    host.addEventListener('change',e=>{
      const what=e.target.dataset.s;
      if(what==='mode'){scheduleUI(true);set('schedmsg','')}
      if(what==='month'){const [yy,mm]=e.target.value.split('-').map(Number);move(yy,mm)}
      if(what==='ack'||what==='type')preview();
    });
    host.addEventListener('input',e=>{
      if(['hours','rate','type','note'].includes(e.target.dataset.s)){
        for(const node of host.querySelectorAll('.sb-hours button'))node.setAttribute('aria-pressed',String(Number(el('hours').value)===Number(node.dataset.cmd.slice(1))));
        preview();
      }
    });
    host.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b||b.disabled||!host.contains(b))return;
      const action=b.dataset.cmd||'',date=b.dataset.at;
      if(date){
        if(chosen.has(date))chosen.delete(date);else chosen.add(date);
        b.setAttribute('aria-pressed',String(chosen.has(date)));el('ack').checked=false;preview();return;
      }
      if(action==='next'||action==='prev'){
        const dt=new Date(Date.UTC(y,m-1+(action==='next'?1:-1),1));
        move(dt.getUTCFullYear(),dt.getUTCMonth()+1);
      }else if(action==='clear'){chosen.clear();paint()}
      else if(['week','sat','work'].includes(action)){
        chosen=new Set(quick(currentDays,action));paint(chosen.size?'':'本月沒有符合條件的日期。');
      }else if(/^h\d/.test(action)){el('hours').value=action.slice(1);paint()}
      else if(action==='schedule'||action==='reset'){
        const mode=el('mode').value;
        const schedule=action==='reset'?null:{mode,anchor:el('anchor').value||key(y,m)+'-01',cycle:el('cycle').value.trim()};
        if(schedule&&!validSchedule(schedule))return set('schedmsg','請輸入有效日期，循環使用 1～56 個「日」「夜」「休」。');
        if(!commit(s=>saveProfile(s,c.id,{schedule}),'schedmsg'))return;
        saved=schedule;scheduleUI(false);paint();
        set('schedmsg',schedule?'班表已儲存，既有紀錄保持不變。':'已清除班表，既有紀錄保持不變。');
      }else if(action==='add'){
        const title=el('tplname').value.trim(),f=data(),hours=Number(f.hours);
        if(!title||items.some(x=>x.title===title))return set('tplmsg','請輸入尚未使用的名稱。');
        if(!Number.isInteger(hours*2)||hours<.5||hours>(f.type==='restday'?12:24))return set('tplmsg','請檢查加班時數。');
        if(items.length>=20)return set('tplmsg','最多儲存 20 個範本。');
        const next=[{title,hours,type:f.type,note:f.note},...items];
        if(!commit(s=>saveProfile(s,c.id,{templates:next}),'tplmsg'))return;
        el('tplname').value='';items=templates();set('tplmsg','已儲存範本。');
      }else if(action==='delete'){
        const index=el('tpl').selectedIndex;
        if(!commit(s=>saveProfile(s,c.id,{templates:items.filter((_,i)=>i!==index)}),'tplmsg'))return;
        items=templates();set('tplmsg','範本已刪除。');
      }else if(action==='use'){
        const x=items[el('tpl').selectedIndex];if(!x)return;
        for(const name of ['hours','type','note'])el(name).value=x[name]??'';
        el('rate').value='';paint();set('tplmsg','範本已套用，請確認日期及時數。');
      }else if(action==='save'){
        const now=monthDays(api,c,y,m,prefs().schedule),p=plan(api,c,now,chosen,data());
        if(previous!==fingerprint(now,p)){saved=prefs().schedule;paint();return set('result','資料已變更，請重新檢查預覽。')}
        if(p.issues.length||p.special&&!el('ack').checked)return preview();
        if(!storeBatch(api,c,p.entries))return set('result','儲存未完成，請確認帳本狀態。');
        chosen.clear();paint();set('result','已新增 '+p.entries.length+' 筆，可在下方復原本批。');api.toast('已新增 '+p.entries.length+' 筆加班');
      }else if(action==='undo'){
        const {message}=undoCheck(api,c);if(message)return set('umsg',message);
        if(!undo(api,c))return set('umsg','復原未完成，請確認帳本狀態。');
        chosen.clear();paint('已復原上次批次新增的紀錄。');api.toast('已復原上一批加班');
      }
    });
    paint();
  }
  root.SMShifts=Object.freeze({open,shiftFor});
})(window);
