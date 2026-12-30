import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import {optimizePortfolioShell, optimizePortfolioUI} from './android-portfolio-perf.mjs';
import {optimizeRenderShell, optimizeRenderUI} from './android-render-perf.mjs';

const sha = (bytes, format = 'hex') => createHash('sha256').update(bytes).digest(format);
const approvedSource = '6f4821fdaebc30dae5c3d275b282e6b720695a23da68d153382d348576f452df';

// Fail the build if the input changes so a future release cannot silently lose
// its Android adapters. The original file is also available for offline export.
function once(source, before, after) {
  const start = source.indexOf(before);
  if (start < 0 || start !== source.lastIndexOf(before)) throw Error('Unexpected source: ' + before.slice(0, 64));
  return source.slice(0, start) + after + source.slice(start + before.length);
}

function replaceSection(source, first, last, replacement) {
  const start = source.indexOf(first);
  const end = source.indexOf(last, start + first.length);
  if (start < 0 || end < 0) throw Error('Missing section ' + first);
  return once(source, source.slice(start,end), replacement);
}

function adaptModern(html, code) {
  html = once(html, 'id="jsonFileInput" type="file" accept="application/json,.json"',
    'id="jsonFileInput" type="file" accept="application/json,application/octet-stream,text/plain,.json"');
  // Normalize legacy zeros and absent employment dates without inventing values.
  for (const field of ['c.defaultRegularHours','r.regularHours','rec.regularHours','c.sickQuotaDays','c.personalQuotaDays']) {
    html = html.replaceAll(field + ' || ', field + ' ?? ');
  }
  html = once(html, "String(c.employmentStartDate || '2023-03-01')", "String(c.employmentStartDate ?? '')");
  html = once(html, 'const hrRate = num(c.baseHourlyRate || 220);', 'const hrRate = num(c.baseHourlyRate ?? 220);');
  html = once(html, 'customHours: num(l.customHours || 8),', 'customHours: num(l.customHours ?? 8),');
  html = once(html, 'if(saveToStorage())return true;',
    'if(window.SalaryMateMobile.saveEstimate(record,false,saveToStorage))return true;');
  for (const action of ['ui.companyFilter = e.target.value;', 'applyCalendarYear(e.target.value);']) {
    html = once(html, action + '\n          saveToStorage();',
      action + '\n          window.SalaryMateMobile.savePreferences(saveToStorage);');
  }
  html = replaceSection(html, '      function downloadFile(', '      function toCsv(',
    '      function downloadFile(content, mime, filename) {\n' +
    '        return window.SalaryMateMobile.saveFile(content, mime, filename, showToast);\n      }\n\n');
  html = once(html, "        showToast('已匯出薪資 CSV 報表');", '');
  html = once(html, "        showToast('已匯出出勤加班與請假 CSV');", '');
  if (code === 'v7') {
    html = once(html,"ui.lastBackupAt = String(state.uiPreferences.lastBackupAt || '');",
      "ui.lastBackupAt = window.SalaryMateMobile.lastBackup(String(state.uiPreferences.lastBackupAt || ''));");
  }
  // Offline HTML downloads are handled in the capture phase by android-mobile.js.
  html = replaceSection(html, "        } else if (action === 'download-self-html') {",
    "        } else if (action === 'trigger-import-json') {", [
      "        } else if (action === 'export-backup-json') {",
      '          if (quickMenu) quickMenu.hidden = true;',
      '          const payload = window.SalaryMateShell.completeExport(state);',
      "          downloadFile(JSON.stringify(payload, null, 2), 'application/json;charset=utf-8',",
      "            'SalaryMate_Backup_' + todayIso() + '.json').then(saved => {",
      '            if (!saved) return;',
      '            ui.lastBackupAt = window.SalaryMateMobile.recordBackup();',
      '            renderApp();',
      '          });',''
    ].join('\n'));
  html = once(html, '            const text = await file.text();',
    "            if (file.size > 45*1024*1024) return showToast('備份超過 45 MB。','error');\n" +
    '            const text = await file.text();');
  html = once(html, '            validateLedgerFile(parsed);',
    "            if (parsed?.format === 'salarymate-encrypted-backup') return showToast('加密備份請切換至 5.0 介面匯入。','error');\n" +
    '            validateLedgerFile(parsed);');
  html = once(html, 'const review=await window.SMMerge.review(state,candidate,importChoice);',
    'const review=await window.SalaryMateMobile.reviewImport(parsed,state,candidate,importChoice);');
  return html;
}

