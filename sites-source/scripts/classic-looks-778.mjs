// Native v5 keeps its normal dialog, offline style packs, focus and save
// transaction. Both galleries use exactly the same markup as the other views.
function once(source, oldText, newText) {
  if (source.includes(newText)) return source;
  const parts = source.split(oldText);
  if (parts.length !== 2) throw new Error('Classic looks: expected a unique ' + oldText);
  return parts.join(newText);
}
function lines(source, text) {
  return source.includes('\r\n') ? text.replace(/\n/g, '\r\n') : text;
}
export function patchShell(s) {
  if (!/function palettePanel\s*\(/.test(s) || !s.includes('function lookPanel(') || !s.includes('function installLookCss()'))
    throw new Error('Classic looks: missing shared galleries');
  const anchor='root.SalaryMateSettings = Object.freeze({';
  return once(s,anchor,anchor+lines(s,`
    classicLooks: function(style, palette) {
      ensureCss();
      installLookCss();
      var key = style === 'cards' ? 'default' : style;
      var host = {
        code: 'v5',
        cls: {card: 'sm-panel', btn: 'btn', primary: 'btn-primary', sm: 'btn-small'},
        theme: {
          attr: function(value){return 'data-classic-palette="'+esc(value)+'"';},
          current: function(){return palette || '';},
          nativeName: '5.0 原生樣式',
          aside: function(k){return palette ? k.btn('恢復 5.0 原生樣式','data-classic-palette="native"','sm') : k.badge('目前：5.0 原生樣式','accent');}
        },
        style: {attr: function(){return 'data-classic-look';}, current: function(){return key;}}
      };
      var kit = makeKit(host);
      return '<div class="ss-wrap ss-solo" data-ui="v5" data-cat="appearance"><div class="ss-main">' +
        palettePanel(kit,host) + lookPanel(kit,host,key) + '</div></div>';
    },`));
}
export function patchStartup(s) {
  const prev='      ui.interfaceStyle = style;';
  s=once(s,prev,prev+lines(s,'\n      syncV5GradientSurface(style);'));
  return once(s,'${interfaceStyleChoicesHtml()}',
    '${window.SalaryMateSettings?.classicLooks?.(ui.interfaceStyle, v5Palette) || interfaceStyleChoicesHtml()}');
}
export function patchHooks(s) {
  if (!s.includes('function syncV5GradientSurface(') || !s.includes('const saveV5SharedStyle =') || !s.includes('window.SalaryMateThemeBridge'))
    throw new Error('Classic looks: append the patched v5 theme bridge before patchHooks');
  if(s.includes('// Native classic theme selection')) return s;
  return s+lines(s,`
// Native classic theme selection. Rebuild just the open dialog for a palette.
// Native style changes still wait for a successful pack load and saved preference.
document.addEventListener('click', async event => {
  const tile=event.target.closest?.('#appDialog [data-classic-palette],#appDialog [data-classic-look][data-sm-look]');
  if(!tile) return;
  const dialog=tile.closest('#appDialog');
  const hue=tile.dataset.classicPalette;
  const key=tile.dataset.smLook;
  let selector;
  if(hue){
    if(hue!=='native'&&!V5_GRADIENT_KEYS.has(hue)) return;
    applyV5SharedGradient(hue,true);
    openInterfaceSettings();
    selector=hue==='native'?'[data-classic-palette]':'[data-classic-palette="'+hue+'"]';
  }else{
    if(!V5_SHARED_STYLE_KEYS.has(key)) return;
    const nativeStyle=key==='default'?'cards':key;
    await setInterfaceStyle(nativeStyle);
    if(ui.interfaceStyle!==nativeStyle) return;
    saveV5SharedStyle(key);
    syncV5GradientSurface(nativeStyle);
    selector='[data-classic-look][data-sm-look="'+key+'"]';
  }
  if(dialog?.open) dialog.querySelector(selector)?.focus({preventScroll:true});
  window.SalaryMateEclipse?.refresh();
});
`);
}
