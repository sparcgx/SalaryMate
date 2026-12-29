import {upgrade870} from './v870/upgrade.mjs';
import {upgrade830} from './v830/upgrade.mjs';
import {upgrade800} from './v800/upgrade.mjs';
import {upgrade712} from './v712/upgrade.mjs';
import {upgrade79} from './v790/upgrade.mjs';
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
const folder=join(root,'releases/web/v8.7.0');
await mkdir(folder,{recursive:true});
const template=gunzipSync(await readFile(join(folder,'../v7.7.6/source.html.gz'))).toString('utf8');
// Both versions use the same immutable artwork. Verify all input before building.
const previous=gunzipSync(await readFile(join(folder,'../v7.7.5/source.html.gz'))).toString('utf8');
const baseline=Buffer.from(previous.replace(/@@ART\[([a-zA-Z0-9.-]+)\]@@/g,(_,name)=>readFileSync(join(root,'dist/dev/v5.0.0-dev.2/art',name)).toString('base64')));
if(createHash('sha256').update(baseline).digest('hex')!=='ebf187bde474803443bc6704606ec68b632c9956c6bc59b9f8b1ecd7f42e5640') throw Error('Artwork source mismatch');
const art=baseline.toString('utf8').split('<script type="text/plain" id="smx-art">').at(-1).split('</script>')[0];
const raw778=Buffer.from(upgrade(promote(template.replace('@@SMX_ART_775@@',()=>art))));
if(createHash('sha256').update(raw778).digest('hex')!=='68964144494238f52860bed8dcb26173ce3b10df93fb9db0924516a2b4095ffd') throw Error('v7.7.8 input digest mismatch');
const raw790=Buffer.from(upgrade79(raw778.toString('utf8')));
if(createHash('sha256').update(raw790).digest('hex')!=='929b968e2a6e8f81702146732ee28bac97fdec7a320cd083d2b2685bccb97ba7') throw Error('v7.9.0 input digest mismatch');
const raw712=Buffer.from(upgrade712(raw790.toString('utf8')));
if(createHash('sha256').update(raw712).digest('hex')!=='e825bd4229749a60c55fa5aea9f6436ec26044fb3ed5d1ac93349dcc22633ff9') throw Error('v7.12.0 input digest mismatch');
const raw800=Buffer.from(upgrade800(raw712.toString('utf8')));
if(createHash('sha256').update(raw800).digest('hex')!=='c0ebccfcc838bedafe8bd8f95b49de5bf3d0612a7c536c31281a039c2ab61b1b') throw Error('v8.0.0 input digest mismatch');
const raw830=Buffer.from(upgrade830(raw800.toString('utf8')));
if(createHash('sha256').update(raw830).digest('hex')!=='bdbbe78efde130831a16e4b825d239d4de896e5257fa6b8626c0d91d38a64bda') throw Error('v8.3.0 input digest mismatch');
const raw=Buffer.from(upgrade870(raw830.toString('utf8')));
if(createHash('sha256').update(raw).digest('hex')!=='f943343a2c2e746a6ff765ab7f92c20134ed8e74735700e9134938007dd52173') throw Error('v8.7.0 release digest mismatch');
await writeFile(join(folder,'SalaryMate.html'),raw);
for(const name of ['package.json','package-lock.json']){
 const file=join(native,name), data=JSON.parse(await readFile(file));
 data.version='8.7.0';
 if(data.packages)data.packages[''].version=data.version;
 if(data.build){data.desktopRelease=1;data.build.dmg.title='SalaryMate v8.7.0';data.build.buildVersion='8700001';data.description='SalaryMate v8.7.0 個人薪資與投資管理';}
 await writeFile(file,JSON.stringify(data,null,2)+'\n');
}
// The classic desktop view needs its existing native backup and PDF hooks.
// Reuse the same palette and theme handlers as the offline edition in its startup closure.
const v5=JSON.parse(raw.toString().match(/id="smx-ui-v5">(.*?)<\/script>/s)[1]);
const start=v5.indexOf('    const V5_GRADIENT_THEMES ='),end=v5.indexOf('    /* v7.7：5.0 的「設定」',start);
if(start<0||end<=start||!v5.slice(start,end).includes('window.SalaryMateThemeBridge')) throw Error('Missing classic theme bridge');
const hooks=join(native,'renderer/app-hooks.js');
const hooksBase=(await readFile(hooks,'utf8')).split('// Begin desktop 870 theme')[0].trimEnd();
await writeFile(hooks,patchHooks(hooksBase+'\n// Begin desktop 870 theme\n'+v5.slice(start,end)+'\nwindow.SalaryMateEclipse?.refresh();\n'));
const builder=join(root,'scripts/build-desktop-assets.mjs');
const historic="{version:'7.6.1',package:5,date:'2026-12-08',tag:'\"+desktopTag+\"'";
// Protect older desktop history from text-only version migrations.
const update="{version:'8.7.0',package:1,date:'2026-12-29',tag:'v8.7.0-desktop.1',title:['投資規劃與財務目標','Investment planning and financial goals'],items:[['整合薪資、現金流與投資規劃，追蹤財務目標。','Track financial goals using payroll, cash flow and investment plans.']]},\\n  {version:'8.6.0',date:'2026-12-29',title:['風險提醒','Risk alerts'],items:[['整合於 v8.7.0。設定提醒條件，檢查投資風險。','Included in v8.7.0. Configure alerts and review portfolio risk.']]},\\n  {version:'8.5.0',date:'2026-12-29',title:['資產配置與定期定額','Allocation and recurring investments'],items:[['整合於 v8.7.0。比較持股配置與目標，安排定期投入。','Included in v8.7.0. Compare holdings with allocation targets and plan recurring investments.']]},\\n  {version:'8.4.0',date:'2026-12-29',title:['券商帳戶與對帳','Broker accounts and reconciliation'],items:[['整合於 v8.7.0。核對持股、交割現金與 CSV 匯入結果。','Included in v8.7.0. Reconcile holdings, cash settlements and CSV imports.']]},\\n  {version:'@@DESKTOP_830@@',package:1,date:'2026-12-29',tag:'v@@DESKTOP_830@@-desktop.1',title:['投資績效','Investment performance'],items:[['三套介面都能查看投資績效與現金流。','Review performance and cash flows across all three layouts.']]},\\n  {version:'8.2.0',date:'2026-12-29',title:['股息核對','Dividend reconciliation'],items:[['整合於 v@@DESKTOP_830@@。核對股息與入帳紀錄。','Included in v@@DESKTOP_830@@. Reconcile dividends with receipts.']]},\\n  {version:'8.1.0',date:'2026-12-29',title:['投資總覽和查詢','Portfolio overview and search'],items:[['整合於 v@@DESKTOP_830@@。依帳戶查詢持股與交易。','Included in v@@DESKTOP_830@@. Review holdings and transactions by account.']]},\\n  {version:'8.0.1',date:'2026-12-29',title:['交易與估值修正','Transaction and valuation fixes'],items:[['整合於 v@@DESKTOP_830@@。保留成交時間、費稅和分割資料，標示暫估與舊報價。','Included in v@@DESKTOP_830@@. Preserve trade times, fees, taxes and splits. Flag estimates and stale quotes.']]},\\n  {version:'@@DESKTOP_800@@',package:1,date:'2026-12-29',tag:'v@@DESKTOP_800@@-desktop.1',title:['個人財務整合','Personal finance'],items:[['整合資產、負債和現金流，加入薪資單辨識與核對。','Review assets, debts, cash flow and payslips.'],['提供可選用的跨裝置加密同步。請先備份資料並妥善保管同步資料。','Optional encrypted sync across devices. Back up your data and protect your sync credentials.']]},\\n  {version:'@@DESKTOP_712@@',package:1,date:'2026-12-29',tag:'v@@DESKTOP_712@@-desktop.1',title:['個人化工作區與十六款漸層','Personal workspace and 16 gradients'],items:[['自訂首頁、釘選捷徑、隱藏金額與快捷操作。','Customize the dashboard, pin shortcuts and hide amounts.'],['三個介面共用十六種漸層插畫，支援柔和、標準及濃彩。','All three interfaces share 16 illustrated palettes with three background intensities.']]},\\n  {version:'7.11.0',date:'2026-12-29',title:['個股明細與交易匯入','Asset details and transaction import'],items:[['整合於 v@@DESKTOP_712@@。查看交易、成本與股息，預覽券商 CSV 並檢查重複資料。','Included in v@@DESKTOP_712@@. Review transactions, costs and dividends and check broker CSVs for duplicates.']]},\\n  {version:'7.10.0',date:'2026-12-29',title:['智慧提醒','Smart reminders'],items:[['整合於 v@@DESKTOP_712@@。設定發薪、出勤、休假、補休與備份提醒。','Included in v@@DESKTOP_712@@. Configure payroll, attendance, leave, compensatory time and backup reminders.']]},\\n  {version:'@@DESKTOP_790@@',package:1,date:'2026-12-28',tag:'v@@DESKTOP_790@@-desktop.1',title:['智慧薪資、排班與月結管理','Pay forecasts, scheduling and monthly close'],items:[['試算當月實領、薪資目標與全年收入。薪資核對完成後可鎖定月份。','Estimate take-home pay and annual earnings, set pay goals and lock reconciled periods.']]},\\n  {version:'7.8.0',date:'2026-12-28',title:['批次加班與排班','Batch overtime and scheduling'],items:[['整合於 v@@DESKTOP_790@@。新增循環班表、常用範本、多日期加班與上批復原。','Included in v@@DESKTOP_790@@. Add shift rotations, presets, batch overtime and undo.']]},\\n  {version:'7.7.9',date:'2026-12-28',title:['補休、薪資核對與備份差異','Time off, reconciliation and backup comparison'],items:[['整合於 v@@DESKTOP_790@@。修正跨年補休餘額。薪資或出勤異動後提醒重新核對，匯入前可查看資料差異。','Included in v@@DESKTOP_790@@. Correct expired leave totals, flag changed payroll entries and compare backup data.']]},\\n  {version:'7.7.8',package:1,date:'2026-12-20',tag:'v7.7.8-desktop.1',title:['漸層配色強化與三介面排版修正','Gradient previews and layout fixes'],items:[['16 款漸層配色新增專屬預覽，強化主畫面、頁首與導覽列的色彩。','Preview all 16 gradients on the dashboard, header and navigation.'],['修正 5.0、6.0、7.0 排版，切換配色時保留風格。','Fix layout issues across all three views and keep the selected style when changing palettes.']]},\\n  {version:'7.7.7',package:1,date:'2026-12-20',tag:'v7.7.7-desktop.1',title:['出勤月曆對齊與 10 小時快選','Calendar alignment and 10h preset'],items:[['修正當日紀錄遮住休假統計，6.0 與 7.0 出勤月曆加入 10h 快選。','Correct day panel positioning and add a 10h overtime shortcut in layouts 6 and 7.']]},\\n  {version:'7.7.6',package:1,date:'2026-12-20',tag:'v7.7.6-desktop.1',title:['十大主題與跨年度修正','Ten themes and year-end fixes'],items:[['新增主題放大預覽與強化開關，改善跨年出勤、年度統計與備份還原。','Preview and customize themes, with year-end attendance and backup fixes.']]},\\n  {version:'7.7.5',package:1,date:'2026-12-16',tag:'v7.7.5-desktop.1',title:['日蝕深淺色開關與玻璃滑塊選單','Light and dark modes and glass menu slider'],items:[['記住深淺色配色與風格，改善深色文字對比。','Save light and dark palettes and improve contrast.']]},\\n  ";
let build=(await readFile(builder,'utf8')).replace(historic,update+historic.replace('"+desktopTag+"','v7.6.1-desktop.5')).replace("source:'releases/web/v7.6.1 +","source:'releases/web/v8.7.0 +");
const startup="let startup=await fs.readFile(path.join(stage,'startup.js'),'utf8');";
const ref='<script defer src="./desktop-features.js"></script>';
const validateStartup='new vm.Script(startup);';
if(build.split(validateStartup).length!==2)throw Error('Missing final startup validation');
if(!build.includes(startup)||!build.includes(ref)||!build.includes(update))throw Error('Missing desktop adapter boundary');
build="import {patchClassic870,apply87Backup} from './v870/upgrade.mjs';\nimport {patchClassic830,apply83Backup} from './v830/upgrade.mjs';\nimport {patchStocksUI} from './v830/native.mjs';\nimport {patchClassic800} from './v800/upgrade.mjs';\nimport {patchClassic712} from './v712/upgrade.mjs';\nimport {patchClassic79,patchCreditKey} from './v790/upgrade.mjs';\nimport {classicYR1} from './classic-yr1.mjs';\nimport {patchStartup} from './classic-looks-778.mjs';\n"+
  build.replace(startup,startup+"\nstartup=patchStartup(classicYR1(startup));")
       .replace(validateStartup,"await fs.writeFile(path.join(stage,'backup.js'),apply87Backup(apply83Backup(patchCreditKey(await fs.readFile(path.join(stage,'backup.js'),'utf8')))));\nconst stockUIFile=path.join(stage,'stocks-ui.js');\nconst updatedUI=patchStocksUI(await fs.readFile(stockUIFile,'utf8'));\nnew vm.Script(updatedUI);await fs.writeFile(stockUIFile,updatedUI);\nstartup=patchClassic870(patchClassic830(patchClassic800(patchClassic712(patchClassic79(startup))))).replaceAll('@@DESKTOP_830@@','8.3.0').replaceAll('@@DESKTOP_800@@','8.0.0').replaceAll('@@DESKTOP_790@@','7.9.0').replaceAll('@@DESKTOP_712@@','7.12.0');\n"+validateStartup)
       .replace(ref,ref+'\\n  <script defer src="./reference-data.js"></script>');
