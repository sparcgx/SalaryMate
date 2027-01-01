  function checkedPreferences(o={}) {
    return {
      enabled:o.enabled===true,
      intervalMinutes:[5,15,60].includes(o.intervalMinutes)?o.intervalMinutes:defaults.intervalMinutes,
      retention:[10,30,60].includes(o.retention)?o.retention:defaults.retention,
      shortcutEnabled:o.shortcutEnabled===true,
      shortcut:shortcuts.includes(o.shortcut)?o.shortcut:shortcuts[0],
      pin:o.pin!==false
    };
  }
  async function readOptions() {
    if (native) {
      const state = await native.featuresState();
      options = {...state.options,pin:true}; shortcutProblem = state.shortcutProblem;
    } else {
      try {options=checkedPreferences(JSON.parse(localStorage.getItem(optionKey)||'{}')||{});}
      catch {options={...defaults};}
    }
  }
  function settingsMarkup() {
    const box=(name,title)=>`<label class="smt-check"><input name="${name}" type="checkbox"${options[name]?' checked':''}>${title}</label>`;
    const keyboard=native?'啟用全域快捷鍵':'啟用頁面快捷鍵';
    const pick=(values,field,unit)=>values.map(n=>option(n,n+' '+unit,options[field])).join('');
    const devices = native ? '備份以 JSON 存放在指定資料夾。變更資料夾會立即停用自動備份，請重新勾選並儲存。'
      : '歷史版本只存於目前瀏覽器或 App，離開前景時會暫停。清除本機資料也會清除歷史版本。';
    return `<form id="desktopOptionsForm">
      <div class="smt-group">
        ${box('enabled','自動備份')}
        <p class="smt-hint">${devices} 只在執行期間排程，帳本沒有變動時不會新增版本。開啟後匯入前也會先備份。</p>
        ${native?`<div class="smt-folder"><span>${esc(options.directory||'尚未選擇資料夾')}</span>${btn('choose','選擇資料夾')}</div>`:''}
        <div class="smt-grid">
          ${select('備份間隔','intervalMinutes',pick([5,15,60],'intervalMinutes','分鐘'))}
          ${select('最多保留','retention',pick([10,30,60],'retention','份'))}
        </div>
        <p class="smt-hint">下次建立備份時，超過上限的舊版本會由最早的一份開始移除。備份包含個人財務資料，請妥善保管。</p>
      </div>
      <div class="smt-group">
        ${native?'':box('pin','在首頁顯示快捷登記')}
        ${box('shortcutEnabled',keyboard)}
        ${select('開啟快捷登記','shortcut',shortcuts.map(k=>option(k,k.replace('CommandOrControl','Ctrl / ⌘'),options.shortcut)).join(''))}
        ${native?'':'<p class="smt-hint">快捷鍵需外接或實體鍵盤，僅在本頁有效。部分組合可能由瀏覽器或作業系統保留。</p>'}
      </div>
      <div class="smt-buttons">${btn('apply','儲存設定',true)}${btn('history','查看歷史版本')}</div>
    </form>`;
  }
  async function settings() {
    await readOptions();
    let dirty=false, working=false;
    const discard=()=>!working && (!dirty || root.confirm('設定尚未儲存，確定放棄變更？'));
    const d=show(platform()+'設定',settingsMarkup(),async (key,d)=>{
      const form=d.querySelector('form'), f=form.elements;
      if (key==='history') {if(discard()){d.close();return open('backups');}return;}
      working=true;
      const submit=form.querySelector('[data-smt="apply"]');
      submit.disabled=true;
      try {
        if (key==='choose' && native) {
          if (options.enabled && !root.confirm('選擇資料夾後會暫停自動備份，直到重新儲存設定。要繼續嗎？')) return;
          const chosen=await native.chooseBackupDirectory();
          options={...chosen.options,pin:true}; schedule(); f.enabled.checked=false;
          form.querySelector('.smt-folder span').textContent=options.directory;
          status(d,'已選定資料夾。要排程備份，請勾選「自動備份」並儲存。');
          return;
        }
        if (key!=='apply') return;
        const next=checkedPreferences({enabled:f.enabled.checked,intervalMinutes:+f.intervalMinutes.value,
          retention:+f.retention.value,shortcutEnabled:f.shortcutEnabled.checked,shortcut:f.shortcut.value,
          pin:f.pin?.checked});
        if (native) {
          if (next.enabled && !options.directory) fail('請先選擇備份資料夾。');
          const {pin,...values}=next;
          const result=await native.configureFeatures(values);
          options={...result.options,pin:true}; shortcutProblem=result.shortcutProblem;
        } else {
          if (next.enabled) {
            if (!root.crypto?.subtle) fail('無法驗證備份。請使用安全連線或以 JSON 備份。');
            await database('readonly',()=>{});
          }
          localStorage.setItem(optionKey,JSON.stringify(next));
          options=next; refreshPin();
        }
        lastAttempt=0; savedRevision=-1; schedule(); dirty=false;
        status(d,shortcutProblem?'設定已儲存，快捷鍵註冊失敗。請選擇其他組合。':'已儲存設定。',!!shortcutProblem);
      } finally {working=false; submit.disabled=false;}
    });
    const form=d.querySelector('form');
    form.addEventListener('submit',e=>{e.preventDefault();e.stopPropagation();form.querySelector('[data-smt="apply"]').click();});
    form.addEventListener('input',()=>{dirty=true;status(d,'設定尚未儲存。');});
    d.querySelector('.n79-close').onclick=()=>{if(discard())d.close();};
    d.addEventListener('cancel',e=>{if(!discard())e.preventDefault();});
    d.smToolsCanClose872=discard;
    if (shortcutProblem) status(d,'快捷鍵註冊失敗，請選擇其他組合。',true);
  }
