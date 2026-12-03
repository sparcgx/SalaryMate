// Loaded before the three-interface shell, in the same isolated app origin.
(() => {
  'use strict';
  const native = window.SalaryMateDesktop;
  const stateKey = 'salarymate_v5_full_state';
  const actionKey = 'salarymate_windows_pending_action';
  const rawGet = Storage.prototype.getItem;
  const readStored = () => rawGet.call(localStorage, stateKey);
  let backupTimer;
  let disposed = false;
  let saved = null;

  async function backup() {
    try {
      const {options} = await native.featuresState();
      if (disposed || !options.enabled) return;
      const data = readStored();
      if (data && data !== saved) {
        const result = await native.backupSnapshot({data, reason: 'auto'});
        if (result.skipped || result.verified) saved = data;
      }
    } catch (error) {
      console.warn('自動備份暫未完成', error.message);
    }
  }
  async function schedule() {
    try {
      const {options} = await native.featuresState();
      if (!disposed && options.enabled) {
        backupTimer = setTimeout(async () => { await backup(); if (!disposed) schedule(); }, options.intervalMinutes * 60000);
      }
    } catch (error) { console.warn('無法讀取自動備份設定', error.message); }
  }
  const stop = native.onDesktopAction(action => {
    if (window.SalaryMateShell?.current === 'v5') return;
    if (document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])') &&
        !window.confirm('要離開目前的編輯畫面，前往 5.0 介面的桌面工具嗎？')) return;
    sessionStorage.setItem(actionKey, action);
    window.SalaryMateShell?.switchTo('v5');
  });
  window.addEventListener('pagehide', () => { disposed = true; clearTimeout(backupTimer); stop(); }, {once:true});
  window.addEventListener('load', () => {
    const ui = window.SalaryMateShell?.current;
    if (ui === 'v5') {
      const pending = sessionStorage.getItem(actionKey);
      sessionStorage.removeItem(actionKey);
      if (pending) window.SalaryMateDesktopFeatures?.openAction(pending);
      return;
    }
    if (ui ? document.querySelector('#mainViewport > *') : document.querySelector('[data-sx-pick]')) {
      native.contentReady().catch(() => {});
      if (ui) schedule();
    }
  }, {once:true});
})();
