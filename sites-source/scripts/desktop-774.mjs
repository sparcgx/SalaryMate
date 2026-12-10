import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),native=join(root,'native-desktop');
const folder=join(root,'releases/web/v7.7.4');
const template=gunzipSync(await readFile(join(folder,'source.html.gz'))).toString('utf8');
const raw=Buffer.from(template.replace(/@@ART\[([a-zA-Z0-9.-]+)\]@@/g,(_,name)=>readFileSync(join(root,'dist/dev/v5.0.0-dev.2/art',name)).toString('base64')));
await writeFile(join(folder,'SalaryMate.html'),raw);

if(createHash('sha256').update(raw).digest('hex')!=='e3708270bc774cabd8458da455e8abafb1dff0d5b109fa83f4af9cd1627322b2') throw Error('Release input digest mismatch');
for(const name of ['package.json','package-lock.json']){
 const file=join(native,name), data=JSON.parse(await readFile(file));
 data.version='7.7.4';
 if(data.packages)data.packages[''].version=data.version;
 if(data.build){data.desktopRelease=1;data.build.dmg.title='SalaryMate v7.7.4';data.build.buildVersion='7070401';data.description='SalaryMate v7.7.4 個人薪資與投資管理';}
 await writeFile(file,JSON.stringify(data,null,2)+'\n');
}
const adapters=join(native,'scripts/build-interfaces.mjs');
await writeFile(adapters,`import {entry} from '../../scripts/standalone-774.mjs';
import {copyFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
export async function buildInterfaces(stage,classic,desktopPolicy){
 const page=await entry({classic,bridge:true});
 await copyFile(new URL('../renderer/web-bridge.js',import.meta.url),path.join(stage,'web-bridge.js'));
 await writeFile(path.join(stage,'index.html'),page.html);
 return desktopPolicy.replace("script-src 'self'", "script-src 'self' "+page.hashes.join(' ')).replace("connect-src 'self'", "connect-src 'self' https://salarymate.sparcgx2420.chatgpt.site https://ws.api.cnyes.com https://api.finmindtrade.com https://www.twse.com.tw https://open.er-api.com https://cdn.jsdelivr.net https://raw.githubusercontent.com");
}
`);

const {entry}=await import('./standalone-774.mjs');
const offline=await entry({offline:true});
await writeFile(join(folder,'SalaryMate_v7.7.4_offline.html'),offline.html);
