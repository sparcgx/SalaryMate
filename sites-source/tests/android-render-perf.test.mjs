import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { optimizeRenderUI } from '../scripts/lib/android-render-perf.mjs';

const source = readFileSync(new URL('../releases/web/v8.7.4/SalaryMate.html', import.meta.url), 'utf8');
function leaveReader(text, fast) {
  const body = text.slice(text.indexOf(fast ? 'let dailyRenderCache =' : 'function getLeaveDailyEntries('),
    text.indexOf('function formatLeaveDateRangeText('));
  const start = text.indexOf(fast ? 'function canonicalDay(' : 'function getScopedLeaves(');
  const scope = text.slice(start, text.indexOf('\n      }', text.indexOf('function getScopedLeaves(',start))+8);
  const render = fast ? text.slice(text.indexOf('function renderApp() {'),text.indexOf('function renderCurrentView() {')) :
    'function renderApp(){renderCurrentView()}';
  return Function('state','ui', [
    "const num=n=>Number(n)||0, pad2=n=>String(n).padStart(2,'0'), fmtDec=n=>String(n), todayIso=()=> '2026-06-01';",
    "const isDateOffOrWeekend=d=>[0,6].includes(new Date(d+'T00:00:00Z').getUTCDay()),getActiveCompany=()=>state.companies[0];",
    body,scope,render,
    'let result; function renderCurrentView(){ result = getScopedLeaves(ui.year,ui.month).map(l=>[l.id,getLeaveDailyEntries(l,state.companies.find(c=>c.id===l.companyId))]); }',
    'renderApp(); const before=result; state.leaveRecords[0].endDate="2026-01-04";state.companies[0].workHoursPerDay=10;renderApp();return [before,result];'
  ].join('\n'));
}
for(const code of ['v6','v7']){
  test(code + ' leave scopes preserve cross-year ranges, partial days, weekends and edits', () => {
    const html = JSON.parse(source.split('id="smx-ui-'+code+'">')[1].split('</script>')[0]);
    const original = leaveReader(html,false);
    const fast = leaveReader(optimizeRenderUI(html,code),true);
    const state = {companies:[{id:'a',workHoursPerDay:8},{id:'b',workHoursPerDay:7}],
      leaveRecords:[
        {startDate:'2025-12-31',endDate:'2026-01-02',startPortion:'pm',endPortion:'am',includeWeekends:true},
        {startDate:'2024-02-29',endDate:'2024-03-03'},
        {startDate:'2026-02-28',endDate:'2026-03-01'},
        {startDate:'2025-11-03',endDate:'2025-05-03'},
        {startDate:'2026-02-31',endDate:'2026-03-04'},
        {date:'2026-03-14',durationMode:'hours',customHours:3},
        {date:'2026-03-20',durationMode:'half_am'},
        {date:'2026-12-31',durationMode:'full_day'},
        {startDate:'2023-01-01',endDate:'2027-12-31'},
        {}
      ].map((l,i)=>({companyId:i%2?'b':'a',durationMode:'range',id:i,...l}))};
    for (const [year,month] of [[2024,2],[2025,0],[2026,0],[2026,1],[2026,2],[2026,3],[2026,12],[0,0],[2027,0]]){
      for(const companyFilter of ['a','b','ALL']){
        const ui={year,month,companyFilter};
        assert.deepEqual(fast(structuredClone(state),ui),original(structuredClone(state),ui));
      }
    }
  });
}
