/* Loaded synchronously before any of the three offline interfaces. */
(function (root) {
  'use strict';
  const doc = root.document;
  const find = selector => doc.querySelector(selector);
  let timer;
  function notify(message, error = false) {
    const ui = root.SalaryMateShell?.current;
    const toast = find(ui === 'v5' ? '#toast' : '#toastBox');
    if (!toast) return;
    const style = ui === 'v6' ? 'toast-box' : 'toast';
    toast.textContent = message;
    toast.className = style + (ui === 'v5' ? ' show' : ' visible') + (error ? ' error' : '');
    toast.setAttribute('role', error ? 'alert' : 'status');
    clearTimeout(timer);
    timer = setTimeout(() => { if (toast.textContent === message) toast.className = style; }, 4500);
  }

  async function save(action, report = notify) {
    if (!root.SalaryMateOfflineFile || !root.SalaryMateAndroid) {
      report('手機檔案服務無法使用，請重新開啟 App。', true);
      return false;
    }
    report('請選擇儲存位置，寫入後會核對檔案。');
    try {
      const result = await action();
      report('已儲存並驗證 ' + result.fileName);
      return true;
    } catch (error) {
      report(root.SalaryMateOfflineFile.messageFor(error), error?.code !== 'SAVE_CANCELLED');
      return false;
    }
  }

  // Only pass an intent to the next view. Never put a backup or a password in
  // a URL or in session storage. An empty first run can use the normal v5
  // file picker even for encrypted backups, with no automatic import.
  const moveKey = 'sm_android_import_once';
  let migrationRequested = false;
  doc.addEventListener('click', event => {
    if (!event.target.closest?.('#sm-android-migrate') || root.SalaryMateShell?.current) return;
    try {
      root.sessionStorage.setItem(moveKey, 'v5');
      root.SalaryMateShell.switchTo('v5');
    } catch {
      root.alert('請選擇 5.0 介面，從「設定 → 備份」匯入舊版帳本。');
    }
  });
  root.addEventListener('load', () => {
    let move;
    try {
      move = root.sessionStorage.getItem(moveKey);
      root.sessionStorage.removeItem(moveKey);
    } catch { return; }
    if (move !== 'v5' || root.SalaryMateShell?.current !== 'v5') return;
    setTimeout(() => {
      const input = find('input[type=file]#jsonImport');
      if (input && root.SalaryMateData?.importPayload) {
        migrationRequested = true;
        input.click();
      }
      else notify('請從「設定 → 備份」匯入舊版帳本。', true);
    }, 250);
  }, {once:true});

  // Some Android document providers label .json as generic binary or plain text.
  // Use ACTION_OPEN_DOCUMENT and the same extension/size/UTF-8 checks as Drive,
  // then send the file to the chosen layout's usual validation and review flow.
  doc.addEventListener('click', async event => {
    const input = event.target;
    if (!input.matches?.('input[type=file]#jsonFileInput,input[type=file]#jsonImport') ||
        !root.SalaryMateOfflineFile?.openBackup || typeof DataTransfer !== 'function' ||
        typeof root.Capacitor?.Plugins?.BackupFile?.openDocument !== 'function') return;
    event.preventDefault();
    try {
      const file = await root.SalaryMateOfflineFile.openBackup();
      if (!file || !input.isConnected) { migrationRequested = false; return; }
      const files = new DataTransfer();
      files.items.add(file);
      input.files = files.files;
      input.dispatchEvent(new Event('change', {bubbles:true}));
    } catch (error) {
      migrationRequested = false;
      if (input.isConnected) notify(root.SalaryMateOfflineFile.messageFor(error), error?.code !== 'OPEN_CANCELLED');
    }
  }, true);

  // All three interfaces can explicitly save a copy of the original offline site.
  doc.addEventListener('click', event => {
    const button = event.target.closest?.('[data-action="download-self-html"],[data-ss="download-self"]');
    if (!button) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const menu = find('#quickAddMenu');
    if (menu) menu.hidden = true;
    save(() => root.SalaryMateOfflineFile.save());
  }, true);
  root.print = async () => {
    // Android may lay out its WebView again after returning from the print
    // chooser. Snapshot only the text of the selected report before leaving it.
    const report = find('#smt-print > .annual-report');
    if (report) {
      try {
        const text = target => report.querySelector(target).textContent.trim();
        const rows = Array.from(report.querySelector('table').rows, row =>
          Array.from(row.cells, cell => cell.textContent.trim()));
        await root.Capacitor.Plugins.BackupFile.printAnnualReport({
          title:text('h2'), scope:text('p'), unit:text('caption'), note:text('.hint'), rows
        });
      } catch {
        throw Object.assign(new Error('無法開啟報表列印服務，請檢查手機列印設定。'), {friendly:true});
      } finally {
        root.dispatchEvent(new Event('afterprint'));
      }
      return;
    }
    try { await root.Capacitor.Plugins.BackupFile.printPage(); }
    catch { notify('無法開啟列印服務，請檢查手機列印設定。', true); }
  };

  const dirty = new WeakSet();
  doc.addEventListener('input', event => {
    const dialog = event.target.closest?.('#appModal[open],dialog.n79[open],dialog.sm-pay-dialog[open]');
    if (dialog && event.target.closest('form')) dirty.add(dialog);
  }, true);
  doc.addEventListener('close', event => dirty.delete(event.target), true);

  function back() {
    const shell = root.SalaryMateShell;
    if (!shell || doc.readyState === 'loading') return 'loading';
    for (const selector of ['smx-ui-chooser', '#sm-look-zoom-host']) {
      const dialog = find(selector)?.shadowRoot?.querySelector('dialog[open]');
      if (dialog) { dialog.close(); return 'handled'; }
    }
    if (root.SalaryMateReview?.isOpen()) {
      root.SalaryMateReview.close();
      return 'handled';
    }
    // Native Back should cancel the topmost shared v8 editor or review, even
    // in the classic layout. A busy sync operation may veto cancellation.
    const shared = [...doc.querySelectorAll('dialog.n79[open],dialog.sm-pay-dialog[open]')].at(-1);
    if (shared) {
      if (!shared.smToolsCanClose872 && dirty.has(shared) && !root.confirm('有尚未儲存的變更，確定放棄並返回嗎？')) return 'blocked';
      if (!shared.dispatchEvent(new Event('cancel', {cancelable:true}))) return 'blocked';
      if (shared.open) shared.close();
      return 'handled';
    }
    if (shell.current === 'v5') return null; // Delegate to the existing draft-aware handler.
    if (!shell.current) return 'exit';
    const cancel = find('#confirmModal[open] [data-action="close-confirm"]');
    if (cancel) { cancel.click(); return 'handled'; }
    const modal = find('#appModal[open]');
    if (modal) {
      if (dirty.has(modal) && !root.confirm('有尚未儲存的變更，確定放棄並返回嗎？')) return 'blocked';
      modal.querySelector('[data-action="close-modal"]')?.click();
      return 'handled';
    }
    const menu = find('#quickAddMenu:not([hidden]),#themeMenu:not([hidden])');
    if (menu) {
      menu.hidden = true;
      find('[aria-controls="' + menu.id + '"]')?.setAttribute('aria-expanded','false');
      return 'handled';
    }
    const home = find(shell.current === 'v6' ? '.nav-tab[data-tab="dashboard"]' : '#tabBar [data-nav="dashboard"]');
    if (home && !home.matches('.active,[aria-current="page"]')) {
      home.click();
      return 'handled';
    }
    return 'exit';
  }

  // The three layouts expand legacy values differently on read. For a settings
  // change or an estimate, use the original stored ledger as the base. Nothing
  // from the layout's payroll, leave or portfolio projection is part of the edit.
  let scope = null;
  function scopedSave(change, save) {
    if (scope || daily) throw Error('Nested ledger write');
    scope = change;
    try { return save(); } finally { scope = null; }
  }
  function applyScope(raw, merged) {
    const object = x => x && typeof x === 'object' && !Array.isArray(x);
    if (!scope || !object(raw) || !Array.isArray(raw.companies) ||
        !Array.isArray(raw.records) || !object(merged?.uiPreferences)) throw Error('Invalid ledger');
    raw.uiPreferences = merged.uiPreferences;
    raw.updatedAt = merged.updatedAt;
    if (!scope.estimate) return raw;
    const {estimate, classic} = scope;
    const sameCompany = x => x && String(x.companyId) === String(estimate.companyId);
    const company = raw.companies.find(c => c && String(c.id) === String(estimate.companyId));
    if (!company || (company.annualPayTables != null && !object(company.annualPayTables))) throw Error('Missing company');
    root.SMYearEnd871.remember(company, estimate.baseMode);
    const rows = raw.yearEndEstimates ??= [];
    if (!Array.isArray(rows)) throw Error('Invalid estimates');
    // Quick estimates and classic rules for the same year can coexist.
    const matches = row => sameCompany(row) && Number(row.year) === Number(estimate.year) &&
      (classic ? !!row.id : !row.id);
    let index = rows.findIndex(matches);
    if (classic && index < 0 && estimate.id) index = rows.findIndex(x => x?.id === estimate.id);
    if (index < 0) rows.push(estimate);
    else rows[index] = {...rows[index], ...estimate};
    return raw;
  }
  let daily = false;
  root.SalaryMateMobile = Object.freeze({
    configureMigration(form, state) {
      if (!migrationRequested) return;
      migrationRequested = false;
      // Full restore preserves both UI-specific year-end formats and preferences.
      // Never preselect it when any ledger is present, and never acknowledge
      // either restore confirmation on the user's behalf.
      if (localStorage.getItem('salarymate_v5_full_state') || state.companies.length || state.records.length) return;
      const advanced = form.querySelector('.backup-advanced');
      if (!advanced || !form.elements.restoreAck) return;
      advanced.open = true;
      form.elements.mode.value = 'restore';
      form.elements.restoreAck.checked = false;
      const title = doc.createElement('p');
      title.className = 'hint';
      title.textContent = '這是新版的空白帳本。完整還原會帶入舊帳本和偏好設定，舊 App 的資料不會更動。';
      form.prepend(title);
    },
    savePreferences(save) { return scopedSave({}, save); },
    saveEstimate(estimate, classic, save) { return scopedSave({estimate, classic}, save); },
    scoped() { return !!scope; },
    applyScope,
    captureDaily(api) {
      if (daily) return false;
      daily = true;
      try { return root.SMPerf83.capture(api); }
      finally { daily = false; }
    },
    capturingDaily() { return daily; },
    back,
    recordBackup() {
      const when = new Date().toISOString();
      try { localStorage.setItem('salarymate_android_backup_at', when); } catch { /* file was verified */ }
      return when;
    },
    lastBackup(fallback) {
      try {
        const local = localStorage.getItem('salarymate_android_backup_at');
        return local && (!fallback || Date.parse(local) > Date.parse(fallback)) ? local : fallback;
      } catch { return fallback; }
    },
    saveFile(content, mime, filename, showToast) {
      return save(() => root.SalaryMateAndroid.saveBlob(new Blob([content], {type:mime}), filename),
        (msg, error) => showToast(msg, error ? 'error' : 'normal'));
    },
    reviewImport(ledger, state, candidate, mode) {
      // One decision in the v8 difference viewer. Keep its conflict defaults,
      // explicit restore acknowledgement, stale-state check and snapshot flow.
      const result = root.SMMerge.review(state, candidate, mode);
      const panel = [...doc.querySelectorAll('dialog.n79[open] .sm-d')].at(-1);
      if (panel) {
        const info = doc.createElement('p');
        info.dataset.androidSummary = '';
        info.textContent = '這份備份包含 ' + ledger.companies.length + ' 家公司、' + ledger.records.length +
          ' 筆薪資、' + (ledger.stockPortfolio?.transactions?.length || 0) + ' 筆交易。';
        panel.prepend(info);
      }
      return result;
    }
  });
})(globalThis);
