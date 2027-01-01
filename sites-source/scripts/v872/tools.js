// Shared renderer for the three SalaryMate interfaces. Native operations stay in
// the preload bridge. All ledger changes go through the current view's forms.
(function (root) {
  'use strict';
  const doc = root.document;
  const native = root.SalaryMateDesktop;
  const android = () => !!(root.SalaryMateAndroid || root.Capacitor?.getPlatform?.() === 'android');
  const platform = () => native ? '桌面' : android() ? 'Android' : location.protocol === 'file:' ? '離線版' : '網頁';
  const actions = {
    record: ['薪資', '登記每月薪資與獎金'],
    overtime: ['加班', '依日期填寫時數與類型'],
    leave: ['請假', '選擇假別與日期'],
    transaction: ['股票交易', '新增交易或建立第一筆標的']
  };
  const shortcuts = ['CommandOrControl+Shift+M', 'CommandOrControl+Alt+M', 'CommandOrControl+Shift+Y'];
  const optionKey = 'salarymate_tools872_preferences';
  const defaults = {enabled:false, intervalMinutes:15, retention:30, shortcutEnabled:false, shortcut:shortcuts[0], pin:true};
  let api, view, options = {...defaults}, timer, disposed = false, pending = false, revision = 0;
  let lastFailure = '', shortcutProblem = '', active = null;
  const esc = value => api.esc(String(value ?? ''));
  const busyText = '請先儲存或關閉目前的編輯視窗。';
  const fail = msg => {throw Object.assign(new Error(msg), {friendly:true});};
  const errorText = e => e?.friendly ? e.message : String(e?.code || '').endsWith('CANCELLED') || e?.name === 'AbortError'
    ? '已取消，未變更帳本。'
    : e?.name === 'QuotaExceededError' ? '裝置儲存空間不足。請先匯出備份，再清理歷史版本。'
    : ({
        NO_DIRECTORY:'請先在桌面設定選擇備份資料夾。',
        DIRECTORY_REQUIRED:'請先在桌面設定選擇備份資料夾。',
        DIRECTORY_UNAVAILABLE:'無法使用備份資料夾，請重新選擇。',
        HISTORY_UNREADABLE:'無法讀取備份清單，請保留原檔並檢查資料夾。',
        DESKTOP_BUSY:'桌面服務正在處理其他檔案，請稍後再試。',
        DOCUMENT_BUSY:'檔案處理中，請稍後再試。',
        BACKUP_INTEGRITY:'歷史版本驗證失敗，帳本保持不變。',
        BACKUP_UNREADABLE:'無法讀取備份，請檢查原資料夾與檔案。',
        BACKUP_NOT_CONFIGURED:'請先選擇備份資料夾。',
        BACKUP_CORRUPT:'完整性驗證失敗，已停止還原。',
        PDF_FAILED:'無法完成 PDF，請確認儲存位置與可用空間。',
        SecurityError:'此環境限制本機儲存，請使用檔案備份。'
      })[e?.code] || '操作未完成。請檢查權限、檔案與儲存空間後再試。';
  const notify = msg => api?.toast(msg);
  const current = d => d && d.isConnected && d.open;
  const otherPanel = () => [...doc.querySelectorAll('dialog[open],[aria-modal="true"]:not(dialog)')].some(el =>
    el !== active && !active?.contains(el) && el.getClientRects().length);
  const canOpen = () => !!api && !view.dirty() && !otherPanel() && !current(active) && !pending;
  const canRead = () => !!api && view.ready() && root.SalaryMateShell.fresh8();
  const ensureRead = () => {
    if (!view.ready()) fail('帳本尚未載入或資料異常，請先確認資料狀態。');
    if (!root.SalaryMateShell.fresh8()) fail('另一個視窗已更新帳本，請先重新整理。');
  };
  const btn = (key, title, primary = false, extra = '') =>
    `<button type="button" class="smt-btn${primary ? ' smt-main' : ''}" data-smt="${key}" ${extra}>${title}</button>`;
  const option = (id, title, selected) => `<option value="${esc(id)}"${String(id)===String(selected)?' selected':''}>${esc(title)}</option>`;
  const select = (label, name, content) => `<label class="smt-label">${label}<select name="${name}">${content}</select></label>`;
  const status = (d, message, bad = false) => {
    if (!current(d)) return;
    const node = d.querySelector('.smt-status');
    if (node) {node.textContent = message; node.classList.toggle('smt-error',bad);}
    else notify(message);
  };
  function card(k) {
    const name = platform();
    const rows = [
      ['quick', '快捷登記', '薪資、加班、請假與股票交易'],
      ['backups', '自動備份與歷史版本', native ? '管理備份資料夾內的版本' : '備份到本機，也可另存 JSON'],
      ['pdf', '年度 PDF', native ? '依公司與月份預覽、儲存報表' : '預覽年度明細，透過列印另存 PDF'],
      ['options', name + '設定', native ? '備份排程、保留份數與全域快捷鍵' : '設定自動備份與快捷登記入口'],
      ['updates', name + '更新中心', native ? '檢查更新、安裝與回復版本' : '檢查版本、查看更新與取得下載']
    ];
    return k.card({
      title: native ? '桌面工具' : '常用工具',
      desc:'直接在目前介面使用。三個介面共用這台裝置上的帳本。',
      body:k.rows(rows.map(([id,title,desc])=>({title,desc,action:k.btn('開啟','data-ss-tool="'+id+'" aria-label="開啟'+title+'"','sm')})))
    });
  }

  // One dialog per tool. Do not replace a user's draft on a shortcut, tray
  // event, or the late completion of a native file/network operation.
  function show(title, body, handle, cls = '') {
    if (otherPanel() || view.dirty() || current(active)) fail(busyText);
    const d = api.dialog(title, body + '<div class="smt-status" role="status" aria-live="polite"></div>');
    active = d;
    d.classList.add('sm-tools');
    if (cls) d.classList.add(cls);
    let working = false;
    d.addEventListener('close', () => {if (active === d) active = null;}, {once:true});
    if (handle) d.addEventListener('click', async e => {
      const button = e.target.closest('[data-smt]');
      if (!button || working || button.disabled) return;
      e.preventDefault();
      working = true;
      d.setAttribute('aria-busy','true');
      try {await handle(button.dataset.smt, d, button);}
      catch (e) {if (current(d)) status(d,errorText(e),true); else notify(errorText(e));}
      finally {working = false; d.removeAttribute('aria-busy');}
    });
    return d;
  }

  function quick() {
    const company = api.company();
    const cards = Object.entries(actions).map(([id,[title,subtitle]]) =>
      btn(id, `<b>${title}</b><small>${subtitle}</small>`, false, 'data-desktop-action="'+id+'"')).join('');
    show('快捷登記', `<section id="desktopQuickPanel">
      <p class="smt-intro">${company ? esc(company.name)+' · '+esc(api.year())+' 年 '+esc(api.month())+' 月' : '登記薪資與出勤前，請先新增公司。'}</p>
      <div class="smt-quick">${cards}</div>
      </section>`, (kind,d) => {
      if (Object.hasOwn(actions,kind)) {d.close(); launch(kind);}
    });
  }
  function launch(kind) {
    ensureRead();
    if (view.dirty() || otherPanel()) fail(busyText);
    if (kind !== 'transaction' && !api.company()) return view.addCompany();
    return view.quick(kind);
  }

  /* HISTORY872 */
  /* PREFERENCES872 */
  /* REPORT872 */
  /* UPDATES872 */

  async function open(kind) {
    if (!canOpen()) {notify(busyText);return;}
    pending = true;
    try {
      if (Object.hasOwn(actions,kind)) return await launch(kind);
      if (kind === 'quick') return quick();
      if (kind === 'backups') return await historyPanel();
      if (kind === 'options') return await settings();
      if (kind === 'pdf') return report();
      if (kind === 'updates') return await updates();
    } catch(e) {notify(errorText(e));}
    finally {pending = false;}
  }
  function pin(bar) {
    if (!bar || bar.querySelector('[data-smt-pin]') || !options.pin) return;
    const b = doc.createElement('button');
    b.type = 'button'; b.dataset.smtPin = '';
    b.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg><span>快捷登記</span>';
    b.onclick = () => open('quick'); bar.append(b);
  }
  function refreshPin() {
    const bar = doc.querySelector('.n79bar .n79-lead')?.parentElement;
    if (options.pin) pin(bar);
    else bar?.querySelector('[data-smt-pin]')?.remove();
  }
  function attach(a) {
    api = a; view = a.tools872;
    if (!view) throw Error('Missing SalaryMate tool bindings');
    if (!doc.getElementById('sm-tools-style')) {
      const css = doc.createElement('style');
      css.id = 'sm-tools-style'; css.textContent = /* STYLE872 */; doc.head.append(css);
    }
    if (native) root.SalaryMateDesktopUpdates?.attach({
      open:(title,body)=>show(title,body,null,'smt-native'),
      toast:notify,hasChanges:()=>view.dirty() || otherPanel(),canBackup:canRead,snapshot
    });
    else {
      root.addEventListener('storage',e=>{
        if (e.key===optionKey || e.key===null) {readOptions(); schedule(); refreshPin();}
      });
      doc.addEventListener('keydown',e=>{
        if (e.repeat || e.defaultPrevented || e.isComposing || !options.shortcutEnabled || !(e.metaKey || e.ctrlKey)) return;
        if (e.target.closest?.('input,textarea,select,[contenteditable="true"]')) return;
        const combo = 'CommandOrControl+' + (e.altKey?'Alt+':'') + (e.shiftKey?'Shift+':'') + e.key.toUpperCase();
        if (combo===options.shortcut) {e.preventDefault();void open('quick');}
      });
      doc.addEventListener('visibilitychange',()=>{if (!doc.hidden && options.enabled) void tick();});
    }
    root.addEventListener('pagehide',()=>{disposed=true; clearTimeout(timer);});
    root.addEventListener('pageshow',e=>{if(e.persisted){disposed=false; schedule();}});
    void readOptions().then(()=>{schedule(); refreshPin();}).catch(e=>{lastFailure=errorText(e);});
    root.dispatchEvent(new Event('salarymate-tools-ready'));
  }
  root.SMTools872 = Object.freeze({card,open,pin,attach,beforeImport,clearHistory,changed:()=>{revision++;},ready:()=>!!api});
})(window);
