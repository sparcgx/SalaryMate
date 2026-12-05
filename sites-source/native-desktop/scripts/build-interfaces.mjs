import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {buildWebRelease} from '../../scripts/build-web-v76.mjs';

export async function buildInterfaces(stage, classic, desktopPolicy, pkg) {
  const web = await buildWebRelease();
  if (web.version !== pkg.version) throw Error('Three-interface release version differs from installer');
  const getDirective = (policy, name) => policy.split('; ').find(part => part.startsWith(name + ' ')).split(' ').slice(1);
  const hashes = getDirective(web.policy, 'script-src').filter(token => token.startsWith("'sha256-"));
  const feeds = getDirective(web.policy, 'connect-src').filter(token =>
    /^https:\/\/(ws\.api\.cnyes\.com|api\.finmindtrade\.com|www\.twse\.com|open\.er-api\.com|cdn\.jsdelivr\.net|raw\.githubusercontent\.com)\//.test(token));
  const csp = desktopPolicy.replace("script-src 'self'", "script-src 'self' " + hashes.join(' '))
    .replace("connect-src 'self'", "connect-src 'self' " + feeds.join(' '));
  const folder = path.join(stage, web.folder);
  await mkdir(folder, {recursive:true});
  for (const [name, content] of web.files) {
    if (name.startsWith(web.folder)) await writeFile(path.join(stage, name), content);
  }
  const desktopShell = web.files.get(web.folder+'shell.js').replaceAll('https://salarymate.sparcgx2420.chatgpt.site/api/stocks/portable/', 'salarymate://app/api/stocks/');
  await writeFile(path.join(folder,'desktop-shell.js'), desktopShell);
  const host = web.files.get(web.folder+'web-host.js').replace("if ('serviceWorker' in navigator", "if (location.protocol === 'https:' && 'serviceWorker' in navigator")
    .replace('網站離線快取準備完成後，可離線切換介面。','桌面版內建三套介面，離線也能切換。桌面工具選單可開啟快捷登記、自動備份、年度 PDF 與更新中心。');
  await writeFile(path.join(folder,'web-host.js'), host);
  await writeFile(path.join(folder,'web-bridge.js'), await readFile(new URL('../renderer/web-bridge.js',import.meta.url)));
  const classicBlock = JSON.stringify(classic.replace(/^<!doctype html>\s*<html[^>]*>\s*<head>/i, '')).replaceAll('<','\\u003c');
  let entry = web.files.get('index.html');
  entry = entry.replace(/(<script type="application\/json" id="smx-ui-v5">)[^<]+/, (_,open) => open + classicBlock)
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]+>/, () => '<meta http-equiv="Content-Security-Policy" content="'+csp+'">')
    .replace(/<link rel="manifest"[^>]+>/, '')
    .replace('./'+web.folder+'shell.js"></script>', './'+web.folder+'web-bridge.js"></script>\n<script src="./'+web.folder+'desktop-shell.js"></script>');
  await writeFile(path.join(stage,'index.html'), entry);
  return csp;
}
