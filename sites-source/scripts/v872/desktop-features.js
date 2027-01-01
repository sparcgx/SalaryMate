// Keep the detailed classic annual report available in the original screen.
// All other operations, including OS shortcuts, go through the shared router.
(function(root) {
  'use strict';
  let classic;
  function sectionHTML() {
    const en=root.SalaryMateI18n?.language?.()==='en';
    const text=(zh,english)=>en?english:zh;
    const items=[
      ['quick',text('快捷登記','Quick entry'),text('薪資、加班、請假與股票交易','Payroll, overtime, leave and trades')],
      ['backups',text('自動備份與歷史版本','Automatic backups and history'),text('備份至指定資料夾、預覽還原或合併','Back up, review, restore or merge')],
      ['pdf',text('年度 PDF','Annual PDF'),text('依公司與月份預覽、儲存報表','Review and save by employer and month')],
      ['options',text('桌面設定','Desktop settings'),text('備份排程、保留份數與全域快捷鍵','Schedule, retention and global shortcut')],
      ['updates',text('桌面更新中心','Desktop update center'),text('檢查更新、安裝與回復版本','Check, install or roll back updates')]
    ];
    return `<details class="v5-settings-section v5-settings-disclosure" data-tools-desktop>
      <summary class="v5-settings-summary"><span class="v5-group-title">${text('桌面工具','Desktop tools')}</span></summary>
      <div class="v5-settings-content">${items.map(([kind,title,desc])=>`<div class="v5-setting-row"><div><h3>${title}</h3><p>${desc}</p></div>
      <button class="btn btn-small" type="button" data-ss-tool="${kind}" data-desktop-action="${kind}" aria-label="${text('開啟','Open ')+title}">${text('開啟','Open')}</button></div>`).join('')}</div></details>`;
  }
  root.document.addEventListener('click',e=>{
    const button=e.target.closest?.('[data-tools-desktop] [data-ss-tool]');
    if(button){e.preventDefault(); e.stopImmediatePropagation();void root.SMTools872.open(button.dataset.ssTool);}
  },true);
  async function savePdf() {
    if (!classic?.canBackup()) return;
    try {
      const result=await root.SalaryMateDesktop.exportPdf(classic.report());
      if (!result.verified) throw Error('PDF_FAILED');
      classic.toast('PDF 已儲存並驗證。');
    } catch(e) {
      classic.toast(String(e.code).endsWith('CANCELLED')?'已取消。':'PDF 未儲存，請檢查儲存位置。','error');
    }
  }
  root.SalaryMateDesktopFeatures=Object.freeze({
    sectionHTML,
    attach:app=>{classic=app;},
    savePdf,
    openAction:name=>root.SMTools872.open(name),
    changed:()=>root.SMTools872.changed()
  });
})(window);
