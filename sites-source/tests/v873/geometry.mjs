import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {launch,wait,diagnostic,same,raw,buildHash,target,directory,desktop} from './environment.mjs';
import {fixture,select,start,unchanged} from './scenario.mjs';
const browser=await launch();
const full=process.env.SM_ALL_COLORS==='1';
const widths=desktop?[480,768,1024,1440]:[320,390,768,1024,1440];
const report={target,buildHash,full,combinations:0,errors:[],views:[],widths};
try{
 for(const v of [5,6,7]){
  const seed=fixture();seed.stockPortfolio.assets[0].name='測試用超長半導體股份有限公司 ExtremelyLongSymbolWithoutSpacesForLayout＜封閉＞';
  const {p,errors,ctx,baseline,id}=await start(browser,v,seed);
  try{
   const [styles,palettes]=await p.evaluate(()=>[SalaryMateSettings.styles.map(r=>r[0]),SalaryMateSettings.themes.map(r=>r[0])]);
   assert.equal(styles.length,10);assert.equal(palettes.length,16);
   const pairs=full?styles.flatMap(style=>palettes.map(palette=>[style,palette])):palettes.map((palette,i)=>[styles[i%styles.length],palette]);
   await p.locator(select('range',120)).click();
   await p.locator(select('other')).selectOption('US:AAPL');
   await p.waitForFunction(()=>document.querySelector('.sm873-comp')?.innerText.includes('Nasdaq'));
   await p.evaluate(()=>{for(const d of document.querySelectorAll('.sm873 details'))d.open=true;});
   report.views.push({v,styles,palettes});
   for(const width of widths){
    const height=width>=1024?900:width===768?1024:790;
    await p.setViewportSize({width,height});await wait(p);
    const result=await p.evaluate(async pairs=>{
      const failures=[];
      for(const [style,palette] of pairs){
        SalaryMateThemeBridge.set({style,palette});
        await new Promise(ok=>requestAnimationFrame(ok));
        const el=document.querySelector('.sm873'),page=document.documentElement;
        if(!el?.querySelector('.sm873-comp')||!el.querySelector('.sm873-call[data-signal]')){failures.push({style,palette,what:['selection lost']});break}
        const b=el.getBoundingClientRect(),what=[];
        if(page.scrollWidth>page.clientWidth+2)what.push('page '+page.scrollWidth+'/'+page.clientWidth);
        if(b.left< -1||b.right>page.clientWidth+2)what.push('panel outside viewport');
        const shapes=[...el.querySelectorAll('div,dl,dt,dd,span,strong,button,h3,h4,li,small,summary,details,p,select')];
        for(const x of shapes){
         const r=x.getBoundingClientRect();
         if(!(r.width&&r.height))continue;
         const name=String(x.className||x.dataset?.sm873||x.textContent.slice(0,20)).slice(0,34);
         if(r.left<b.left-2||r.right>b.right+2)what.push(name+' width');
         if(x.clientWidth&&x.scrollWidth>x.clientWidth+3&&!x.matches('select'))what.push(name+' overflow '+x.scrollWidth+'/'+x.clientWidth);
         if(x.matches('button,summary,dt,dd')&&x.clientHeight&&x.scrollHeight>x.clientHeight+3)what.push(name+' vertical');
         if(x.matches('button,select')&&(r.width<26||r.height<26))what.push(name+' small');
        }
        function check(list,type){
         const rects=list.map(x=>x.getBoundingClientRect());
         rects.forEach((r,i)=>rects.slice(i+1).forEach((s,j)=>{
          if(Math.min(s.right,r.right)-Math.max(s.left,r.left)>2&&Math.min(s.bottom,r.bottom)-Math.max(s.top,r.top)>2)
           what.push(type+' overlap '+i+','+(i+j+1));
         }));
        }
        check([...el.querySelectorAll('button,select,summary,input,[role=slider]')],'controls');
        const plot=el.querySelector('[data-plot873]');
        const ticks=[...plot.querySelectorAll('text')];
        check(ticks,'tick');
        const r=plot.getBoundingClientRect(),svg=plot.querySelector('svg')?.getBoundingClientRect();
        if(!svg||Math.abs(svg.width-r.width)>2||ticks.length<7||/NaN|Infinity/.test(plot.innerHTML))what.push('plot');
        for(const x of ticks){
          const t=x.getBoundingClientRect();
          if(t.left<r.left-2||t.right>r.right+2||t.bottom>r.bottom+2)what.push('tick bounds '+x.textContent)
        }
        if(what.length)failures.push({style,palette,what:[...new Set(what)].slice(0,12)});
      }
      return failures;
    },pairs);
    report.combinations+=pairs.length;
    if(result.length)report.errors.push({v,width,result});
    if([320,390,480,768,1440].includes(width)){
      const style=width===390||width===480?'pixel-luxe':width===768?'dusk':'default';
      await p.evaluate(style=>SalaryMateThemeBridge.set({style,palette:style==='default'?'horizon':'ultraviolet'}),style);
      await wait(p);
      await p.locator('.sm873-market').screenshot({path:join(directory,'chart-v'+v+'-'+width+'.png'),animations:'disabled'});
    }
    console.log(target,v,width,report.combinations,result.length,JSON.stringify(result[0]||'').slice(0,175));
   }
   await same(p,id,v);unchanged(await raw(p),baseline);
   assert.deepEqual(errors,[]);
  }catch(err){
   report.errors.push({v,msg:err.stack?.slice(0,730)});console.error(v,err.message.slice(0,200));await diagnostic(p,'geometry-fail-'+v);
  }finally{await ctx.close()}
 }
}finally{
 await browser.close();await writeFile(join(directory,'geometry.json'),JSON.stringify(report,null,2)+'\n');
 if(report.errors.length||report.combinations!==3*widths.length*(full?160:16))process.exitCode=1;
}
