// Adapt only the native classic appearance dialog. Keep its existing preference
// transaction, lazy style packs, background controls, PDF and backup adapters.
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
  if (!s.includes('function lookPanel(k,host,styleKey)') || !s.includes('function installLookCss()'))
    throw new Error('Classic looks: missing shared gallery');
  const anchor = 'root.SalaryMateSettings = Object.freeze({';
  return once(s, anchor, anchor + lines(s, `
    classicLooks: function(style) {
      ensureCss();
      installLookCss();
      var host = {code: 'v5', style: {attr: function(){return 'data-classic-look';}}};
      var key = style === 'cards' ? 'default' : style;
      return '<div class="ss-wrap ss-solo" data-ui="v5" data-cat="appearance"><div class="ss-main">' +
        lookPanel(makeKit(host), host, key) + '</div></div>';
    },`));
}

export function patchStartup(s) {
  return once(s, '${interfaceStyleChoicesHtml()}',
    '${window.SalaryMateSettings?.classicLooks?.(ui.interfaceStyle) || interfaceStyleChoicesHtml()}');
}

export function patchHooks(s) {
  if (!s.includes('const applyV5SharedStyle =') || !s.includes('window.SalaryMateThemeBridge'))
    throw new Error('Classic looks: append the v5 theme bridge before patchHooks');
  if (s.includes('// Native classic gallery selection')) return s;
  return s + lines(s, `
// Native classic gallery selection, including a selection made in the zoom dialog.
document.addEventListener('click', async event => {
  const tile = event.target.closest?.('#appDialog [data-classic-look][data-sm-look]');
  if (!tile) return;
  const key = tile.dataset.smLook;
  if (!V5_SHARED_STYLE_KEYS.has(key)) return;
  const nativeStyle = key === 'default' ? 'cards' : key;
  await setInterfaceStyle(nativeStyle);
  if (ui.interfaceStyle !== nativeStyle) return;
  // Publish only after the native setter has saved the preference. Do not
  // persist it twice or turn a failed style pack load into a shared selection.
  try { localStorage.setItem('salarymate_shared_style_v1', key); }
  catch { toast('此風格只會套用於目前介面。', 'warning'); }
  applyV5SharedStyle(key, false);
  window.SalaryMateEclipse?.refresh();
});
`);
}
