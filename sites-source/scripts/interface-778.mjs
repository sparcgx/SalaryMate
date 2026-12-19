import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {paletteCss} from './gradient-778.mjs';
import {hash} from './standalone-778.mjs';
import {webV5} from './v5patch.mjs';
import {fix6,fix7} from './layout-778.mjs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const notes=['16 款漸層配色新增專屬預覽，強化背景、頁首及導覽色彩，切換配色時保留已選的介面風格。','修正設定側欄、出勤表單、試算表格及薪資單的位移與重疊。'];
const title='漸層配色強化與三介面排版修正';
const one=(s,b,a)=>{const p=s.split(b);assert.equal(p.length,2,'Unexpected anchor: '+b.slice(0,68));return p.join(a)};
const blocks=s=>[...s.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
export function upgrade(input){
  assert.equal(createHash('sha256').update(input).digest('hex'),'aaafacd14b64dba943522e2eb21cb814da007ec029b4462d4735971ee92450ea');
  const orig=input.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
  const history=orig.match(/  var RELEASES = (\[\[.*\]\]);/)[1];
  const list=JSON.parse(history);
  list.forEach(r=>r[3]=false);list.unshift(['v7.7.8',title,'2026-12-20',true,notes]);
  const update=s=>s.replaceAll('7.7.7','7.7.8');
  const current=s=>one(update(s),update(history),JSON.stringify(list));
  let shell=current(orig);
  const themeStart=shell.indexOf('  function appearance(k, host) {'),themeEnd=shell.indexOf('    var styleKey = host.style',themeStart);
  assert(themeStart>0&&themeEnd>themeStart);
  shell=shell.slice(0,themeStart)+read('palettes-778.js')+'\n  function appearance(k, host) {\n    var themes=palettePanel(k,host);\n'+shell.slice(themeEnd);
  const css=paletteCss+'\n'+read('vivid-778.css');
  shell=one(shell,'    style.textContent=lookCss;', '    style.textContent=lookCss+"\\n"+'+JSON.stringify(css)+';');
  shell=one(shell,"    else installLookCss();","    else installLookCss();\n    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',observeBar,{once:true});else observeBar();");
  let html=one(input,orig,shell);
  const ids=[];
  html=html.replace(/(<script type="application\/json" id="smx-ui-v([567])">)(.*?)<\/script>/gs,(_,open,id,data)=>{
    ids.push(id);
    const before=JSON.parse(data);
    let s;
    if(id==='5'){
      const hist='  {"version":"7.7.7","date":"2026-12-20","title":["出勤月曆對齊與 10 小時快選",';
      const row={version:'7.7.8',date:'2026-12-20',title:[title,'Enhanced gradients and layout fixes'],items:[[notes[0],'Preview all 16 gradients without losing your style.'],[notes[1],'Fix calendar, payroll and settings layouts.']]};
      s=one(update(webV5(before)),update(hist),'  '+JSON.stringify(row)+',\n'+hist);
    }else if(id==='6'){
      s=current(fix6(before));
      s=one(s,'border-radius: 18px 14px 20px 13px;\n      position: relative;','border-radius: 18px 14px 20px 13px;');
    }else{
      s=current(fix7(before));
    }
    const b=blocks(before),a=blocks(s);
    assert.equal(a.length,b.length);
    a.forEach((v,i)=>{if(v!==b[i])s=s.replaceAll(hash(b[i]),hash(v));});
    return open+JSON.stringify(s).replaceAll('</','<\\/')+'</script>';
  });
  assert.deepEqual(ids.sort(),['5','6','7']);return html;
}

