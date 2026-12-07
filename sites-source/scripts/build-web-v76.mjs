import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { salaryMateCsp } from '../server/security-policy.mjs';
import '../releases/web/v7.6.1/web-view.js';

const root = path.resolve(import.meta.dirname, '..');
const release = path.join(root, 'releases/web/v7.6.1');
const legacy = path.join(root, 'dist/dev/v5.0.0-dev.2');
const read = file => readFile(path.join(release, file), 'utf8');
const digest = value => createHash('sha256').update(value);
const codes = ['v7', 'v6', 'v5'];

// Match the original Python builder, including UTF-16 surrogate escapes.
function htmlJson(text) {
  return JSON.stringify(text).replace(/[<\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}

function replaceOnce(text, pattern, value) {
  if (!pattern.test(text)) throw new Error('Unsupported legacy service worker: ' + pattern);
  return text.replace(pattern, () => value);
}

function serviceWorker(source, build, core, hashes, patches, installer) {
  let out = replaceOnce(source, /^const CACHE='[^']+';/m, `const CACHE='salarymate-v5-full-${build}';`);
  out = replaceOnce(out, /^const SHELL=\[[^\n]*\];/m, 'const SHELL=' + JSON.stringify(core) + ';');
  out = replaceOnce(out, /version=text\.match\([^\n]+?\?\.\[1\];/, 'version=text.match(/<meta name="salarymate-build" content="([^"]+)">/)?.[1];');
  const installSource = 'const CORE_HASHES=' + JSON.stringify(hashes) + ';\n' +
    'const VIEW_PATCHES=' + JSON.stringify(patches) + ';\n' + installer;
  out = replaceOnce(out, /^self\.addEventListener\('install',.*$/m, installSource);
  // Cache content-addressed view modules and the offline reconstruction recipe.
  return replaceOnce(out, /\.filter\(path=>path\.includes\('\?v='\)\)/, ".filter(path=>path.includes('?v=')||path.startsWith('./v7.6-'))");
}

export async function buildWebRelease() {
  const manifest = JSON.parse(await read('manifest.json'));
  const template = await read('src/index.template.html');
  const shell = (await Promise.all(['pay-tables', 'portfolio', 'shell'].map(name => read('src/' + name + '.js')))).join('\n');
  const host = await read('web-host.js');
  const transforms = await read('web-view.js');
  const views = await Promise.all(codes.map(code => read('src/' + code + '.html')));
  const legacyWorker = await readFile(path.join(legacy, 'sw.js'), 'utf8');
  const pwa = JSON.parse(await readFile(path.join(legacy, 'manifest.webmanifest'), 'utf8'));
  const installer = await read('pwa-install.js');
  const patches = JSON.parse(await read('pwa-view-patches.json'));
  const icons = new Map(await Promise.all(pwa.icons.map(async icon => [icon.src, await readFile(path.join(legacy, icon.src))])));
  const revision = digest(JSON.stringify([manifest, template, shell, host, transforms, views, legacyWorker, pwa, installer, patches, [...icons.values()].map(bytes => digest(bytes).digest('hex')), salaryMateCsp.toString(), serviceWorker.toString(), buildWebRelease.toString()])).digest('hex').slice(0, 12);
  const folder = 'v7.6-' + revision + '/';
  const build = manifest.version + '-' + revision;
  const files = new Map();
  const hashes = new Set();
  function hashScript(body) {
    hashes.add("'sha256-" + digest(body.replace(/\r\n?/g, '\n')).digest('base64') + "'");
  }
  const chooser = shell.match(/'<script>([^'\n]+)<\\\/script>'/);
  if (!chooser) throw new Error('Chooser script missing');
  hashScript(chooser[1]);
  for (const [i, code] of codes.entries()) {
    const prepared = globalThis.SalaryMateWebView.prepareView(code, views[i]);
    if (/@@SMX_ART:/.test(prepared)) throw new Error('Unresolved art in ' + code);
    for (const match of prepared.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) hashScript(match[1]);
    files.set(folder + code + '.js', 'SalaryMateWeb.view("' + code + '",' + htmlJson(views[i]) + ');\n');
  }
  files.set(folder + 'shell.js', shell);
  files.set(folder + 'web-view.js', transforms);
  files.set(folder + 'web-host.js', host);
  files.set(folder + 'recipe.json', JSON.stringify({ template, assets: manifest.assets, release_sha256: manifest.release_sha256 }) + '\n');
  const policy = salaryMateCsp({ scriptHashes: [...hashes], marketOrigin: 'https://salarymate.sparcgx2420.chatgpt.site', webV76: true });
  const metaPolicy = policy.split('; ').filter(d => !d.startsWith('frame-ancestors ')).join('; ');
  const blocks = codes.map(code => {
    const script = '<script src="./' + folder + code + '.js"></script>';
    return '<script type="application/json" id="smx-ui-' + code + '">' + htmlJson(script) + '</script>';
  });
  files.set('index.html', [
    '<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8">',
    '<meta http-equiv="Content-Security-Policy" content="' + metaPolicy + '">',
    '<meta name="salarymate-build" content="' + build + '">',
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
    '<meta name="theme-color" content="#edf0f3"><meta name="apple-mobile-web-app-capable" content="yes">',
    '<link rel="manifest" href="./manifest.webmanifest"><link rel="apple-touch-icon" href="./icons/icon-192.png">',
    '<link rel="icon" href="./icons/icon-192.png">', ...blocks,
    ...['web-view', 'web-host', 'shell'].map(file => '<script src="./' + folder + file + '.js"></script>'), ''
  ].join('\n'));
  pwa.name = 'SalaryMate v7.6 個人薪資與投資管理';
  pwa.short_name = 'SalaryMate';
  files.set('manifest.webmanifest', JSON.stringify(pwa) + '\n');
  const core = ['./', './index.html', './manifest.webmanifest', ...pwa.icons.map(icon => icon.src),
    ...[...files.keys()].filter(file => file.startsWith(folder)).map(file => './' + file)];
  const coreHashes = Object.fromEntries(core.filter(name => name !== './').map(name => {
    const bytes = icons.get(name) ?? files.get(name.slice(2));
    if (bytes == null) throw new Error('Missing offline resource: ' + name);
    return [name, 'sha256-' + digest(bytes).digest('base64')];
  }));
  files.set('sw.js', serviceWorker(legacyWorker, build, core, coreHashes, patches, installer));
  return { files, policy, version: manifest.version, build, folder, assets: manifest.assets, icons: pwa.icons };
}

// Create the Pages tree, without writing over the native/desktop source assets.
export async function writeWebRelease(destination) {
  const out = path.resolve(destination);
  if (out === legacy || out.startsWith(legacy + path.sep)) throw new Error('Choose a separate web output directory');
  const web = await buildWebRelease();
  for (const [name, content] of web.files) {
    await mkdir(path.dirname(path.join(out, name)), {recursive: true});
    await writeFile(path.join(out, name), content);
  }
  const assets = [...web.assets.map(a => ['art/' + a.file, a.sha256]), ...web.icons.map(i => [i.src, null])];
  for (const [name, expected] of assets) {
    const bytes = await readFile(path.join(legacy, name));
    if (expected && digest(bytes).digest('hex') !== expected) throw new Error('Asset mismatch: ' + name);
    await mkdir(path.dirname(path.join(out, name)), {recursive: true});
    await writeFile(path.join(out, name), bytes);
  }
  return web;
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (!process.argv[2]) throw new Error('Usage: node scripts/build-web-v76.mjs <output directory>');
  const web = await writeWebRelease(process.argv[2]);
  console.log('SalaryMate web', web.build, path.resolve(process.argv[2]));
}
