import {upgrade} from '../../scripts/interface-778.mjs';
import {promote} from '../../scripts/attendance-777.mjs';
import {patchHooks} from '../../scripts/classic-looks-778.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url)),native=join(root,'native-desktop');
const folder=join(root,'releases/web/v7.9.0');
await mkdir(folder,{recursive:true});
const template=gunzipSync(await readFile(join(folder,'../v7.7.6/source.html.gz'))).toString('utf8');
// Both versions use the same immutable artwork. Verify all input before building.
const previous=gunzipSync(await readFile(join(folder,'../v7.7.5/source.html.gz'))).toString('utf8');
const baseline=Buffer.from(previous.replace(/@@ART\[([a-zA-Z0-9.-]+)\]@@/g,(_,name)=>readFileSync(join(root,'dist/dev/v5.0.0-dev.2/art',name)).toString('base64')));
if(createHash('sha256').update(baseline).digest('hex')!=='ebf187bde474803443bc6704606ec68b632c9956c6bc59b9f8b1ecd7f42e5640') throw Error('Artwork source mismatch');
const art=baseline.toString('utf8').split('<script type="text/plain" id="smx-art">').at(-1).split('</script>')[0];
const raw778=Buffer.from(upgrade(promote(template.replace('@@SMX_ART_775@@',()=>art))));
if(createHash('sha256').update(raw778).digest('hex')!=='68964144494238f52860bed8dcb26173ce3b10df93fb9db0924516a2b4095ffd') throw Error('v7.7.8 input digest mismatch');
const source=raw778.toString('utf8');
export const from778=k=>k==='shell'?source.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1]:
 JSON.parse(source.split('<script type="application/json" id="smx-ui-v'+k+'">')[1].split('</script>')[0]);