function extractArt(text, dir) {
  const split = text.indexOf('\n');
  const {items, n} = JSON.parse(text.slice(0,split));
  const block = text.slice(split+1);
  if (block.length !== n || Object.keys(items).length !== 21) throw Error('Incomplete art bundle');
  fs.mkdirSync(path.join(dir,'art'));
  let offset = 0;
  for (const [name,[mime,start,length]] of Object.entries(items)) {
    if (!/^[a-z0-9-]+$/.test(name) || start !== offset || mime !== 'image/webp') throw Error('Unexpected art entry');
    const bytes = Buffer.from(block.slice(start, start+length),'base64');
    if (bytes.toString('ascii',0,4) !== 'RIFF' || bytes.toString('ascii',8,12) !== 'WEBP') throw Error('Invalid image ' + name);
    fs.writeFileSync(path.join(dir,'art',name+'.webp'),bytes);
    offset += length;
  }
  if (offset !== n) throw Error('Incomplete art index');
  return Object.keys(items);
}

// The chooser does not display the settings gallery. Keep its ten previews
// and the shared styles in a local parser-blocking asset for selected layouts.
function extractAppearance(shell, dir) {
  const examples = shell.match(/^  var lookExamples = (\{[^\n]+\});$/m);
  const css = shell.match(/^  var lookCss = ("[^\n]+");$/m);
  const rules = shell.match(/^    style.textContent=("@media screen\{[^\n]+\+lookCss\+[^\n]+);$/m);
  if (!examples || !css || !rules || Object.keys(JSON.parse(examples[1])).length !== 10)
    throw Error('Unexpected Android appearance bundle');
  const asset = '(function(root){\n' + css[0] + '\n  root.SalaryMateAndroidLooks = Object.freeze({examples:' +
    examples[1] + ', css:' + rules[1] + '});\n})(globalThis);\n';
  new Script(asset);
  fs.writeFileSync(path.join(dir, 'android-appearance.js'), asset);
  shell = once(shell, examples[0], '');
  shell = once(shell, css[0], '');
  shell = once(shell, rules[0], '    style.textContent=root.SalaryMateAndroidLooks.css;');
  if (shell.split('lookExamples').length !== 5) throw Error('Appearance references changed');
  return shell.replaceAll('lookExamples', 'root.SalaryMateAndroidLooks.examples');
}

// The 8.3 timer commits through the active layout. During an upgrade a layout
// may have normalized legacy rows and picked a different company for display.
// Retain the raw ledger on automatic captures and persist just the daily point.
function isolateDailyHistory(shell) {
  shell = once(shell, 'try{root.SMPerf83.capture(api)}catch',
    'try{root.SalaryMateMobile.captureDaily(api)}catch');
  shell = once(shell, '        rememberLook(next);',
    '        if (!window.SalaryMateMobile.capturingDaily()) rememberLook(next);');
  const guard = '      try { rawSet.call(this, key, out); }\n      catch (err) {';
  return once(shell, guard, [
    '      if (window.SalaryMateMobile.capturingDaily()) {',
    '        const raw = parse(rawGet.call(this, key));',
    '        const history = mergedObj?.sm79?.invest83?.history;',
    '        if (!isObj(raw) || !Array.isArray(history) || ci || clearing ||',
    '            (raw.sm79 != null && !isObj(raw.sm79)) ||',
    '            (raw.sm79?.invest83 != null && !isObj(raw.sm79.invest83)))',
    '          throw Error("Unexpected automatic portfolio update");',
    '        raw.sm79 ??= {};',
    '        raw.sm79.invest83 ??= {};',
    '        raw.sm79.invest83.history = history;',
    '        mergedObj = raw;',
    '        out = JSON.stringify(raw);',
    '      } else if (window.SalaryMateMobile.scoped() && rawPrev != null) {',
    '        if (ci || clearing) throw Error("Conflicting Android ledger change");',
    '        mergedObj = window.SalaryMateMobile.applyScope(parse(rawPrev), mergedObj);',
    '        out = JSON.stringify(mergedObj);',
    '      }',
    guard
  ].join('\n'));
}

export function buildOffline(root, dir, version) {
  const fileName = 'SalaryMate_v' + version + '_offline.html';
  const relative = 'releases/web/v' + version + '/SalaryMate.html';
  const source = path.join(root, relative);
  const bytes = fs.readFileSync(source);
  if (sha(bytes) !== approvedSource) throw Error('Review the changed offline input before signing.');
  const html = bytes.toString('utf8');
  const blocks = Object.fromEntries(Array.from(html.matchAll(/<script[^>]* id="(smx-[\w-]+)">([\s\S]*?)<\/script>/g),
    m => [m[1],m[2]]));
  const art = extractArt(blocks['smx-art'],dir);
  let shell = extractAppearance(optimizeRenderShell(optimizePortfolioShell(blocks['smx-shell'])), dir);
  shell = isolateDailyHistory(shell);
  if (!shell.includes("var SHELL_VERSION = '" + version + "';")) throw Error('Android and offline versions differ');
  // Only decode the WebP images that are used. Do not parse several MB of
  // base64 text in every WebView or keep a second copy of it in JS memory.
  shell = replaceSection(shell, '/* SalaryMate 圖片倉庫', '/* SalaryMate v7.7.1 晶羽夥伴', [
    '(function(){',
    '  const names = new Set(' + JSON.stringify(art) + '), loaded = new Set();',
    '  window.SalaryMateArt = Object.freeze({',
    "    url(name){ if(!names.has(name)) return ''; loaded.add(name); return './art/' + name + '.webp'; },",
    '    has: name => names.has(name), names: () => [...names], ready: () => true,',
    '    whenReady(fn){ fn(); }, loaded: () => [...loaded]',
    '  });',
    '})();',''
  ].join('\n'));
  shell = once(shell,'三個介面共用這台裝置瀏覽器裡的帳本。','三個介面共用這台裝置上 App 裡的帳本。');
  shell = once(shell,'換裝置、換瀏覽器或清除瀏覽資料前','換裝置、移除 App 或清除資料前');
  shell = once(shell,'薪伴 v8.7.1 · 與舊版並存，請先匯出備份','APK v8.7.1 · 與舊版並存，請先匯出備份');
  shell = once(shell,'三種介面共用同一份資料，之後可以在每個介面的設定裡隨時切換。預設儲存在本機，可自行配對並手動同步加密帳本。',
    '三種介面共用同一份本機帳本，可隨時切換。');
  // Start in the classic layout so both plain and encrypted backups go through
  // the existing validation, preview, explicit decision and rollback path.
  shell = once(shell,'      cardsHtml(null) +',[
    '      '+JSON.stringify('<aside class="sm-migration" aria-label="舊版帳本搬移"><div><strong>已經用過 SalaryMate？</strong><p>請保留舊 App，先在舊版匯出完整備份。新版會另行安裝，兩邊的帳本各自儲存。</p></div><button type="button" id="sm-android-migrate">從舊版匯入備份</button></aside>')+' +',
    '      cardsHtml(null) +'
  ].join('\n'));
  shell = once(shell,"'<style>' + CSS + '</style></head><body class=\"sx sx-launch\">'",
    "'<style>' + CSS + "+JSON.stringify(
      '.sm-migration{display:flex;align-items:center;gap:12px 24px;flex-wrap:wrap;margin:16px auto 20px;padding:15px 18px;max-width:960px;background:#fff;color:#16344c;border:1px solid #c8dbea;border-radius:16px;box-sizing:border-box;line-height:1.6;text-align:left}'+
      '.sm-migration div{flex:1 1 340px;min-width:0}.sm-migration strong{font-size:16px}.sm-migration p{margin:4px 0 0;font-size:14px;color:#425b71}'+
      '#sm-android-migrate{min-height:46px;flex:0 1 auto;max-width:100%;border:none;border-radius:12px;background:#145c82;color:#fff;padding:10px 16px;font:600 15px/1.5 system-ui;cursor:pointer}'+
      '#sm-android-migrate:focus-visible{outline:3px solid #df8d24;outline-offset:3px}@media(max-width:580px){#sm-android-migrate{width:100%}}')+" + '</style></head><body class=\"sx sx-launch\">'");
  // Recording a successful backup must not rewrite a pre-existing ledger.
  // Mark only the exported copy with this app's version. Legacy UI internals
  // keep their own layout version when writing to device storage.
  shell = once(shell, '    return out;\n  }\n\n  window.SalaryMateShell = Object.freeze({',
    '    var exported = Object.assign({}, out, {appVersion:SHELL_VERSION});\n' +
    '    if (isObj(out.exportInfo)) exported.exportInfo = Object.assign({}, out.exportInfo, {appVersion:SHELL_VERSION});\n' +
    '    return exported;\n  }\n\n  window.SalaryMateShell = Object.freeze({');
  shell = once(shell,"var last = n.lastBackupAt ? String(n.lastBackupAt).slice(0, 10) : '';",
    "var last = String(root.SalaryMateMobile.lastBackup(n.lastBackupAt) || '').slice(0, 10);");
  shell = once(shell,'7.0、6.0、5.0 三個介面整合在同一個檔案，預設在本機儲存，跨裝置同步需自行啟用。',
    'Android 版，三個介面共用本機帳本。跨裝置同步需自行啟用。');
  shell = once(shell,"{ label: '檔案名稱', value: esc(fileName) }",
    "{ label: 'Android 安裝檔', value: 'SalaryMate_v' + VERSION + '_Android_build2.apk' }");
  shell = once(shell, 'class="sx-brand">SalaryMate 個人薪資帳本', 'class="sx-brand">薪伴 SalaryMate');
  shell = once(shell, 'SalaryMate v8.7.1 · 選擇介面', '薪伴 SalaryMate v8.7.1 · 選擇介面');
  const performanceNote = '薪伴 SalaryMate · Android v8.7.1 可與舊版並存。請保留舊 App，先匯出完整備份，再於新版匯入及核對帳本。';
  shell = once(shell, '  var UI_INFO = {', [
    '  RELEASES[0][4].push(' + JSON.stringify(performanceNote) + ');',
    '  var UI_INFO = {'
  ].join('\n'));
  shell = once(shell,"'這個檔案可以在 7.0、6.0、5.0 三種介面之間切換，資料共用。'",
    "'這個 App 可以在 7.0、6.0、5.0 三種介面之間切換，資料共用。'");
  // Only parse the selected view. The local parser-blocking script preserves
  // the templates' DOMContentLoaded order and the same document/storage origin.
  shell = once(shell,'var current = UIS[forced] ? forced : (UIS[saved] ? saved : null);',
    'var current = ORDER.includes(forced) ? forced : (ORDER.includes(saved) ? saved : null);');
  const loader = shell.slice(shell.lastIndexOf('  var html = null;'),shell.lastIndexOf('})();'));
  if (!loader.includes("document.getElementById('smx-ui-' + current)")) throw Error('Missing UI loader');
  shell = once(shell,loader,[
    '  if (!ORDER.includes(current)) throw Error("Unexpected interface");',
    '  window.addEventListener("error", function(e) {',
    "    if (!['sm-android-ui', 'sm-android-appearance'].includes(e.target?.id)) return;",
    '    document.addEventListener("DOMContentLoaded", function() {',
    '      document.body.innerHTML = \'<main style="padding:24px;font:18px system-ui">介面讀取失敗，請重新開啟 App。<br><button>切換介面</button></main>\';',
    '      document.querySelector("main button").onclick = () => window.SalaryMateShell.open();',
    '    }, {once:true});',
    '  }, true);',
    '  document.write(\'<script id="sm-android-appearance" src="./android-appearance.js"><\' + \'/script>\');',
    '  document.write(\'<script id="sm-android-ui" src="./android-\' + current + \'.js"><\' + \'/script>\');',
    ''
  ].join('\n'));
  const hashes = new Set();
  function allow(script) {
    new Script(script);
    hashes.add("'sha256-" + sha(script, 'base64') + "'");
  }
  const chooser = shell.match(/<script>(document\.addEventListener\([^\n]+?)<\\\/script>/);
  if (!chooser) throw Error('Missing chooser');
  allow(chooser[1]);
  allow(shell);
  for (const code of ['v7','v6','v5']) {
    let ui = optimizeRenderUI(optimizePortfolioUI(JSON.parse(blocks['smx-ui-' + code]),code),code);
    if (!ui.includes('salarymate_v5_full_state')) throw Error('Wrong storage key');
    if (code === 'v5') {
      // v5 decorates all close buttons. The shared restore dialog already
      // contains a visible ×, so keep just that glyph in its touch target.
      ui = ui.replace('</head>','<style>dialog.n79 .n79-head button.n79-close{display:grid!important;place-items:center!important;padding:0!important;min-width:40px!important;min-height:40px!important}dialog.n79 .n79-head button.n79-close svg.v5-ui-icon{display:none!important}</style></head>');
      ui = once(ui,"      form.addEventListener('change', refresh);\n      ui.confirmAction = async () => {",
        "      window.SalaryMateMobile.configureMigration(form,state);\n      form.addEventListener('change', refresh);\n      ui.confirmAction = async () => {");
      ui = once(ui,'if(!saveState(false,{preserveCalculations:true}))return false;',
        'if(!window.SalaryMateMobile.savePreferences(()=>saveState(false,{preserveCalculations:true})))return false;');
      ui = once(ui,'const ok = commitStateMutation(() => {\n        SMYearEnd871.remember(',
        'const ok = window.SalaryMateMobile.saveEstimate(draft,true,()=>commitStateMutation(() => {\n        SMYearEnd871.remember(');
      ui = once(ui,"}, '年終規則儲存失敗。原本資料保持不變。');", "}, '年終規則儲存失敗。原本資料保持不變。'));");
      const items = '"Year-end bonus calculator fixes"],"items":[';
      ui = once(ui,items,items + JSON.stringify([performanceNote,
        'SalaryMate · Android v8.7.1 installs alongside earlier releases. Keep the old app, export a full backup there, then import it here and verify your records.']) + ',');
      const legal = ui.match(/<script data-module="legal-data.js">([\s\S]*?)<\/script>/);
      if (!legal?.[1].includes('window.SalaryMateLegal')) throw Error('Missing bundled legal information');
      new Script(legal[1]);
      fs.writeFileSync(path.join(dir,'android-legal.js'),legal[1]);
      ui = once(ui,legal[0],'');
      ui = once(ui,"if(window.SalaryMatePortable||location.protocol==='file:')return Promise.reject(Error('完整離線版缺少授權內容，請重新下載完整檔案。'));",'');
      ui = once(ui,"new URL('./legal-data.js?v='+APP_VERSION,document.baseURI)", "new URL('./android-legal.js',document.baseURI)");
      ui = once(ui,'id="jsonImport" type="file" accept="application/json,.json"',
        'id="jsonImport" type="file" accept="application/json,application/octet-stream,.json,.salarymate"');
      // The outer policy covers all scripts including the v5 hashes, with the
      // same public data providers available in all three interfaces.
      ui = ui.replace(/<meta http-equiv="Content-Security-Policy" content="[^"]+">/,'');
      ui = ui.replaceAll('資料預設存於此瀏覽器','資料儲存於本機 App').replaceAll('正式版 · 單一 HTML','正式版 · Android');
    } else ui = adaptModern(ui,code);
    for (const m of ui.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) allow(m[1]);
    const script = 'document.write(' + JSON.stringify(ui) + ');\n';
    new Script(script);
    fs.writeFileSync(path.join(dir,'android-' + code + '.js'),script);
  }
  const csp = [
    "default-src 'self'", "base-uri 'none'", "object-src 'none'", "frame-src 'none'", "form-action 'none'",
    "script-src 'self' " + [...hashes].join(' '), "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
    "connect-src 'self' https://ws.api.cnyes.com https://api.finmindtrade.com https://www.twse.com.tw https://open.er-api.com https://cdn.jsdelivr.net https://raw.githubusercontent.com"
  ].join('; ');
  const page = [
    '<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8">',
    '<meta http-equiv="Content-Security-Policy" content="' + csp + '">',
    '<script src="./android-runtime.js" data-multi-ui data-offline-bytes="' + bytes.length + '" data-offline-name="' + fileName + '"></script>',
    '<script src="./android-legacy-backup.js"></script>',
    '<script src="./android-mobile.js"></script>',
    '<script id="smx-shell">' + shell + '</script>\n'
  ].join('\n');
  fs.writeFileSync(path.join(dir,'index.html'),page);
  fs.writeFileSync(path.join(dir,'offline-source.bin'),bytes);
  for (const name of ['android-runtime.js','android-legacy-backup.js','android-mobile.js']) {
    fs.copyFileSync(path.join(root,'scripts/lib',name),path.join(dir,name));
  }
  return relative;
}
