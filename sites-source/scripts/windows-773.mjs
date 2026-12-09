import {readFile,writeFile,copyFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),native=join(root,'native-desktop');
const folder=join(root,'releases/web/v7.7.3');
const template=gunzipSync(await readFile(join(folder,'source.html.gz'))).toString('utf8');
const raw=Buffer.from(template.replace(/@@ART\[([a-zA-Z0-9.-]+)\]@@/g,(_,name)=>readFileSync(join(root,'dist/dev/v5.0.0-dev.2/art',name)).toString('base64')));
await writeFile(join(folder,'SalaryMate.html'),raw);

if(createHash('sha256').update(raw).digest('hex')!=='1305740390d867f9db830a83e9f37a317749031ba0d3397defd7bc908fbc856b') throw Error('Release input digest mismatch');
for(const name of ['package.json','package-lock.json']){
 const file=join(native,name), data=JSON.parse(await readFile(file));
 data.version='7.7.3';
 if(data.packages)data.packages[''].version=data.version;
 if(data.build){data.desktopRelease=1;data.build.buildVersion='7070301';data.description='SalaryMate v7.7.3 個人薪資與投資管理';}
 await writeFile(file,JSON.stringify(data,null,2)+'\n');
}
const adapters=join(native,'scripts/build-interfaces.mjs');
await writeFile(adapters,`import {entry} from '../../scripts/standalone-773.mjs';
import {copyFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
export async function buildInterfaces(stage,classic,desktopPolicy){
 const page=await entry({classic,bridge:true});
 await copyFile(new URL('../renderer/web-bridge.js',import.meta.url),path.join(stage,'web-bridge.js'));
 await writeFile(path.join(stage,'index.html'),page.html);
 return desktopPolicy.replace("script-src 'self'", "script-src 'self' "+page.hashes.join(' ')).replace("connect-src 'self'", "connect-src 'self' https://salarymate.sparcgx2420.chatgpt.site https://ws.api.cnyes.com https://api.finmindtrade.com https://www.twse.com.tw https://open.er-api.com https://cdn.jsdelivr.net https://raw.githubusercontent.com");
}
`);
const assets=join(root,'scripts/build-desktop-assets.mjs');
let code=await readFile(assets,'utf8');
code=code.replace("previousRelease+'download/'+desktopTag+'/SalaryMate_v'+pkg.version+'_mac_arm64.dmg'","previousRelease+'download/v7.6.1-desktop.5/SalaryMate_v7.6.1_mac_arm64.dmg'");
await writeFile(assets,code);