build=build.replace('桌面版資料儲存在此電腦，與網站及 Android 分開。','桌面版預設將資料存於本機。跨裝置同步需自行啟用。');
await writeFile(builder,build);

const adapters=join(native,'scripts/build-interfaces.mjs');
await writeFile(adapters,`import {patchShell} from '../../scripts/classic-looks-778.mjs';
import {entry,writeDesktopBridge} from '../../scripts/standalone-870.mjs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
export async function buildInterfaces(stage,classic,desktopPolicy){
 const page=await entry({classic,bridge:true,adaptShell:patchShell});
 await writeDesktopBridge(stage,new URL('../renderer/web-bridge.js',import.meta.url));
 await writeFile(path.join(stage,'index.html'),page.html);
 return desktopPolicy.replace("script-src 'self'", "script-src 'self' "+page.hashes.join(' ')).replace("connect-src 'self'", "connect-src 'self' https://salarymate.sparcgx2420.chatgpt.site https://ws.api.cnyes.com https://api.finmindtrade.com https://www.twse.com.tw https://open.er-api.com https://cdn.jsdelivr.net https://raw.githubusercontent.com");
}
`);

const {entry}=await import('./standalone-870.mjs');
const offline=await entry({offline:true});
if(!Buffer.from(offline.html).equals(raw)) throw Error('Unexpected offline output');
await writeFile(join(folder,'SalaryMate_v8.7.0_offline.html'),offline.html);
