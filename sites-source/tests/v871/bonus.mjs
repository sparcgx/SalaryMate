import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

// Isolated synthetic ledger. Cover the old quick entry and classic custom grade
// shapes. Never copy a personal ledger or write through to a deployed site.
export async function run(page,dir) {
  const fixture=JSON.parse(await readFile(new URL('../v870/fixture.json',import.meta.url)));
  Object.assign(fixture.companies[0],{baseSalary:34000,mealAllowance:3000,positionAllowance:4500,
    fixedEarnings:[{name:'固定其他津貼',amount:1500,id:'custom1',affectsHourly:false}]});
  Object.assign(fixture.companies[1],{baseSalary:41500,mealAllowance:2750,positionAllowance:7200});
  Object.assign(fixture.companies[2],{baseSalary:28500,mealAllowance:0,positionAllowance:1600});
  for(const r of fixture.records)r.bonus=({a202612:180000,a20271:106600,b20271:230000})[r.id]||0;
  fixture.yearEndEstimates=[
    {companyId:'a',year:2025,baseMode:'fixed',months:3.25,threshold:88501,rate:5},
    {id:'classic-b',companyId:'b',year:2025,baseMode:'custom',customBase:47600,fixedMonths:1.5,prorateByEmployment:false,
     gradeRules:[{id:'old',name:'原等第',multiplier:0.5}],selectedGradeId:'old',withholdingThreshold:90000,withholdingRate:6,note:'舊年終設定'}
  ];
  await page.route('**/fixture.json',route=>route.fulfill({json:fixture}));
  const out=[];
  for (const v of [5,6,7]) {
    console.log('Bonus and ledger v'+v);
    const result=await page.evaluate(async v=>{
      await setup(v);
      const q=sel=>doc().querySelector(sel);
      const classic=v===5;
      const form=()=>q(classic?'#yearEndForm':'#yearEndSimForm');
      const field=name=>form().elements.namedItem(name);
      const year=()=>q(classic?'#yearFilter':'#yearSelect');
      const company=()=>q(classic?'#yearEndCompany':'#companySelect');
      const state=()=>win().SM79api.state();
      let count=0;
      const ok=(condition,why)=>{if(!condition)throw Error('v'+v+' '+why); count++};
      const monthly=classic?'fixedMonths':'months';
      const show=async()=>{
        showPage(v,classic?'tax:tools':'payroll:yearend');
        if(classic)q('[data-salary-tab="yearend"]').click();
        await tick();
        ok(form(),'Missing calculator');
      };
      const set=(control,value)=>{
        ok(control,'Missing input '+value);
        control.value=String(value);
        ok(control.value===String(value),'Invalid input '+control.name+'='+value);
        control.dispatchEvent(new (win().Event)('input',{bubbles:true}));
        if(control.isConnected)control.dispatchEvent(new (win().Event)('change',{bubbles:true}));
      };
      const write=async()=>{
        if(classic)form().querySelector('button[type=submit]').click();
        await tick();
      };
      const archived=s=>JSON.stringify([s.records,s.investmentRecords,s.stockPortfolio.transactions,
        s.yearEndEstimates.filter(r=>r.year===2025)]);
      const history=archived(state());
      // The shell keeps quick estimates separate from classic records. Compare
      // both the current projection and the complete cross-interface backup.
      const backupHistory=archived(win().SalaryMateShell.completeExport(state()));
      const assertOld=s=>{
        const old=s.yearEndEstimates.filter(r=>r.year===2025);
        const quick=old.find(r=>r.companyId==='a'),custom=old.find(r=>r.companyId==='b');
        ok(old.length===2&&quick?.baseMode==='fixed'&&quick.months===3.25&&quick.threshold===88501&&quick.rate===5,'old quick estimate');
        ok(custom?.baseMode==='custom'&&custom.customBase===47600&&custom.fixedMonths===1.5&&custom.withholdingThreshold===90000&&
          custom.withholdingRate===6&&custom.gradeRules[0].multiplier===0.5&&custom.note==='舊年終設定','old classic estimate');
      };
      await show();
      ok(year().value==='2026'&&company().value==='a','opening scope');
      const mode=()=>field('baseMode').value;
      const options=()=>Object.fromEntries([...field('baseMode').options].map(x=>[x.value,x.textContent]));
      const choices=options();
      ok(mode()==='meal','default option '+mode());
      ok(choices.base.includes('34,000')&&choices.fixed.includes('43,000')&&choices.meal.includes('37,000'),'amounts '+JSON.stringify(choices));
      if(classic)ok(choices.custom,'retain custom amount');
      ok(archived(state())===history,'opening changed ledger');
      const rows=()=>[...(classic?q('#yearEndResults'):form().parentElement)
        .querySelectorAll('.summary-row,.summary-grand,.receipt-row,.srow')];
      const value=pattern=>{
        const row=rows().find(r=>pattern.test(r.firstElementChild?.textContent));
        if(!row)throw Error('v'+v+' missing '+pattern+' '+rows().map(r=>r.innerText).join(' / '));
        const raw=row.lastElementChild.textContent;
        if(!/\d/.test(raw))throw Error('Expected amount for '+pattern+', found '+raw);
        return Number(raw.replace(/[^\d.]/g,''));
      };
      const amounts=()=>[value(/應發年終|預估發放總額|稅前獎金/),value(/預扣稅|預扣所得稅/),value(/補充保費/),value(/預估實領/)];
      const verify=(vals,why)=>{
        const actual=amounts();ok(JSON.stringify(actual)===JSON.stringify(vals),why+' '+JSON.stringify({actual,expected:vals}));return actual;
      };
      const auto=prior=>{
        const check=(name,expected)=>{
          const el=field(name);
          ok(!el.value&&el.placeholder==='自動 '+expected.toLocaleString('en-US'),name+' '+el.value+' / '+el.placeholder);
        };
        check('insuredAmount',43900);check('priorBonus',prior);
      };
      set(field(monthly),2);
      set(field('paymentDate'),'2026-12-31');auto(180000);
      verify([74000,0,1561,72439],'automatic cumulative bonus, capped by current bonus');
      set(field('paymentDate'),'2027-01-01');auto(0);
      verify([74000,0,0,74000],'new calendar year');
      set(field('paymentDate'),'2027-01-06');auto(106600);
      verify([74000,0,106,73894],'same employer and earlier payment only');
      set(field('paymentDate'),'2026-12-31');set(field('insuredAmount'),43900);set(field('priorBonus'),0);
      const examples=[];
      for(const [months,gross,tax,net] of [[0.5,18500,0,18500],[1,37000,0,37000],[1.5,55500,0,55500],[2,74000,0,74000],[2.5,92500,4625,87875],[3,111000,5550,105450]]){
        set(field(monthly),months);examples.push([months,...verify([gross,tax,0,net],months+' months')]);
      }
      set(field(monthly),2);
      set(field('paymentDate'),'2027-01-01');
      set(field('insuredAmount'),43900);
      set(field('priorBonus'),101600);verify([74000,0,0,74000],'four-times threshold');
      set(field('priorBonus'),106600);verify([74000,0,106,73894],'cross-year NHI rounding');
      set(field('priorBonus'),0);
      set(field(monthly),1);
      for(const [name,basis] of [['base',34000],['fixed',43000],['meal',37000]]){
        set(field('baseMode'),name);
        verify([basis,0,0,basis],'mode '+name);
        ok(q('[data-pay-page="bonus"]').textContent.includes(basis.toLocaleString('en-US')),'pay table basis '+name);
      }
      set(field('insuredAmount'),'');set(field('priorBonus'),'');auto(0);
      await write();
      ok(archived(state())===history,'writing modified archived data');
      set(company(),'b');await tick();
      ok(options().meal.includes('44,250'),'company B '+JSON.stringify(options()));
      set(field('baseMode'),'base');set(field(monthly),1);
      verify([41500,0,0,41500],'company B base');
      await write();
      set(company(),'c');await tick();
      ok(options().meal.includes('28,500'),'zero meal allowance');
      set(field('baseMode'),'fixed');await write();
      const check=async()=>{
        for(const [id,choice] of [['a','meal'],['b','base'],['c','fixed']]){
          set(company(),id);await tick();
          ok(mode()===choice,'company '+id+' expected '+choice+' got '+mode()+' '+year().value);
        }
      };
      await check();
      set(year(),2027);await tick();ok(year().value==='2027','cross year');
      await check();
      set(year(),2026);await tick();set(company(),'a');await tick();
      ok(archived(state())===history,'switching modified archive');
      ok(!state().yearEndEstimates.some(r=>r.year===2027),'unexpected extra estimate');
      const stored=()=>JSON.parse(localStorage.getItem('salarymate_v5_full_state'));
      const current=stored().yearEndEstimates;
      ok(current.filter(x=>x.year===2026).length===3,'one estimate per company');
      assertOld(stored());
      const exported=win().SalaryMateShell.completeExport(state());
      assertOld(exported);
      ok(archived(exported)===backupHistory,'backup data changed');
      await new Promise((resolve,reject)=>{
        fr.onload=resolve;fr.onerror=()=>reject(Error('reload'));
        fr.src='SalaryMate.html?ui=v'+v+'&test='+Date.now();
      });
      for(let i=0;i<130&&!win().SM79api;i++)await tick();
      await show();
      set(year(),2026);await tick();await check();
      set(company(),'a');await tick();
      ok(field('paymentDate').value==='2027-01-01','reopened payment date');
      auto(0);
      verify([37000,0,0,37000],'reopened calculation');
      ok(archived(state())===history,'reopening modified archive');
      assertOld(stored());
      return {v,count,choices,examples,archived:{records:state().records.length,estimates:2,transactions:state().stockPortfolio.transactions.length}};
    },v);
    console.log(JSON.stringify(result));
    const layouts=await page.evaluate(layout,v);
    result.layouts=layouts;
    for(const width of [320,768,1440]){
      await page.evaluate(async width=>{
        resize(width);await tick();
        const form=doc().querySelector('#yearEndForm,#yearEndSimForm');
        form.scrollIntoView({block:'start',behavior:'instant'});
        win().scrollBy(0,-110);await tick();
      },width);
      await page.locator('#frame').screenshot({path:join(dir,'v'+v+'-'+width+'.png')});
    }
    out.push(result);
  }
  assert.deepEqual(out.map(x=>x.layouts.failures),[{},{},{}]);
  return out;
}

