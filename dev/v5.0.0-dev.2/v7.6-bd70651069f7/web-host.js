(function () {
  'use strict';
  const directory = new URL('./', document.currentScript.src);
  const app = new URL('../', directory);
  const release = ['v7', 'v6', 'v5'];
  let downloadPending = false;

  async function resource(url, type) {
    const response = await fetch(url);
    if (!response.ok) throw new Error('無法讀取 ' + new URL(url).pathname.split('/').pop());
    return response[type]();
  }

  async function sha256(bytes) {
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
  }

  function asBase64(bytes) {
    const chunks = [];
    for (let i = 0; i < bytes.length; i += 0x6000) {
      chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 0x6000))));
    }
    return chunks.join('');
  }

  async function standalone() {
    const recipe = await resource(new URL('recipe.json', directory), 'json');
    let html = recipe.template;
    for (const code of release) {
      const source = await resource(new URL(code + '.js', directory), 'text');
      const prefix = 'SalaryMateWeb.view("' + code + '",';
      if (!source.startsWith(prefix) || !source.endsWith(');\n')) throw new Error('介面來源格式有誤');
      let encoded = source.slice(prefix.length, -3);
      if (code === 'v5') {
        for (const asset of recipe.assets) {
          const bytes = await resource(new URL('art/' + asset.file, app), 'arrayBuffer');
          if (await sha256(bytes) !== asset.sha256) throw new Error('素材校驗失敗 ' + asset.file);
          encoded = encoded.replace('@@SMX_ART:' + asset.file + '@@', () => 'data:' + asset.mime + ';base64,' + asBase64(new Uint8Array(bytes)));
        }
      }
      html = html.replace('@@SMX_UI_' + code + '@@', () => encoded);
    }
    const shell = await resource(new URL('shell.js', directory), 'text');
    html = html.replace('@@SMX_SHELL@@', () => shell);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    if (await sha256(await blob.arrayBuffer()) !== recipe.release_sha256) throw new Error('HTML 校驗失敗');
    return blob;
  }

  async function download() {
    if (downloadPending) return;
    downloadPending = true;
    try {
      const file = await standalone();
      const url = URL.createObjectURL(file);
      const link = Object.assign(document.createElement('a'), { href: url, download: window.SalaryMateShell.downloadName });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      window.alert('完整網頁下載失敗。請連線後再試一次。\n' + error.message);
    } finally { downloadPending = false; }
  }

  window.SalaryMateWeb = Object.freeze({
    view(code, source) { document.write(window.SalaryMateWebView.prepareView(code, source)); },
    standalone
  });
  window.addEventListener('load', () => {
    const panel = document.createElement('details');
    panel.id = 'salarymate-release-notes';
    panel.style.cssText = 'margin:1.5rem auto;padding:1rem;max-width:min(92vw,48rem);border:1px solid currentColor;border-radius:.75rem;text-align:start;box-sizing:border-box;font-size:1rem;line-height:1.6';
    panel.innerHTML = '<summary style="cursor:pointer;font-weight:700">版本更新說明 · v7.6.1</summary>' +
      '<ul><li>網站更新會重用已驗證的離線檔案。6.0 與 7.0 共用先進先出計算，大量交易可更快完成持股與損益統計。</li>' +
      '<li>Windows 64 位元與 Mac M 系列桌面封裝 4 已整合這次的啟動及投資計算優化。</li>' +
      '<li>完整離線網頁可使用 5.0 既有桌面介面。</li><li>年終與調薪分頁顯示。年終總表可比較各級距的固定獎金、績效獎金、預扣與實領。</li>' +
      '<li>歷年調薪總表可填寫七個自訂級距、起薪、加給與晉升生效日。總表依公司保存，個人調薪仍由原有紀錄登記。</li>' +
      '<li>可在 7.0 薪資單與資產帳本、6.0 柔和卡片工作台及 5.0 既有介面間切換。三套介面共用同一份 Schema 15 帳本。</li>' +
      '<li>修正部分舊帳本在開啟 6.0 或 7.0 時可能被清除的問題。</li>' +
      '<li>保留台股、美股行情及歷史匯率查詢。歷史匯率會顯示實際觀測日期與資料來源。</li>' +
      '<li>網站離線快取準備完成後，可離線切換介面。也可從快速選單下載完整單一網頁，或匯出 JSON 備份。</li></ul>';
    const installers = [
      ['Windows 64 位元','v7.6.1-desktop.4/SalaryMate_v7.6.1_win_x64.exe'],
      ['Mac M 系列','v7.6.1-desktop.4/SalaryMate_v7.6.1_mac_arm64.dmg']
    ];
    for (const [label, file] of installers) {
      const link = document.createElement('a');
      link.href = 'https://github.com/sparcgx/SalaryMate/releases/download/' + file;
      link.textContent = '下載 ' + label + ' 安裝版 · v7.6.1 封裝 4';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.style.marginInlineEnd = '1rem';
      panel.append(link);
    }
    document.body.append(panel);
  }, { once: true });
  window.addEventListener('click', event => {
    const button = event.target.closest?.('[data-action="download-self-html"]');
    if (!button) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    download();
  }, true);
  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register(new URL('sw.js', app), { scope: app.href, updateViaCache: 'none' }).catch(error => {
        console.warn('SalaryMate 離線快取暫時無法使用', error.message);
      });
    }, { once: true });
  }
})();
