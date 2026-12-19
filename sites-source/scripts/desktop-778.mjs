import {upgrade} from './interface-778.mjs';
import {promote} from './attendance-777.mjs';
import {patchHooks} from './classic-looks-778.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),native=join(root,'native-desktop');
const folder=join(root,'releases/web/v7.7.8');
await mkdir(folder,{recursive:true});
const template=gunzipSync(await readFile(join(folder,'../v7.7.6/source.html.gz'))).toString('utf8');
// Both versions use the same immutable artwork. Verify all input before building.
const previous=gunzipSync(await readFile(join(folder,'../v7.7.5/source.html.gz'))).toString('utf8');
const baseline=Buffer.from(previous.replace(/@@ART\[([a-zA-Z0-9.-]+)\]@@/g,(_,name)=>readFileSync(join(root,'dist/dev/v5.0.0-dev.2/art',name)).toString('base64')));
if(createHash('sha256').update(baseline).digest('hex')!=='ebf187bde474803443bc6704606ec68b632c9956c6bc59b9f8b1ecd7f42e5640') throw Error('Artwork source mismatch');
const art=baseline.toString('utf8').split('<script type="text/plain" id="smx-art">').at(-1).split('</script>')[0];
const raw=Buffer.from(upgrade(promote(template.replace('@@SMX_ART_775@@',()=>art))));
if(createHash('sha256').update(raw).digest('hex')!=='68964144494238f52860bed8dcb26173ce3b10df93fb9db0924516a2b4095ffd') throw Error('Release input digest mismatch');
await writeFile(join(folder,'SalaryMate.html'),raw);
for(const name of ['package.json','package-lock.json']){
 const file=join(native,name), data=JSON.parse(await readFile(file));
 data.version='7.7.8';
 if(data.packages)data.packages[''].version=data.version;
 if(data.build){data.desktopRelease=1;data.build.dmg.title='SalaryMate v7.7.8';data.build.buildVersion='7070801';data.description='SalaryMate v7.7.8 個人薪資與投資管理';}
 await writeFile(file,JSON.stringify(data,null,2)+'\n');
}
// The classic desktop view needs its existing native backup and PDF hooks.
// Reuse the same palette and theme handlers as the offline edition in its startup closure.
const v5=JSON.parse(raw.toString().match(/id="smx-ui-v5">(.*?)<\/script>/s)[1]);
const start=v5.indexOf('    const V5_GRADIENT_THEMES ='),end=v5.indexOf('    /* v7.7：5.0 的「設定」',start);
if(start<0||end<=start||!v5.slice(start,end).includes('window.SalaryMateThemeBridge')) throw Error('Missing classic theme bridge');
const hooks=join(native,'renderer/app-hooks.js');
const hooksBase=(await readFile(hooks,'utf8')).split('// Begin desktop 778 theme')[0].trimEnd();
await writeFile(hooks,patchHooks(hooksBase+'\n// Begin desktop 778 theme\n'+v5.slice(start,end)+'\nwindow.SalaryMateEclipse?.refresh();\n'));
const builder=join(root,'scripts/build-desktop-assets.mjs');
const historic="{version:'7.6.1',package:5,date:'2026-12-08',tag:'\"+desktopTag+\"'";
const update="{version:'7.7.8',package:1,date:'2026-12-20',tag:'v7.7.8-desktop.1',title:['漸層配色強化與三介面排版修正','Gradient previews and layout fixes'],items:[['16 款漸層配色新增專屬預覽，強化主畫面、頁首與導覽列的色彩。','Preview all 16 gradients on the dashboard, header and navigation.'],['修正 5.0、6.0、7.0 排版，切換配色時保留風格。','Fix layout issues across all three views and keep the selected style when changing palettes.']]},\\n  {version:'7.7.7',package:1,date:'2026-12-20',tag:'v7.7.7-desktop.1',title:['出勤月曆對齊與 10 小時快選','Calendar alignment and 10h preset'],items:[['修正當日紀錄遮住休假統計，6.0 與 7.0 出勤月曆加入 10h 快選。','Correct day panel positioning and add a 10h overtime shortcut in layouts 6 and 7.']]},\\n  {version:'7.7.6',package:1,date:'2026-12-20',tag:'v7.7.6-desktop.1',title:['十大主題與跨年度修正','Ten themes and year-end fixes'],items:[['新增主題放大預覽與強化開關，改善跨年出勤、年度統計與備份還原。','Preview and customize themes, with year-end attendance and backup fixes.']]},\\n  {version:'7.7.5',package:1,date:'2026-12-16',tag:'v7.7.5-desktop.1',title:['日蝕深淺色開關與玻璃滑塊選單','Light and dark modes and glass menu slider'],items:[['記住深淺色配色與風格，改善深色文字對比。','Save light and dark palettes and improve contrast.']]},\\n  ";
let build=(await readFile(builder,'utf8')).replace(historic,update+historic.replace('"+desktopTag+"','v7.6.1-desktop.5')).replace("source:'releases/web/v7.6.1 +","source:'releases/web/v7.7.8 +");
const startup="let startup=await fs.readFile(path.join(stage,'startup.js'),'utf8');";
const ref='<script defer src="./desktop-features.js"></script>';
if(!build.includes(startup)||!build.includes(ref)||!build.includes(update))throw Error('Missing desktop adapter boundary');
build="import {classicYR1} from './classic-yr1.mjs';\nimport {patchStartup} from './classic-looks-778.mjs';\n"+
  build.replace(startup,startup+"\nstartup=patchStartup(classicYR1(startup));")
       .replace(ref,ref+'\\n  <script defer src="./reference-data.js"></script>');
await writeFile(builder,build);

const adapters=join(native,'scripts/build-interfaces.mjs');
await writeFile(adapters,`import {patchShell} from '../../scripts/classic-looks-778.mjs';
import {entry} from '../../scripts/standalone-778.mjs';
import {copyFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
export async function buildInterfaces(stage,classic,desktopPolicy){
 const page=await entry({classic,bridge:true,adaptShell:patchShell});
 await copyFile(new URL('../renderer/web-bridge.js',import.meta.url),path.join(stage,'web-bridge.js'));
 await writeFile(path.join(stage,'index.html'),page.html);
 return desktopPolicy.replace("script-src 'self'", "script-src 'self' "+page.hashes.join(' ')).replace("connect-src 'self'", "connect-src 'self' https://salarymate.sparcgx2420.chatgpt.site https://ws.api.cnyes.com https://api.finmindtrade.com https://www.twse.com.tw https://open.er-api.com https://cdn.jsdelivr.net https://raw.githubusercontent.com");
}
`);

const {entry}=await import('./standalone-778.mjs');
const offline=await entry({offline:true});
if(!Buffer.from(offline.html).equals(raw)) throw Error('Unexpected offline output');
await writeFile(join(folder,'SalaryMate_v7.7.8_offline.html'),offline.html);
