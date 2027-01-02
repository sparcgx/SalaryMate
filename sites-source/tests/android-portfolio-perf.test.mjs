import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { optimizePortfolioShell, optimizePortfolioUI } from '../scripts/lib/android-portfolio-perf.mjs';

const source = readFileSync(new URL('../releases/web/v8.7.4/SalaryMate.html', import.meta.url), 'utf8');
const scripts = Object.fromEntries([...source.matchAll(/<script[^>]* id="(smx-(?:ui-v[567]|shell))">([\s\S]*?)<\/script>/g)].map(m => [m[1], m[2]]));
function calculator(text) {
  const js = text.slice(text.indexOf('// Shared by the 6.0'), text.indexOf('})(globalThis);', text.indexOf('root.SalaryMatePortfolio =')));
  return Function('holder', js + '})(holder);return holder.SalaryMatePortfolio.calculate;')({});
}
const original = calculator(scripts['smx-shell']);
const fast = calculator(optimizePortfolioShell(scripts['smx-shell']));
function sample() {
  return {
    investmentRecords: [{date:'2026-02-01', amount:1.2}, {date:'2025-01-02', amount:100}],
    stockPortfolio: {
      assets: [{id:'x', currency:'USD',quotePrice:10}, {id:'y',currency:'TWD'}],
      transactions: Array.from({length:1204}, (_, i) => ({
        id:i, assetId:i % 23 === 0 ? 'missing' : 'x',
        type:['buy','dividend','opening','sell','split','sell'][i%6],
        date: ['2026-02-02','2025-02-04','2026-01-01'][i % 3],
        time:i % 2 ? '11:00' : '12:30', amount:i/17, fee:2, price:i/6,
        quantity:i%6===4 ? 1.01 : i%6===5 ? 1000 : 1.5
      }))
    }
  };
}
test('FIFO, invalid sales, ordering, pagination and totals match on each fresh calculation', () => {
  const data = sample();
  for (const limit of [0, 1, 200, 600, 2000]) {
    data.stockPortfolio.transactions.pop();
    data.stockPortfolio.assets[0].quotePrice++;
    const full = original(data, 2026);
    assert.deepEqual(fast(data, 2026), full);
    assert.ok(full.events.some(e=>e.invalidSale));
    const holdings = full.holdings.map(h => ({...h, lots:null}));
    for (const view of ['summary','holdings','dividends','transactions']) {
      const events = view === 'transactions' ? full.events.slice(0,limit)
        : view === 'dividends' ? full.events.filter(e=>e.type === 'dividend') : [];
      assert.deepEqual(fast(data, 2026, view, limit), {...full, holdings, events, eventCount:full.events.length});
    }
  }
});
for (const code of ['v6','v7']) {
  test(code + ' monthly income and dashboard totals match exactly', () => {
    const html = JSON.parse(scripts['smx-ui-' + code]);
    const modified = optimizePortfolioUI(html, code);
    const data = sample();
    data.investmentRecords.push({date:'2026-11-01',amount:9999});
    function monthly(text, calc, cutoff) {
      const start = text.indexOf('const portfolio = calculatePortfolio(ui.selectedYear');
      const end = text.indexOf('});', text.indexOf('return { month: m, basePart, otBonus, divPart', start)) + 3;
      return Function('state','calculatePortfolio','todayIso', `const records=[], ui={selectedYear:2026}, num=Number, pad2=n=>String(n).padStart(2,'0'), companyFixedTotal=()=>0, comp={};
        ${text.slice(start,end)}
        return monthlyData;`)(data, calc.bind(null,data), () => cutoff);
    }
    for (const cutoff of ['2026-01-01','2026-06-30','2026-12-31'])
      assert.deepEqual(monthly(modified, fast, cutoff), monthly(html, original, cutoff));
    assert.match(modified, /return window\.SMInvest83\.book\(state, year, todayIso\(\)\);/);
    assert.equal(modified.match(/\.events\.filter\(bad83\)/g).length, 2);
    assert.equal(modified.match(/check\.events\.some\(/g).length, 2);
    assert.equal(modified.match(/page83\.eventCount/g).length, 4);
  });
}
