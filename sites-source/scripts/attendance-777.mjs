// Rebuild 7.7.7 from the exact release-776 input without duplicating the artwork.
import {hash} from './standalone-777.mjs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const label='出勤月曆對齊與 10 小時快選';
const notes=['修正開啟主題強化效果後，當日紀錄表單下移並遮住休假統計的問題。','6.0 與 7.0 出勤月曆新增 10h 加班快選，原有平日及休息日預填值不變。'];
const replaceOne=(s,key,value)=>{
  const parts=s.split(key);
  assert.equal(parts.length,2,'Unexpected release boundary '+key);
  return parts.join(value);
};
const blocks=s=>[...s.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
export function promote(input){
  assert.equal(createHash('sha256').update(input).digest('hex'),'f7645f40e13c23ce72c59de98a60ac8936aef23c7735239ca436fe97390f4189');
  const shell=input.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
  const history=shell.match(/  var RELEASES = (\[\[.*\]\]);/)[1];
  const entries=JSON.parse(history);
  entries.forEach(row=>row[3]=false);
  entries.unshift(['v7.7.7',label,'2026-12-20',true,notes]);
  const current=s=>replaceOne(s.replaceAll('7.7.6','7.7.7'),history.replaceAll('7.7.6','7.7.7'),JSON.stringify(entries));
  // The theme rule decorates ordinary panels. The attendance panel owns its
  // positioning at both breakpoints, and remains the anchor for its ::after.
  const css=shell.match(/var lookCss = (".*");/)[1];
  const declaration='{\n    position:relative;isolation:isolate\n  }';
  const fixedCss=replaceOne(JSON.parse(css),declaration,':not(.day-card,.day-inspector)'+declaration);
  let html=replaceOne(input,shell,current(replaceOne(shell,css,JSON.stringify(fixedCss))));
  const seen=[];
  html=html.replace(/(<script type="application\/json" id="smx-ui-v([567])">)(.*?)<\/script>/gs,(_,open,id,data)=>{
    seen.push(id);
    const before=JSON.parse(data);
    let s;
    if(id==='5'){
      const row={version:'7.7.7',date:'2026-12-20',title:[label,'Calendar alignment and 10h preset'],items:[[notes[0],'Keep the day form above leave totals.'],[notes[1],'Add the 10h preset in layouts 6 and 7.']]};
      const marker='  {"version":"7.7.7","date":"2026-12-20","title":["十大主題與跨年度修正",';
      s=replaceOne(before.replaceAll('7.7.6','7.7.7'),marker,'  '+JSON.stringify(row)+',\n'+marker.replace('7.7.7','7.7.6'));
    }else{
      s=replaceOne(current(before),'[1, 1.5, 2, 3, 4, 8].map(h =>','[1, 1.5, 2, 3, 4, 8, 10].map(h =>');
      if(id==='7'){
        s=replaceOne(s,'.day-card { position: sticky; top: 76px; }','.day-card { position: sticky; top: 76px; isolation: isolate; }');
        s=replaceOne(s,'.day-card, .studio-preview { position: static; }','.day-card { position: relative; top: auto; }\n      .studio-preview { position: static; }');
        s=replaceOne(s,"requestAnimationFrame(() => $('.day-card')?.scrollIntoView({ block: 'start', behavior: 'smooth' }));",`requestAnimationFrame(() => {
            const card = $('.day-card');
            if (!card) return;
            const bar = $('.ctx');
            const offset = bar && getComputedStyle(bar).position === 'sticky' ? bar.getBoundingClientRect().height : 0;
            card.style.scrollMarginTop = (offset + 8) + 'px';
            card.scrollIntoView({ block: 'start', behavior: 'smooth' });
          });`);
      }
    }
    const old=blocks(before),updated=blocks(s);
    assert.equal(old.length,updated.length);
    updated.forEach((block,i)=>{if(block!==old[i]) s=s.replaceAll(hash(old[i]),hash(block));});
    return open+JSON.stringify(s).replaceAll('</','<\\/')+'</script>';
  });
  assert.deepEqual(seen.sort(),['5','6','7']);
  return html;
}

