  // A version check is user-initiated. Only the version tuple is consumed.
  // Never evaluate code or follow a download URL supplied by the metadata.
  async function updates() {
    if (native) {
      if (!root.SalaryMateDesktopUpdates) fail('桌面更新服務尚未載入，請重新開啟程式。');
      return root.SalaryMateDesktopUpdates.open();
    }
    const version=root.SalaryMateSettings.version;
    const release='https://github.com/sparcgx/SalaryMate/releases/';
    const site='https://salarymate.sparcgx2420.chatgpt.site/';
    const link=(href,title)=>`<a class="smt-btn" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${title}</a>`;
    const details=android()?'薪伴可直接更新 v8.7.1。更早的舊套件可並存，請分別匯出備份，勿先移除舊 App。'
      : location.protocol==='file:'?'下載後保留原檔。不同檔案位置可能使用獨立儲存空間，換檔前請匯出 JSON。'
      :'請先儲存資料。若有新版本，關閉其他 SalaryMate 分頁後重新開啟正式站。';
    const recent=root.SalaryMateSettings.releases[0];
    const notes=Array.isArray(recent?.[4])?recent[4]:[];
    const d=show(platform()+'更新中心',`<section>
      <p class="smt-intro">薪伴 SalaryMate · ${platform()} v${esc(version)}</p>
      <ul class="smt-notes">${notes.map(note=>'<li>'+esc(note)+'</li>').join('')}</ul>
      <p class="smt-hint">${details}</p>
      <div class="smt-buttons">
        ${btn('check','檢查更新',true)}
        ${android()?link(root.SalaryMateSettings.downloads.find(x=>x.key==='android').href,'Android 下載頁'):link(site,'開啟正式網站')}
        ${link(release+'latest','最新發行版')}
      </div>
      <p class="smt-hint">檢查時只向 GitHub 讀取版本號碼，不會傳送帳本或自動安裝。</p>
      <div class="smt-buttons">${link(release+'tag/v8.7.1-desktop.2','v8.7.1 桌面與 HTML')}${link(release+'tag/v8.7.1-android.2','v8.7.1 Android')}</div>
      </section>`,async (key,d,b)=>{
      if (key!=='check') return;
      if (navigator.onLine===false) fail('目前離線。可繼續使用此版本，連線後再檢查。');
      const ctrl=new AbortController();
      const timer=root.setTimeout(()=>ctrl.abort(),10000);
      const close=()=>ctrl.abort();
      d.addEventListener('close',close,{once:true});
      b.disabled=true; status(d,'正在查詢公開版本…');
      try {
        const response=await root.fetch('https://raw.githubusercontent.com/sparcgx/SalaryMate/stable/v4.2.0-web/versions.json',{
          cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:ctrl.signal
        });
        if (!response.ok) throw Error('unavailable');
        const json=await response.json();
        const available=android()?json.android:json.web;
        if (typeof available!=='string' || !/^(?:0|[1-9]\d{0,3})(?:\.(?:0|[1-9]\d{0,3})){2}$/.test(available)) throw Error('invalid');
        const rank=v=>v.split('.').reduce((n,x)=>n*10000+Number(x),0);
        const change=rank(available)-rank(version);
        status(d,change>0?'已有 v'+available+'，請先備份，再前往下載。':change<0?'公開版為 v'+available+'，目前使用的版本較新。':'目前已是最新公開版本 v'+version+'。');
      } catch {
        status(d,'暫時無法查證最新版本。請稍後重試，或前往發行頁查看。',true);
      } finally {
        clearTimeout(timer);d.removeEventListener('close',close);b.disabled=false;
      }
    });
    return d;
  }
