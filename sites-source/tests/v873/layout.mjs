// CSS geometry, touch targets and long labels in all five panels.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {launch,setup,navigate,open,close,press,wait,same,diagnostic,dialog,desktop,target,template,buildHash,directory} from './environment.mjs';
const browser=await launch();
const result={target,buildHash,views:[],errors:[],checks:0,panels:[]};
const devices=desktop?[[480,640],[768,1024],[1024,768],[1440,920]]:[[320,640],[390,844],[768,1024],[1024,768],[1440,920]];
const kinds=['quick','backups','pdf','options','updates'];
const all=process.env.SM_ALL_COLORS==='1';
try{
 for(const v of [5,6,7]){
  const fixture=structuredClone(template);
  fixture.companies[0].name='測試公司甲方（中部園區・第一事業部）科技服務分公司 <繪製測試>';
  const {p,ctx,id,errors}=await setup(browser,v,fixture);
  try{
    await navigate(p,v);
    const [styles,palettes]=await p.evaluate(()=>[SalaryMateSettings.styles.map(x=>x[0]),SalaryMateSettings.themes.map(x=>x[0])]);
    assert.equal(styles.length,10);assert.equal(palettes.length,16);
    const combinations=all?styles.flatMap(style=>palettes.map(palette=>[style,palette])):palettes.map((palette,i)=>[styles[i%styles.length],palette]);
    const sample=(style,palette)=>p.evaluate(([style,palette])=>{SalaryMateThemeBridge.set({style,palette});},[style,palette]);
    result.views.push({v,styles,palettes,devices,combinations:combinations.length});
    for(const [width,height] of devices){
      await p.setViewportSize({width,height});await wait(p);
      if(desktop && v===5 && await p.locator('[data-tools-desktop]:not([open])').count()){
        await p.locator('[data-tools-desktop] summary').click();
      }
      const menu=await p.locator('[data-ss-tool]').evaluateAll(list=>list.map(el=>[el.getBoundingClientRect().left,el.getBoundingClientRect().right,el.clientWidth,el.clientHeight]));
      if(menu.some(([l,r,w,h])=>l< -2||r>width+2||w<24||h<24))result.errors.push({v,width,case:'settings buttons',menu});
      for(const kind of kinds){
        await open(p,kind);
        if(kind==='backups')await p.locator('.smt-empty').waitFor();
        if(kind==='pdf')await p.locator('.sm-tools [name=scope]').selectOption('a');
        const pairs=await p.evaluate(async ([combinations,sel])=>{
          const bad=[], page=document.documentElement;
          for (const [style,palette] of combinations) {
            SalaryMateThemeBridge.set({style,palette});
            await new Promise(ok=>requestAnimationFrame(()=>ok()));
            const d=document.querySelector(sel);
            if(!d){bad.push({style,palette,reason:'dialog closed'});break;}
            const r=d.getBoundingClientRect();
            const reasons=[];
            if (d.scrollWidth-d.clientWidth>2)reasons.push('panel overflow '+d.scrollWidth+'/'+d.clientWidth);
            if (r.left< -1||r.right>page.clientWidth+2||r.top< -1||r.bottom>innerHeight+2)reasons.push('outside viewport');
            if (page.scrollWidth>page.clientWidth+2)reasons.push('page overflow '+page.scrollWidth+'/'+page.clientWidth);
            const list=[...d.querySelectorAll('select,button,a,input')].filter(x=>x.getClientRects().length && !x.closest('[hidden]'));
            const rects=list.map(x=>x.getBoundingClientRect());
            list.forEach((el,i)=>{
              const b=rects[i],name=el.getAttribute('data-smt')||el.name||el.textContent.slice(0,14);
              if (b.left<r.left-1||b.right>r.right+1)reasons.push(name+' width');
              if(el.matches('button,a')&&(el.scrollWidth>el.clientWidth+3 || el.scrollHeight>el.clientHeight+3))reasons.push(name+' clipped');
              if(el.matches('button,select,a') && (b.width<26 || b.height<26))reasons.push(name+' small');
              if(el.matches('.n79-close'))return;
              rects.slice(i+1).forEach((c,j)=>{
                if(list[i+j+1].matches('.n79-close'))return;
                if (Math.min(b.right,c.right)-Math.max(b.left,c.left)>3 && Math.min(b.bottom,c.bottom)-Math.max(b.top,c.top)>3)reasons.push(name+' overlap '+(i+j+1));
              });
            });
            if(reasons.length)bad.push({style,palette,reasons});
          }
          return bad;
        },[combinations,dialog]);
        if(pairs.length)result.errors.push({v,width,height,kind,bad:pairs});
        result.checks+=combinations.length;
        if([320,390,480,768,1440].includes(width)){
          const themed=width===390||width===480;
          await sample(themed?'pixel-luxe':'default',themed?'ultraviolet':'horizon'); await wait(p);
          if(kind==='pdf'||kind==='options'||v===7||pairs.length) {
            const image='v'+v+'-'+kind+'-'+width+'.png';
            await p.locator(dialog).screenshot({path:join(directory,image),animations:'disabled'});result.panels.push(image);
          }
        }
        await same(p,id,v);await close(p);
      }
      console.log(v,width,result.checks,'issues',result.errors.length);
    }
    if(errors.length)result.errors.push({v,errors});
  }catch(e){
    result.errors.push({v,error:e.stack?.slice(0,590)});await diagnostic(p,'layout-fail-v'+v);
  }finally{await ctx.close();}
 }
}finally{
  await browser.close();await writeFile(join(directory,'layout.json'),JSON.stringify(result,null,2)+'\n');
  if(result.errors.length || result.views.length!==3)process.exitCode=1;
}