async function layout(v) {
  failures={}; total=0;
  const widths=[320,390,768,1024,1440];
  for (const [i,palette] of palettes.entries()){
    const style=styles[i%styles.length];
    resize(1440);apply(style,palette);await tick();
    const formState=doc().querySelector('#yearEndForm,#yearEndSimForm').elements;
    if(formState.baseMode.value!=='meal'||formState.insuredAmount.placeholder!=='自動 43,900'||formState.priorBonus.placeholder!=='自動 0')throw Error('mode or NHI changed '+style+' / '+palette);
    for(const width of widths){
      resize(width);void doc().documentElement.clientWidth;win().dispatchEvent(new (win().Event)('resize'));
      measure(v,'bonus',style,width);
      const form=doc().querySelector('#yearEndForm,#yearEndSimForm');
      if(!form)throw Error('missing form');
      const scope=form.parentElement;
      const max=doc().documentElement.clientWidth;
      const flag=(key,detail='')=>issue(key,'v'+v,style+' '+palette+' '+width+' '+detail);
      const controls=[];
      for(const e of scope.querySelectorAll('input,select,button,textarea,.field-label,.receipt-row,.srow,.summary-row,.summary-grand,.metric-value,.notice')){
        const b=rect(e),cs=win().getComputedStyle(e);
        if(!b.width||!b.height||cs.visibility==='hidden'||e.closest('[hidden]'))continue;
        const id=e.name||e.textContent.trim().slice(0,16)||item(e);
        if(b.left< -2||b.right>max+2)flag('viewport '+id,Math.round(b.left)+'…'+Math.round(b.right)+'/'+max);
        if(e.clientWidth&&e.scrollWidth>e.clientWidth+3)flag('clipped '+id,e.scrollWidth+'/'+e.clientWidth);
        if(e.matches('select[name=baseMode]')){
          const ctx=doc().createElement('canvas').getContext('2d');
          ctx.font=[cs.fontWeight,cs.fontSize,cs.fontFamily].join(' ');
          const text=e.selectedOptions[0].text;
          const required=ctx.measureText(text).width+parseFloat(cs.paddingLeft)+parseFloat(cs.paddingRight)+(cs.appearance==='none'?0:17);
          if(required>e.clientWidth+2)flag('selected basis text',Math.round(required)+'/'+e.clientWidth);
        }
        if(!e.matches('input,select,button,textarea'))continue;
        for(const other of controls)if(shared(b,other.b))flag('control collision '+id+' / '+other.id);
        controls.push({b,id});
      }
      if(controls.length<5)flag('missing controls');
    }
  }
  apply('default','horizon');await tick();
  return {total,styles,palettes,widths,failures};
}
