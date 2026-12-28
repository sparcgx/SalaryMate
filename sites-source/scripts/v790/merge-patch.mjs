/** The original importer still owns decoding, migration and validation. */
const one=(s,from,to)=>{
 const a=s.indexOf(from);
 if(a<0||a!==s.lastIndexOf(from))throw Error('Missing or ambiguous import anchor '+from.slice(0,58));
 return s.slice(0,a)+to+s.slice(a+from.length);
};
function shell(s){
 s=one(s,'  function commitImport(mode) {','  function commitImport(mode, kept) {');
 s=one(s,'    if (pendingMarket && market()) { try { market().importSettings(pendingMarket, replace); } catch (err) { /* 設定格式不對就略過 */ } }\n    pendingMarket = null;','    if (pendingImport && !replace && window.SMMerge) window.SMMerge.filterRaw(pendingImport,kept);');
 s=one(s,'    commitImport: commitImport,',`    commitImport: commitImport,
    finishImport: function(ok,mode){
      if(ok&&pendingMarket&&market())try{market().importSettings(pendingMarket,/^(replace|restore)$/.test(mode));}catch(error){}
      committedImport=null;pendingImport=null;pendingMarket=null;
    },`);
 return s;
}
function classic(s){
 s=one(s,'    const commitBackupImport = imported => {','    const commitBackupImport = (imported,mode,kept) => {');
 s=one(s,`      const before = clone(state);
      state = imported;
      restoreUiPreferences();
      if (!saveState(true)) {
        state = before;`,`      const before = clone(state);
      let undoSnapshot;
      try {
        undoSnapshot = window.SMMerge.checkpoint(state);
        window.SalaryMateShell?.commitImport?.(mode, kept);
      } catch (err) {
        releaseOperationLock(lock,false);
        window.SalaryMateShell?.finishImport?.(false,mode);
        undoSnapshot?.();
        toast('無法保留匯入前快照，未變更帳本。請檢查可用空間。','error');
        return;
      }
      state = imported;
      restoreUiPreferences();
      if (!saveState(true)) {
        window.SalaryMateShell?.finishImport?.(false,mode);
        undoSnapshot();
        state = before;`);
 s=one(s,`      releaseOperationLock(lock, true);
      restoreUiPreferences();`,`      window.SalaryMateShell?.finishImport?.(true,mode);
      releaseOperationLock(lock, true);
      restoreUiPreferences();`);
 const a=s.indexOf('      ui.confirmAction = () => {',s.indexOf('    const showBackupPreview = imported => {'));
 const b=s.indexOf('      refresh();\n    };',a);
 if(a<0||b<0||!s.slice(a,b).includes('commitBackupImport(planned.next)'))throw Error('Missing backup confirmation');
 s=s.slice(0,a)+`      ui.confirmAction = async () => {
        if (!planned || button.disabled) return;
        if (JSON.stringify(state) !== baseline) return showValidationSummary(form, '目前資料已變更，請重新選擇備份檔。');
        const mode=form.elements.mode.value;
        button.disabled=true;
        try{
          const review=await window.SMMerge.review(state,planned.next,mode);
          if(!review||!form.isConnected)return;
          if(mode!==form.elements.mode.value||JSON.stringify(state)!==baseline)throw Error('資料或選項已變更，請重新匯入。');
          const candidate=review.result;
          // Recheck linked rows after choosing local values for individual conflicts.
          validateBackupCollections(candidate);
          const companies=new Map(candidate.companies.map(c=>[c.id,c]));
          const ledger=window.SalaryMateCompTime.ledger({
            credits:candidate.compTimeCredits,settlements:candidate.compTimeSettlements,logs:candidate.overtimeLogs,
            leaves:candidate.leaveRecords.map(row=>({...row,compTimeEntries:computeLeaveDateEntries(row,companies.get(row.companyId)||null)}))
          });
          if(ledger.violations.length)throw Error('所選補休來源或餘額不一致，請重新檢查。');
          if(mode!=='restore'){
            const months=new Set(candidate.records.map(r=>JSON.stringify([r.companyId,r.year,r.month])));
            if(months.size!==candidate.records.length)throw Error('同公司及月份有多筆薪資，請重新檢查。');
            window.SalaryMateStocks.validate(candidate.stockPortfolio);
          }
          commitBackupImport(candidate,mode,review.kept);
        }catch(error){showValidationSummary(form,error.message||'未套用備份，請檢查資料。');}
        finally{if(form.isConnected)button.disabled=mode==='restore'&&!form.elements.restoreAck.checked;}
      };
`+s.slice(b);
 s=one(s,"    const clearData = () => confirm('清除全部本機資料',",`    window.SMMerge?.register(async file=>{
      const previous=document.getElementById('backupImportForm');
      await importJson(file);
      const form=document.getElementById('backupImportForm');
      if(!form||form===previous)return;
      const radio=form.querySelector('input[name="mode"][value="restore"]');
      if(!radio)return;
      radio.closest('details').open=true;
      radio.checked=true;radio.dispatchEvent(new Event('change',{bubbles:true}));
    });
    const clearData = () => confirm('清除全部本機資料',`);
 s=one(s,`      if (!ok) { restoreUiPreferences(); renderAll(); return; }
      ui.search = '';`,`      if (!ok) { restoreUiPreferences(); renderAll(); return; }
      window.SMMerge?.clear();
      ui.search = '';`);
 return s;
}
function current(s){
 const a=s.indexOf("            if (ui.importMode === 'merge') {",s.indexOf("} else if (e.target.id === 'jsonFileInput') {"));
 const b=s.indexOf('            } else {\n              state = incoming;',a);
 const c=s.indexOf("            if(marketSettings && typeof marketSettings",b);
 if(a<0||b<0||c<0)throw Error('Missing JSON import anchor');
 // Stage the unchanged native merge routines without altering state before confirmation.
 const staging=s.slice(a,b).replace("if (ui.importMode === 'merge')","if (importChoice === 'merge')").replaceAll('state.','candidate.').replace('state={...state,stockPortfolio:{...candidate.stockPortfolio}};', 'candidate={...state,stockPortfolio:{...state.stockPortfolio}};');
 if(!staging.includes('candidate={...state')||staging.includes('state='))throw Error('Unexpected merge assignment');
 s=s.slice(0,a)+`            const fromSnapshot=file===snapshotInput79;
            const importChoice=fromSnapshot?'replace':ui.importMode;
            for(const seq of [incoming.companies,incoming.records,incoming.leaveRecords,incoming.overtimeLogs,incoming.compTimeCredits,incoming.compTimeSettlements,incoming.stockPortfolio.assets,incoming.stockPortfolio.transactions]){
              const ids=seq.map(x=>x.id).filter(Boolean);
              if(ids.length!==new Set(ids).size){showToast('備份含重複識別碼，請先確認來源。','error');return;}
            }
            let candidate=incoming;
`+staging+`            }
            const review=await window.SMMerge.review(state,candidate,importChoice);
            if(!review)return;
            if(state!==previousState||(!fromSnapshot&&ui.importMode!==importChoice)||localStorage.getItem(STORAGE_KEY)!==loadedLedgerText){
              showToast('帳本已變更，請重新開啟備份檔。','error');return;
            }
            validateLedgerFile(review.result);
            let undoSnapshot;
            try {
              undoSnapshot=window.SMMerge.checkpoint(previousState);
              state=review.result;
              if(importChoice!=='merge'){
                restoreCalendarPreferences(state.uiPreferences);
                ui.companyFilter=state.companies.some(c=>c.id===state.uiPreferences.companyFilter)?state.uiPreferences.companyFilter:'ALL';
              }
              window.SalaryMateShell?.commitImport?.(importChoice,review.kept);
              if(!saveToStorage())throw Error('save');
              window.SalaryMateShell?.finishImport?.(true,importChoice);
            }catch(err){
              state=previousState;
              Object.assign(ui,previousView);
              window.SalaryMateShell?.finishImport?.(false,importChoice);
              undoSnapshot?.();
              showToast(undoSnapshot?'備份未寫入，已保留原帳本。':'無法保留匯入前快照，未變更帳本。請檢查可用空間。','error');return;
            }
`+s.slice(c);
 s=one(s,"      document.addEventListener('change', async (e) => {",`      let snapshotInput79;
      window.SMMerge?.register(file=>{
        const picker=document.getElementById('jsonFileInput'), transfer=new DataTransfer();
        transfer.items.add(file);picker.files=transfer.files;
        snapshotInput79=picker.files[0];
        picker.dispatchEvent(new Event('change',{bubbles:true}));
      });
      document.addEventListener('change', async (e) => {`);
 s=one(s,`            state = createEmptyState();
            saveToStorage();
            renderApp();
            showToast('已清空本機所有資料');`,`            const beforeClear=state;
            state = createEmptyState();
            if(!saveToStorage()){state=beforeClear;renderApp();return;}
            window.SMMerge?.clear();
            renderApp();
            showToast('已清空本機所有資料');`);
 s=one(s,"window.SalaryMateMarket?.importSettings(marketSettings,ui.importMode!=='merge')","window.SalaryMateMarket?.importSettings(marketSettings,importChoice!=='merge')");
 s=one(s,"成功\${ui.importMode === 'merge' ? '合併' : '還原'}備份檔","成功\${importChoice === 'merge' ? '合併' : '還原'}備份檔");
 return s;
}
export function patchMerge(input,v){
 const cr=input.includes('\r\n');
 const s=input.replace(/\r\n/g,'\n');
 const output=v==='shell'?shell(s):Number(v)===5?classic(s):current(s);
 return cr?output.replace(/\n/g,'\r\n'):output;
}
