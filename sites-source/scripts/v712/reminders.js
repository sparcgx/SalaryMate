/* SalaryMate · local reminders. No timers, remote calls or notification permission. */
;(function (root) {
  'use strict';
  const list = a => Array.isArray(a) ? a : [];
  const pad = n => String(n).padStart(2, '0');
  const localDay = d => d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate());
  const day = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) &&
    Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0,10) === x ? x : '';
  const shift = (x,n) => new Date(Date.parse(x) + n*86400000).toISOString().slice(0,10);
  const diff = (a,b) => Math.round((Date.parse(a) - Date.parse(b))/86400000);
  const dateLabel = x => +x.slice(5,7)+' 月 '+ +x.slice(8)+' 日';
  const amount = n => (+n).toLocaleString('zh-TW',{maximumFractionDigits:2});
  const todayFor = api => day(api?.today12?.()) || localDay(new Date());
  const exportKey = 'salarymate_json_export_date_12';
  // A download being requested does not prove the file was saved.
  function markExport() {
    try { root.localStorage.setItem(exportKey,todayFor(root.SM79api)); } catch {}
  }
  function lastExport(state, today) {
    const candidates = [];
    try { candidates.push(day(root.localStorage.getItem(exportKey))); } catch {}
    const raw = state.uiPreferences?.lastBackupAt;
    if (raw && Number.isFinite(new Date(raw).valueOf())) candidates.push(day(raw) || localDay(new Date(raw)));
    return candidates.filter(x => x && x <= today).sort().pop() || '';
  }
  const groups = {cutoff:'計薪截止',pay:'發薪與缺單',review:'薪資核對',hours:'延長工時',leave:'特休與補休'};
  function profile(store,id) {
    const p = list(store.profiles).find(p => p?.companyId === id) || {};
    const int = (n,lo,hi,def) => Number.isInteger(+n) && +n >= lo && +n <= hi ? +n : def;
    return {companyId:id, off:list(p.off).filter(x=>Object.hasOwn(groups,x)),
      payday:int(p.payday,0,31,0), offset:+p.offset === 1 ? 1 : 0,
      lead:int(p.lead,1,7,3), expiry:int(p.expiry,1,90,30), hours:int(p.hours,1,46,40)};
  }
  const backupInterval = store => [0,7,14,30,60,90].includes(store.backup) ? store.backup : 30;
  function scan(api) {
    const s = api.state() || {}, store = s.sm79?.reminders || {};
    const today = todayFor(api), year = +api.year(), month = +today.slice(5,7);
    const active = year === +today.slice(0,4);
    const c = api.company?.(), id = c?.id;
    const pref = profile(store,id), all = [], errors = [];
    const add = (group,key,due,route,m,title,info,cta,priority=1) => {
      const global = group === 'backup';
      if (!global && pref.off.includes(group)) return;
      const token = JSON.stringify([global ? null : id, group, key]);
      const mark = list(store.marks).find(x=>x?.key === token);
      const snoozed = day(mark?.until) > today;
      // Backup tasks recur even if no new export has been made.
      const done = !!day(mark?.done) && (!global || diff(today,mark.done) < backupInterval(store));
      all.push({key:token, group, due, route, title, info, cta, priority,
        detail:global ? {} : {companyId:id,year,month:m},
        hidden:snoozed || done, until:snoozed ? mark.until : ''});
    };
    const mine = rows => list(rows).filter(x=>x && x.companyId===id);
    if (id && Number.isInteger(year) && year>=1900 && year<2200) {
      const records = mine(s.records).filter(x=>+x.year===year);
      const logs = mine(s.overtimeLogs);
      const start = day(c.employmentStartDate);
      const schedule = [], overdue = [], reviews = [];
      for (let m=1; m<=12; m++) {
        if (api.locked?.(id,year,m)) continue;
        const slips = records.filter(x=>+x.month===m);
        const reviewed = r => r.reconciliation?.reviewed && api.valid(r);
        const end = day(api.period(c,year,m)?.end);
        if (!end || (start && end < start && !slips.length)) continue;
        const waiting = slips.filter(r=>!reviewed(r) && (day(r.payDate) || end) <= today);
        if (waiting.length) reviews.push({m,waiting});
        if (!active || (start && start>today)) continue;
        if (end>=today && diff(end,today)<=pref.lead && !(slips.length && slips.every(reviewed))) {
          add('cutoff',end,end,'calendar',m,m+' 月計薪截止',
            dateLabel(end)+' 結算，請確認本期加班與請假紀錄。','檢查出勤');
        }
        const explicit = slips.map(r=>day(r.payDate)).filter(Boolean).sort();
        if (explicit.length) {
          const next = explicit.find(date=>date>=today);
          if (next) schedule.push({m,date:next,src:'薪資單'});
        } else if (pref.payday) {
          // Only project payment dates explicitly enabled for this company.
          const last = new Date(Date.UTC(year,m+pref.offset,0)).getUTCDate();
          const date = new Date(Date.UTC(year,m-1+pref.offset,Math.min(last,pref.payday))).toISOString().slice(0,10);
          if (start && date<start) continue;
          if (date>=today) schedule.push({m,date,src:'自訂發薪日'});
          else if (!slips.length && diff(today,date)<=31) overdue.push({m,date});
        }
      }
      const upcoming = schedule.sort((a,b)=>a.date.localeCompare(b.date))[0];
      if (upcoming && diff(upcoming.date,today)<=pref.lead) {
        const {date,m,src} = upcoming;
        add('pay',['due',date,m],date,'payroll',m,m+' 月薪資預計入帳',dateLabel(date)+' 發薪，依據'+src+'。','查看薪資');
      }
      if (overdue.length) {
        const {m,date} = overdue.at(-1);
        add('pay',['missing',date,m],date,'payroll',m,m+' 月尚未登錄薪資單',
          '自訂發薪日為 '+dateLabel(date)+'。若已收到薪資單，可補登資料。','前往薪資',0);
      }
      if (reviews.length) {
        const {m} = reviews.at(-1);
        const count = reviews.reduce((n,r)=>n+r.waiting.length,0);
        add('review',[year,reviews.map(r=>[r.m,r.waiting.length])],'','payroll',m,count+' 張薪資單待核對',
          year+' 年 '+reviews.map(r=>r.m).join('、')+' 月有未確認或金額有差異的薪資單。','前往核對',0);
      }
      if (active && (!start || start<=today)) {
        const ym=year+'-'+pad(month);
        const hours=logs.reduce((sum,r)=>String(r.date).startsWith(ym+'-') && day(r.date) &&
          ['weekday','restday','weekend'].includes(r.type) && Number.isFinite(+r.hours) && +r.hours>0 ? sum+(+r.hours) : sum,0);
        if (hours>=pref.hours) {
          const status = hours>46 ? '已超過' : hours===46 ? '已達' : '接近';
          add('hours',[ym,status],'','calendar',month,'本月延長工時 '+amount(hours)+' 小時',
            '按自然月加總已登錄工時，'+(hours<40?'已達自訂門檻，參考值為 46 小時。':status+' 46 小時參考值。'),'查看出勤',hours>=46?0:1);
        }
        if (!pref.off.includes('leave')) {
          try {
            const q=api.annual12?.(c,today);
            // Native quota end is exclusive. Credit expiry below is inclusive.
            const last=day(q?.end) && shift(q.end,-1);
            if (last>=today && diff(last,today)<=pref.expiry && +q.remaining>0 && q.configured!==false && q.limited!==false) {
              add('leave',['annual',last],last,'leave',month,'本期特休剩餘 '+amount(q.remaining)+' 天',
                '本期至 '+dateLabel(last)+'，請確認排休或結轉安排。','查看特休');
            }
          } catch { errors.push('特休'); }
          try {
            const credits=mine(s.compTimeCredits);
            if (credits.length && root.SM79Time?.ledger) {
              const leaves=mine(s.leaveRecords).filter(l=>l.type==='compensatory' && l.compTimeLinked && l.status==='confirmed')
                .map(l=>({...l,compTimeEntries:api.entries12(l,c)}));
              const ledger=root.SM79Time.ledger({credits,logs,leaves,today,settlements:mine(s.compTimeSettlements)});
              if (list(ledger.violations).length) errors.push('補休');
              else {
                const due=ledger.rows.filter(r=>!list(r.issues).length && r.remaining>0 && day(r.credit.earnedAt) && r.credit.earnedAt<=today &&
                  day(r.credit.expiresAt)>=today && diff(r.credit.expiresAt,today)<=pref.expiry);
                const first=due.map(r=>r.credit.expiresAt).sort()[0];
                if (first) {
                  const amountDue=due.filter(r=>r.credit.expiresAt===first).reduce((v,r)=>v + +r.remaining,0);
                  add('leave',['comp',first],first,'comptime',month,amount(amountDue)+' 小時補休即將到期',
                    '最近一批可用至 '+dateLabel(first)+'，已扣除使用及折現時數。','補休帳本');
                }
              }
            }
          } catch { errors.push('補休'); }
        }
      }
    }
    const interval=backupInterval(store);
    if (interval && [s.records,s.overtimeLogs,s.leaveRecords,s.compTimeCredits,s.stockPortfolio?.transactions].some(rows=>list(rows).length)) {
      const last=lastExport(s,today);
      if (!last || diff(today,last)>=interval) add('backup',[last,interval],'','backup',month,'備份所有公司資料',
        (last?'距上次匯出已有 '+diff(today,last)+' 天。':'尚無 JSON 匯出紀錄。')+'匯出後請確認檔案已儲存。','管理備份',2);
    }
    all.sort((a,b)=>a.priority-b.priority || (a.due || '9999').localeCompare(b.due || '9999'));
    return {all,c,year,active,today,errors,pref,interval};
  }
  function items(api) {
    try { return scan(api).all.filter(r=>!r.hidden); }
    catch { return []; }
  }

  const css = `
  dialog.n79 .rem12{display:grid;gap:14px;color:var(--n-ink);line-height:1.5;overflow-wrap:anywhere}
  .rem12 *{box-sizing:border-box;min-width:0}
  .rem12 .rm-banner{display:grid;gap:5px;padding:16px 18px;border-radius:15px;border:1px solid var(--n-line);
    background:linear-gradient(120deg,color-mix(in srgb,var(--sv-a,#8bbecd) 14%,var(--n-bg)),var(--n-card) 60%,color-mix(in srgb,var(--sv-d,#8cdac4) 18%,var(--n-card)))}
  .rem12 .rm-banner strong{font-size:1.2rem}
  .rem12 .rm-note{font-size:.89rem;color:var(--n-muted);line-height:1.6}
  .rem12 .rm-flex{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .rem12 .rm-stack{display:grid;gap:10px}
  .rem12 .rm-card{display:grid;gap:7px;padding:15px;border:1px solid var(--n-line);border-radius:14px;background:var(--n-card)}
  .rem12 .rm-card b{font-size:1rem;line-height:1.45}
  .rem12 .rm-chip{font-size:.8rem;font-weight:700;padding:3px 9px;border-radius:10px;background:color-mix(in srgb,var(--n-accent) 12%,var(--n-card))}
  .rem12 .rm-card .rm-flex:last-child{margin-top:5px}
  .rem12 .rm-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
  .rem12 .rm-fields label{display:grid;gap:6px;align-content:start;font-size:.91rem}
  .rem12 .rm-switch{display:flex;align-items:center;gap:7px;padding:6px 8px 6px 0;cursor:pointer}
  dialog.n79 .rem12 :is(button,select,input[type=number]){background:var(--n-card);color:var(--n-ink);font:inherit;line-height:1.3;border:1px solid var(--n-line);min-height:42px;padding:8px 12px;border-radius:10px;box-shadow:none;margin:0;max-width:100%}
  dialog.n79 .rem12 :is(input[type=number],select){width:100%;font-size:1rem}
  dialog.n79 .rem12 input[type=checkbox]{height:19px;width:19px;accent-color:var(--n-accent);margin:0}
  dialog.n79 .rem12 button{cursor:pointer;font-size:.9rem;font-weight:650}
  dialog.n79 .rem12 button:hover{border-color:var(--n-accent)}
  dialog.n79 .rem12 button:is([aria-pressed=true],[data-rem12=save]){background:var(--n-accent);color:var(--n-on);border-color:transparent}
  dialog.n79 .rem12 button[data-rem12=go]{margin-right:auto;background:color-mix(in srgb,var(--n-accent) 12%,var(--n-card))}
  dialog.n79 .rem12 :focus-visible{outline:2px solid var(--n-accent);outline-offset:2px}
  @media(max-width:550px){
    .rem12 .rm-fields{grid-template-columns:minmax(0,1fr)}
    .rem12 .rm-card,.rem12 .rm-banner{padding:12px}
    dialog.n79 .rem12 button{flex:1 1 auto;padding:8px;font-size:.88rem}
  }`;

  const choices=(opts,value)=>opts.map(([n,label])=>`<option value="${n}"${value===n?' selected':''}>${label}</option>`).join('');
  function settings({pref:p,interval,c}) {
    const number=(name,label,min,max)=>`<label>${label}<input type="number" inputmode="numeric" required min="${min}" max="${max}" step="1" name="${name}" value="${p[name]}"></label>`;
    return `<form class="rm-stack">
      ${c?.id?`<div class="rm-card">
        <b>這家公司的提醒</b>
        <div class="rm-flex">${Object.entries(groups).map(([key,label])=>`<label class="rm-switch"><input type="checkbox" name="toggle_${key}" ${p.off.includes(key)?'':'checked'}>${label}</label>`).join('')}</div>
        <div class="rm-fields">
          <label>自訂每月發薪日<select name="payday">${choices([[0,'只依薪資單入帳日'],...Array.from({length:31},(_,i)=>[i+1,'每月 '+(i+1)+' 日'])],p.payday)}</select></label>
          <label>發薪月份<select name="offset">${choices([[0,'計薪當月'],[1,'計薪次月']],p.offset)}</select></label>
        </div>
        <div class="rm-note">自訂日期僅用於提醒。若當月無該日，改用月底。已填寫的入帳日優先，只有設定自訂日期才提醒缺單。</div>
        <div class="rm-fields">
          ${number('lead','截止與發薪提前天數（1–7）',1,7)}
          ${number('expiry','休假期限提前天數（1–90）',1,90)}
          ${number('hours','每月延長工時提醒門檻（1–46 小時）',1,46)}
        </div>
      </div>`:''}
      <div class="rm-card">
        <b>所有公司共用</b>
        <div class="rm-fields"><label>JSON 備份提醒<select name="backup">${choices([[0,'關閉'],...[7,14,30,60,90].map(n=>[n,'每 '+n+' 天'])],interval)}</select></label></div>
      </div>
      <div class="rm-flex"><button type="submit" data-rem12="save">儲存設定</button><button type="button" data-rem12="pending">取消</button></div>
    </form>`;
  }
  function open(api) {
    const d=api.dialog('智慧提醒中心',`<style>${css}</style><div class="rem12"></div>`);
    const out=d.querySelector('.rem12'), esc=api.esc;
    let page='pending', data, visible=[];
    function button(action,text,attr='') {
      return `<button type="button" data-rem12="${action}" ${attr}>${text}</button>`;
    }
    function paint(message='') {
      try { data=scan(api); }
      catch { out.textContent='無法讀取提醒，請先確認目前的公司與資料。'; return; }
      const {all,c,year,today,active,errors}=data;
      const pending=all.filter(a=>!a.hidden), history=all.filter(a=>a.hidden);
      const archive=page==='history';
      visible=archive?history:pending;
      const tabs=[['pending','待辦 '+pending.length],['history','已處理 '+history.length],['settings','提醒設定']];
      const subtitle=!c?.id?'請先選擇公司。':active?'依目前公司及年度整理，切換公司可查看其他提醒。':'目前只顯示本年度的核對事項與共用備份。切回今年可查看到期提醒。';
      function card(r,i) {
        const tag=archive?(r.until?'延至 '+dateLabel(r.until):'已完成'):r.due?diff(r.due,today)<0?'待補登':r.due===today?'今天':dateLabel(r.due):'';
        return `<div class="rm-card" data-i="${i}">
          <div class="rm-flex"><span class="rm-chip">${groups[r.group] || '共用備份'}</span><span class="rm-note">${tag}</span></div>
          <b>${esc(r.title)}</b><div class="rm-note">${esc(r.info)}</div>
          <div class="rm-flex">${archive?button('restore','恢復提醒'):button('go',r.cta)+button('snooze','明天提醒')+button('done','完成')}</div>
        </div>`;
      }
      out.innerHTML=`<div class="rm-banner">
        <strong>${esc(c?.name || '所有公司')} · ${esc(year)} 年</strong>
        <div class="rm-note">${subtitle}</div>
        ${errors.length?`<div class="rm-note">請確認${errors.join('、')}帳本，暫時無法計算到期提醒。</div>`:''}
      </div>
      <div class="rm-flex">${tabs.map(([k,label])=>button(k,label,`aria-pressed="${k===page}"`)).join('')}</div>
      <div role="status" class="rm-note" ${message?'':'hidden'}>${esc(message)}</div>
      ${page==='settings'?settings(data):`<div class="rm-stack">
        ${visible.length?visible.map(card).join(''):`<div class="rm-card">${archive?'目前沒有暫緩或已完成的提醒。':'目前沒有待辦事項。'}</div>`}
      </div>
      <div class="rm-note">只在開啟 SalaryMate 時顯示。完成僅隱藏本次提醒，不會核對薪資或修改原始紀錄。已處理清單只保留仍符合條件的項目。</div>`}`;
    }
    function commit(update,msg,target) {
      const ok=api.commit(s=>{
        s.sm79 ||= {};
        if (!s.sm79.reminders || typeof s.sm79.reminders!=='object' || Array.isArray(s.sm79.reminders)) s.sm79.reminders={};
        const store=s.sm79.reminders;
        update(store);
      });
      if (!ok) {
        const status=out.querySelector('[role=status]');
        status.hidden=false;
        status.textContent='未能儲存變更，請再試一次。';
        status.scrollIntoView?.({block:'nearest'});
        return;
      }
      page=target || page;
      paint(msg);
      out.querySelector('button[aria-pressed=true]')?.focus({preventScroll:true});
    }
    out.addEventListener('click',e=>{
      const button=e.target.closest('button[data-rem12]');
      if (!button) return;
      const action=button.dataset.rem12;
      if (['settings','pending','history'].includes(action)) {
        page=action;
        paint();
        out.querySelector('button[aria-pressed=true]')?.focus({preventScroll:true});
        return;
      }
      const item=visible[button.closest('[data-i]')?.dataset.i];
      if (!item) return;
      if (action==='go') { d.close(); api.go12(item.route,item.detail); return; }
      if (!['restore','snooze','done'].includes(action)) return;
      const today=todayFor(api);
      commit(store=>{
        const marks=list(store.marks).filter(x=>x?.key && x.key!==item.key && (day(x.done) || day(x.until)>today));
        if (action!=='restore') marks.push(action==='snooze'?{key:item.key,until:shift(today,1)}:{key:item.key,done:today});
        store.marks=marks.slice(-180);
      },{restore:'已恢復提醒。',snooze:'已延至明天，屆時仍符合條件才會顯示。',done:'已完成，可在「已處理」恢復提醒。'}[action]);
    });
    out.addEventListener('submit',e=>{
      e.preventDefault();
      const fields=e.target.elements, id=data.c?.id;
      commit(store=>{
        store.backup=+fields.backup.value;
        if (!id) return;
        const p={companyId:id,off:Object.keys(groups).filter(key=>!fields["toggle_"+key].checked)};
        for (const key of ['payday','offset','lead','expiry','hours']) p[key]=+fields[key].value;
        store.profiles=[...list(store.profiles).filter(x=>x?.companyId && x.companyId!==id),p];
      },'提醒設定已儲存。','pending');
    });
    paint();
    return d;
  }
  root.SMRemind12=Object.freeze({open,items,markExport});
})(window);
