import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

export async function run(page) {
  const f=JSON.parse(await readFile(new URL('../v870/fixture.json',import.meta.url),'utf8'));
  const record=f.records.find(r=>r.id==='a202612');
  f.records=[{...record,payDate:'2027-01-05',bonus:92500,taxWithheld:4625}];
  f.yearEndEstimates=[
    {companyId:'a',year:2026,baseMode:'fixed',months:3,paymentDate:'2027-01-14',rate:5},
    {id:'classic',companyId:'a',year:2026,baseMode:'fixed',fixedMonths:3,paymentDate:'2027-01-14'}
  ];
  await page.route('**/fixture.json',r=>r.fulfill({json:f}));
  const reports=[];
  for(const v of [5,6,7]){
    const {early,late,version,history,links,build}=await page.evaluate(async v=>{
      await setup(v);
      const q=s=>doc().querySelector(s);
      showPage(v,v===5?'tax:tax':'annual:tax');
      await tick();
      const early=q('main').innerText;
      const year=q(v===5?'#yearFilter':'#yearSelect');
      year.value='2027';year.dispatchEvent(new (win().Event)('change',{bubbles:true}));await tick();
      const late=q('main').innerText;
      showPage(v,v===5?'settings:system':'annual:system');
      await tick();q('[data-action="open-version-center"]').click();await tick();
      const version=doc().body.innerText;
      const links=[...doc().querySelectorAll('a[href*="github.com/sparcgx/SalaryMate/releases/"]')].map(a=>a.href);
      return {early,late,version,links,history:doc().body.textContent,build:win().SalaryMateSettings.version};
    },v);
    assert.match(early,/全年應發 \$0（含獎金欄 \$0）/);
    assert.match(late,/全年應發 \$144,300（含獎金欄 \$92,500）/);
    assert.match(late,/估算(?:課稅)?薪資所得\s*\$141,100/);
    assert.match(late,/已預扣所得稅\s*\$4,625/);
    assert.match(late,/實領\s*\$137,575/);
    assert.match(version,/年終獎金試算修正/);
    assert.match(version,/v8\.7\.1/);
    assert.match(version,/v8\.7\.0/);
    assert(['8.7.1','8.7.2','8.7.3','8.7.4'].includes(build));
    if(build==='8.7.4'){
      assert.match(version,/v8\.7\.4/);
      assert.match(version,/上櫃行情修復與台美股查價/);
    }
    if(build==='8.7.3'||build==='8.7.4'){
      assert.match(version,/v8\.7\.3/);
      assert.match(version,/智慧分析與持股風險/);
    }
    if(build!=='8.7.1'){
      assert.match(version,/v8\.7\.2/);
      assert.match(version,/跨平台常用工具/);
      assert.match(history,/本薪＋伙食津貼/);
    }else assert.match(version,/本薪＋伙食津貼/);
    for(const type of ['win_x64.exe','mac_arm64.dmg']){
      const tag='v'+build+'-desktop.'+(['8.7.1','8.7.4'].includes(build)?2:1);
      assert(links.includes('https://github.com/sparcgx/SalaryMate/releases/download/'+tag+'/SalaryMate_v'+build+'_'+type));
    }
    reports.push({v,count:build==='8.7.4'?18:build==='8.7.3'?16:build==='8.7.2'?14:12,payrollMonth:'2026-12',payment:'2027-01-05',gross2026:0,gross2027:144300,bonus:92500,taxable:141100,withheld:4625,net:137575,version:build});
  }
  return reports;
}
