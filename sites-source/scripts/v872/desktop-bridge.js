// Event routing only. One backup clock and one options owner in SMTools872.
(() => {
  'use strict';
  const native = window.SalaryMateDesktop;
  if (!native) return;
  let waiting;
  const route = kind=>{
    if (!window.SMTools872?.ready()) {waiting=kind;return;}
    void window.SMTools872.open(kind);
  };
  const stop = native.onDesktopAction(route);
  window.addEventListener('pagehide',()=>stop?.(),{once:true});
  window.addEventListener('load',()=>{
    const ui=window.SalaryMateShell?.current;
    if (ui!=='v5' && (ui ? document.querySelector('#mainViewport > *') : document.querySelector('[data-sx-pick]'))) {
      native.contentReady().catch(()=>{});
    }
    if (ui && waiting && window.SMTools872?.ready()) {
      const kind=waiting; waiting=null;
      setTimeout(()=>route(kind),0);
    }
  },{once:true});
})();
