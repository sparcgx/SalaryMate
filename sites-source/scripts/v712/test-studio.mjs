// Full offline file verification in CI, independent of the browser layout sweep.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import {scenes,palette} from './scenes.mjs';
const read=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const data=process.argv[2]?fs.readFileSync(process.argv[2],'utf8'):read('../../releases/web/v7.12.0/SalaryMate.html');
const shell=data.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
new Script(shell);
const themes=JSON.parse(shell.match(/var THEMES = (\[.*\]);/)[1]);
const seen=[new Set(),new Set(),new Set(),new Set()];
assert.equal(themes.length,16);
assert.deepEqual(themes.map(t=>t[0]),Object.keys(scenes));
for(const [k,name,title,paint] of themes){
 const p=palette(k);assert.equal(p.title,title);assert.equal(p.paint,paint);
 assert(shell.includes(JSON.stringify(p.css).slice(1,-1)));
 const art=decodeURIComponent(p.css.match(/data:image\/svg\+xml,([^"]+)/)[1]);
 assert(art.startsWith('<svg ')&&art.endsWith('</svg>'));
 assert(!/NaN|undefined|<script|onload=|href=/i.test(art));
 [paint,art,p.css.match(/--sv-haze:([^;]+)/)[1],name].forEach((x,i)=>seen[i].add(x))
}
assert.deepEqual(seen.map(x=>x.size),[16,16,16,16]);
for(const f of ['workspace.js','portfolio.js','reminders.js'])assert(shell.includes(read(f).trim()),f);
assert(shell.includes(JSON.stringify(read('style.css'))));
const history=JSON.parse(shell.match(/var RELEASES = (\[.*\]);/)[1]);
assert.deepEqual(history.slice(0,4).map(x=>x[0]),['v7.12.0','v7.11.0','v7.10.0','v7.9.0']);
const all=[...data.matchAll(/<script type="application\/json" id="smx-ui-v([567])">([\s\S]*?)<\/script>/g)];
assert.equal(all.length,3);
for(const [,v,raw] of all){
 const view=JSON.parse(raw);
 assert(view.includes('annual12:')&&view.includes('entries12:')&&view.includes('markExport()'),v);
 for(const [,attr,part] of view.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))if(!/type=|src=/.test(attr))new Script(part);
}
console.log('PASS: 16 matching swatches, backgrounds and embedded illustrations, 3 embedded views, release history and shared modules.',createHash('sha256').update(data).digest('hex'));
