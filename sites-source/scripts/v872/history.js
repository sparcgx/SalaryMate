  // Web/file/WebView history uses IndexedDB to avoid competing for the
  // localStorage ledger quota. Index rows and payloads commit (or abort) together.
  const dbName = 'SalaryMate.history.1';
  const recordLists = ['companies','records','overtimeLogs','leaveRecords','investmentRecords',
    'compTimeCredits','compTimeSettlements','yearEndEstimates','salaryAdjustments'];
  const reasonTitles = {manual:'手動',auto:'自動','before-import':'匯入前'};
  const dbError = '無法使用本機歷史版本，請確認儲存權限，或先另存 JSON。';
  let taking = false, lastAttempt = 0, savedRevision = -1, generation = 0;
  function validate(text) {
    let data;
    try { data = JSON.parse(text); } catch {fail('備份內容無法解析。');}
    if (data?.schemaVersion !== 15 || recordLists.some(key=>!Array.isArray(data[key])) ||
        !Array.isArray(data.stockPortfolio?.assets) || !Array.isArray(data.stockPortfolio?.transactions)) {
      fail('帳本結構或版本不符，已停止操作。請保留原始資料。');
    }
    return data;
  }
  async function snapshot() {
    ensureRead();
    await root.SalaryMateStorage?.flush?.();
    ensureRead();
    // Use the shell's canonical ledger, not a second conversion of the
    // current interface. This also preserves fields the open UI doesn't own.
    const text = root.SalaryMateShell.backupText872(api.state());
    validate(text);
    return text;
  }
  async function checksum(bytes) {
    if (!root.crypto?.subtle) fail('此環境無法驗證備份。請改用安全連線或另存 JSON。');
    const digest = await root.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
  }
  function database(mode, operation) {
    return new Promise((resolve,reject)=>{
      let openRequest, ended = false;
      try {openRequest = root.indexedDB.open(dbName,1);}
      catch {reject(Object.assign(Error(dbError),{friendly:true}));return;}
      const abort = err => {ended=true; reject(err || Object.assign(Error(dbError),{friendly:true}));};
      openRequest.onblocked = ()=>abort();
      openRequest.onupgradeneeded = ()=>{
        const db = openRequest.result;
        db.createObjectStore('entries',{keyPath:'id',autoIncrement:true});
        db.createObjectStore('payloads');
      };
      openRequest.onerror = ()=>abort(openRequest.error);
      openRequest.onsuccess = ()=>{
        const db = openRequest.result;
        if (ended) {db.close();return;}
        db.onversionchange=()=>db.close();
        let result;
        try {
          const tx = db.transaction(['entries','payloads'],mode);
          tx.oncomplete=()=>resolve(result);
          tx.onabort=()=>abort(tx.error);
          operation(tx.objectStore('entries'),tx.objectStore('payloads'),value=>{result=value;},tx);
        } catch(e) {abort(e);}
        finally {db.close();}
      };
    });
  }
  async function storeHistory(data,reason,epoch) {
    const {exportInfo, updatedAt, ...content} = validate(data);
    const summary = Object.fromEntries(recordLists.map(key=>[key,content[key].length]));
    summary.transactions = content.stockPortfolio.transactions.length;
    summary.assets = content.stockPortfolio.assets.length;
    const bytes = new TextEncoder().encode(data);
    const sha256 = await checksum(bytes);
    const digest = await checksum(new TextEncoder().encode(JSON.stringify(content)));
    const entry = {createdAt:new Date().toISOString(),size:bytes.byteLength,reason,sha256,digest,summary};
    if (epoch!==generation) fail('帳本已清除，已停止備份。');
    return database('readwrite',(entries,payloads,result,tx)=>{
      const request = entries.getAll();
      request.onsuccess=()=>{
        if (epoch!==generation || !canRead()) {tx.abort();return;}
        const rows = request.result;
        const last = rows.at(-1);
        const write = () => {
          const insert=entries.add(entry);
          insert.onsuccess=()=>{
            entry.id = insert.result;
            const saved=payloads.add(data,entry.id);
            saved.onsuccess=()=>{
              const check=payloads.get(entry.id);
              check.onsuccess=()=>{
                if (check.result !== data) {tx.abort();return;}
                for (const row of rows.slice(0,Math.max(0,rows.length+1-options.retention))) {
                  entries.delete(row.id); payloads.delete(row.id);
                }
                result({verified:true,entry});
              };
            };
          };
        };
        if (reason==='auto' && last?.digest===digest) {
          const previous=payloads.get(last.id);
          previous.onsuccess=()=>{
            try {
              const {exportInfo,updatedAt,...old}=validate(previous.result);
              if (JSON.stringify(old)===JSON.stringify(content)) {result({skipped:true});return;}
            } catch { /* Replace a damaged most-recent copy on the next save. */ }
            write();
          };
        } else write();
      };
    });
  }
  async function historyRows() {
    if (native) return (await native.backupHistory()).entries;
    return database('readonly',(entries,payloads,result)=>{
      const request=entries.getAll(); request.onsuccess=()=>result(request.result.reverse());
    });
  }
  async function retrieve(id) {
    let value;
    if (native) {
      const saved=await native.readBackup(id);
      if (!saved.verified) fail('歷史版本驗證失敗，已停止還原。');
      value=saved.data;
    } else {
      const [row,text] = await database('readonly',(entries,payloads,result)=>{
        const item=entries.get(+id), contents=payloads.get(+id);
        contents.onsuccess=()=>result([item.result,contents.result]);
      });
      if (!row || typeof text!=='string' || row.sha256!==await checksum(new TextEncoder().encode(text))) {
        fail('歷史版本已不存在或內容損壞，帳本保持不變。');
      }
      value=text;
    }
    validate(value);
    return value;
  }
  function removeLocal(id) {
    return database('readwrite',(entries,payloads)=>{
      if (id===null) {entries.clear();payloads.clear();}
      else {entries.delete(+id);payloads.delete(+id);}
    });
  }
  function clearHistory() {
    if (native) return;  // Never delete independent user-selected files.
    generation++; clearTimeout(timer); savedRevision=-1;
    options={...defaults};
    try {localStorage.removeItem(optionKey);} catch {}
    void removeLocal(null).catch(()=>notify('帳本已清除，無法清除本機歷史版本，請檢查儲存權限。'));
  }
  async function capture(reason) {
    if (taking) fail('備份處理中，請稍後重試。');
    taking=true;
    const epoch=generation;
    try {
      const marker=revision;
      const data=await snapshot();
      if (epoch!==generation) fail('帳本已清除，已停止備份。');
      const result=native?await native.backupSnapshot({data,reason}):await storeHistory(data,reason,epoch);
      if (!result.verified && !result.skipped) fail('備份無法通過驗證，未套用變更。');
      lastFailure=''; savedRevision=marker;
      return result;
    } finally {taking=false;}
  }
  function schedule() {
    clearTimeout(timer);
    if (!disposed && options.enabled) timer=root.setTimeout(tick,options.intervalMinutes*60000);
  }
  async function tick() {
    if (disposed || !options.enabled || (!native && doc.hidden)) {schedule();return;}
    if (!taking && revision!==savedRevision && canRead() && Date.now()-lastAttempt>=options.intervalMinutes*60000) {
      lastAttempt=Date.now();
      try {await capture('auto');}
      catch(e) {
        if (!lastFailure) notify('自動備份未完成。'+errorText(e));
        lastFailure=errorText(e);
      }
    }
    schedule();
  }
  async function beforeImport() {
    if (!options.enabled) return;
    try {await capture('before-import');}
    catch(e) {fail('匯入前備份失敗，已停止匯入。'+errorText(e));}
  }
  async function saveJson(text) {
    const name='SalaryMate_backup_'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'.json';
    if (android() && root.SalaryMateMobile?.saveFile)
      return root.SalaryMateMobile.saveFile(text,'application/json',name,notify);
    if (android() && root.SalaryMateAndroid?.saveBlob)
      return root.SalaryMateAndroid.saveBlob(new Blob([text],{type:'application/json'}),name);
    const a=doc.createElement('a');
    const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
    a.download=name; a.href=url; doc.body.append(a); a.click(); a.remove();
    root.setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  const formatWhen = time => new Date(time).toLocaleString('zh-TW',{hour12:false});
  function historyItem(item) {
    const {id,reason,createdAt,summary,size}=item;
    return `<li data-backup-id="${esc(id)}">
        <div><b>${esc(formatWhen(createdAt))} · ${esc(reasonTitles[reason] || '備份')}</b>
        <small>公司 ${+summary.companies} 家 · 薪資 ${+summary.records} 筆 · 交易 ${+summary.transactions} 筆 · ${Math.ceil(size/1024)} KB</small></div>
        <div class="smt-buttons">
          ${btn('restore','預覽還原')}${btn('merge','合併比對')}${native?'':btn('export','另存 JSON')+btn('remove','刪除')}
        </div>
      </li>`;
  }
  async function historyPanel() {
    await readOptions();
    const detail=native?options.directory || '請到桌面設定選擇備份資料夾。'
      :'歷史版本只存在此瀏覽器或 App。清除資料、移除 App 或更換檔案位置可能無法取回，請定期另存 JSON。';
    const d=show('自動備份與歷史版本',`<section id="desktopBackupPanel">
      <p class="smt-intro">自動備份${options.enabled?'已開啟':'已關閉'} · 每 ${options.intervalMinutes} 分鐘 · 保留 ${options.retention} 份</p>
      <p class="smt-hint">${esc(detail)}</p>
      <div class="smt-buttons">${btn('save','立即備份',true)}${btn('options','備份設定')}${btn('refresh','重新整理')}${native?'':btn('current','另存目前帳本 JSON')}</div>
      <div class="smt-history" aria-live="polite">讀取中…</div></section>`,async (key,d,button)=>{
      const id=button.closest('[data-backup-id]')?.dataset.backupId;
      if (key==='options') {d.close();return open('options');}
      if (key==='refresh') return refresh();
      if (key==='current') return saveJson(await snapshot());
      if (key==='save') {
        if (native && !options.directory) fail('請先到備份設定選擇資料夾。');
        const saved=await capture('manual');
        await refresh();
        status(d,saved.cleanupPending?'已驗證新備份。部分舊檔仍需手動清理。':'已儲存並驗證這份備份。');
        return;
      }
      if (!id) return;
      if (key==='remove' && !native) {
        if (root.confirm('刪除這份歷史版本？目前帳本和其他版本會保留。')) {
          await removeLocal(id); await refresh(); status(d,'已刪除這份歷史版本。');
        }
        return;
      }
      const value=await retrieve(id);
      if (!current(d)) return;
      if (key==='export') return saveJson(value);
      if (key==='restore' || key==='merge') {
        ensureRead();
        const file=new File([value],'SalaryMate_history.json',{type:'application/json'});
        d.close(); await root.SMMerge.launch8(file,key==='merge'?'merge':'pull');
      }
    });
    let ticket=0;
    async function refresh() {
      const n=++ticket;
      try {
        const rows=await historyRows();
        if (current(d) && n===ticket) {
          d.querySelector('.smt-history').innerHTML=rows.length?`<ol>${rows.map(historyItem).join('')}</ol>`:
            '<p class="smt-empty">目前沒有歷史版本。按「立即備份」建立第一份。</p>';
          status(d,lastFailure,!!lastFailure);
        }
      } catch(e) {
        if (n!==ticket || !current(d)) return;
        d.querySelector('.smt-history').textContent='暫時無法載入備份清單。';
        status(d,native?errorText(e):dbError,true);
      }
    }
    await refresh();
  }
