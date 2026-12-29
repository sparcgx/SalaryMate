import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script, runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {patchAnnual} from './annual.mjs';

// Supply the built 8.7.1 HTML to exercise release output. During development
// the same assertions run against the 8.7.0 source patched in memory.
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const built = process.argv[2];
const html = built ? readFileSync(built, 'utf8') : read('../../releases/web/v8.7.0/SalaryMate.html');
const views = Object.fromEntries([...html.matchAll(/id="smx-ui-v([567])">([\s\S]*?)<\/script>/g)]
  .map(([,id,data]) => [id, JSON.parse(data)]));
views[0] = html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
if (!built) for (const id of [0,5,6,7]) views[id] = patchAnnual(views[id], id);
function section(s, start, end) {
  const a = s.indexOf(start), b = s.indexOf(end, a + 1);
  assert.ok(a >= 0 && b > a, start + ' through ' + end);
  return s.slice(a, b);
}
const num = v => +v || 0;
const records = [
  {id: 'late', companyId: 'a', year: 2026, month: 12, payDate: '2027-02-03',
   baseSalary: 34000, mealAllowance: 3000, bonus: 92500, taxWithheld: 4625, otherDeduction: 106, pensionSelf: 500},
  {id: 'old', companyId: 'a', year: 2026, month: 1, bonus: 5000},
  {id: 'blank', companyId: 'a', year: 2027, month: 1, payDate: '', bonus: 10000},
  {id: 'invalid', companyId: 'a', year: 2026, month: 12, payDate: '2027-02-29', bonus: 400},
  {id: 'early', companyId: 'a', year: 2027, month: 1, payDate: '2026-12-31', bonus: 2000},
  {id: 'other', companyId: 'b', year: 2026, month: 12, payDate: '2027-01-01', bonus: 7000}
].map(Object.freeze);
const immutable = Object.freeze({records: Object.freeze(records), yearEndEstimates: [{year: 2027, bonus: 500000}]});
const expected = {gross: 129500, net: 124269, taxable: 126000};
function runtime(id) {
  const s = views[id], ui = {selectedYear: 2027, companyFilter: 'a', annualCutoffMonth: 1, tab:'annual', annualSubTab:'tax'};
  const ctx = {window: {}, state: immutable, ui, num, numberValue: num, companyName: String, getCompanyName: String,
    getCompany: () => null, customTotal: () => 0, money: String, esc: String, userHtml: String, escapeHtml: String,
    safe: fn => fn(), downloadFile: rows => ctx.csv = rows, downloadBlob: csv => ctx.csv = csv,
    toCsv: rows => rows, showToast(){}, toast(){}, pad2: n => String(n).padStart(2,'0'), APP_VERSION: '8.7.1',
    annualAnalysisData: () => ({year:2027, throughMonth:ui.annualCutoffMonth, monthly:[], scopeName:'a', totals:{combined: -1}}),
    annualStructureHtml: d => 'PAYROLL:' + d.totals.combined, annualMonthlyTable: () => '', annualCoverageText: () => '',
    calculatePortfolio: () => ({totalYearPassiveTwd:0})};
  runInNewContext(built ? section(views[0], '(function installYearEnd871(', '})(window);') + '})(window);' : read('./year-end.js'), ctx);
  if (id === 5) {
    runInNewContext(section(s, '<script data-module="annual-analysis.js">', '</script>').split('>').slice(1).join('>'), ctx);
    runInNewContext([
      section(s, 'const gross = (record)', 'const overtimeAmount ='),
      section(s, 'function paidPeriod871(', 'const overtimeForScope ='),
      section(s, 'const annualMoney =', 'const annualPercent ='),
      section(s, 'const exportAnnualReport =', '// ANNUAL_ANALYSIS_END'),
      section(s, 'const withAllCompanies =', 'const v5CompaniesPage ='),
      'Object.assign(window,{taxStats, paidRecords871, paidComparison871, paidSummary871, exportAnnualReport, v5TaxPage})'
    ].join('\n'), ctx);
  } else {
    runInNewContext([
      section(s, 'function calcRecordGross(', 'function isOvertimeCreditedToComp('),
      section(s, 'function paidPeriod871(', 'function getScopedOvertime('),
      section(s, 'function exportSalaryCsv(', 'function exportAttendanceCsv('),
      section(views[0], 'function familyTax(', 'function familyCompanies(')
    ].join('\n'), ctx);
  }
  return Object.assign(ctx, ctx.window);
}
function capture() {
  const out = {};
  const kit = new Proxy({}, {get: (_, key) => arg => {out[key] = arg; return '';}});
  return {kit,out};
}

for (const id of [5,6,7]) {
  test('UI ' + id + ' uses payment periods for recorded slips, including undated and malformed legacy dates', () => {
    const app = runtime(id);
    const ids = (y,m) => Array.from(app.paidRecords871(y,m), r => r.id).sort().join(',');
    assert.equal(ids(2026), 'early,invalid,old');
    assert.equal(ids(2027,1), 'blank');
    assert.equal(ids(2027), 'blank,late');
    app.ui.companyFilter = 'ALL';
    assert.equal(ids(2027,1), 'blank,other');
    assert.equal(ids(2027,2), 'blank,late,other');
    assert.equal(ids(2028), '');
    assert.match(views[id], /payDate: String\((?:r|record)\.payDate \|\| ''\)/);
  });
}
test('5.0 full-year earnings, actual tax and net count each payment once', () => {
  const app = runtime(5), t = app.taxStats();
  assert.equal(t.gross, expected.gross + 10000);
  assert.equal(t.bonus, 102500);
  assert.equal(t.taxable, expected.taxable + 10000);
  assert.equal(t.tax, 4625);
  assert.equal(t.net, expected.net + 10000);
  assert.equal(t.rows[0].monthCount, 2);
  assert.equal(app.taxStats(1).gross, 10000);
  assert.equal(app.paidComparison871(2027,1).prior.combined, 5000);
  assert.equal(app.paidComparison871(2027,2).totals.combined, t.net);
  app.ui.selectedYear = 2026;
  assert.equal(app.taxStats().gross, 7400);
});
test('5.0 tax page keeps its all-company scope and separate payroll-month analysis', () => {
  const app = runtime(5), {kit,out} = capture();
  app.v5TaxPage(kit);
  assert.equal(app.ui.companyFilter, 'a');
  assert.equal(out.band[0].value, '$143000');
  assert.equal(out.band[1].value, '$4625');
  assert.equal(out.band[3].value, '$17,000');
  assert.equal(out.table.rows.length, 2);
  assert.match(out.card.body, /PAYROLL:-1/);
});
test('5.0 integrated CSV and print summary share the cutoff, with original payroll columns retained', () => {
  const app = runtime(5);
  app.exportAnnualReport();
  assert.match(app.csv, /"薪資年份","薪資月份"/);
  assert.match(app.csv, /"2027","1","10000","10000","10000","0","10000"/);
  app.ui.annualCutoffMonth = 2;
  app.exportAnnualReport();
  assert.match(app.csv, /"2027","2","139500","102500","136000","4625","134269"/);
  assert.match(app.paidSummary871(app.annualAnalysisData()), /134,269/);
});
for (const id of [6,7]) {
  test(id + '.0 tax table and cutoff include the correct paid slips without moving payroll records', () => {
    const app = runtime(id), {kit,out} = capture();
    app.familyTax(kit, {fn:app,ui:app.ui,has:()=>true});
    assert.deepEqual(Array.from(out.band, row => row.value), ['136000','4625','500','134269']);
    assert.equal(out.table.rows.length, 1);
    assert.equal(out.table.rows[0][2], '139500');
    assert.equal(out.bars[0].value, '10000');
    assert.equal(out.bars[1].value, '5000');
    app.ui.annualCutoffMonth = 2;
    app.familyTax(kit, {fn:app,ui:app.ui,has:()=>true});
    assert.equal(out.bars[0].value, '134269');
    app.exportSalaryCsv();
    assert.equal(app.csv[0][0], '計薪年份');
    assert.equal(app.csv[1][2], '2027-02-03');
    assert.equal(app.csv[1][18], expected.net);
    app.ui.tab = 'payroll';
    app.exportSalaryCsv();
    assert.equal(app.csv[0][0], '年份');
    assert.equal(app.csv.some(row=>row[2]==='2027-02-03'),false);
    assert.equal(app.csv.some(row=>row[2]==='2026-12-31'),true);
  });
}
test('Native 5.0 startup accepts the annual patch', () => {
  const native = patchAnnual(read('../../dist/dev/v5.0.0-dev.2/startup.js'), 5);
  new Script(native);
  assert.match(native, /paidRecords871\(ui.selectedYear, throughMonth\)/);
});

// Optional real browser pass using the existing isolated regression harness.
// Run from a directory with playwright-core: node test-annual871.mjs FILE --browser
if (process.argv.includes('--browser')) {
  test('Rendered 5/6/7 tax pages use paid year and respect the comparison cutoff', async () => {
    const {chromium} = createRequire(resolve('annual-runner.cjs'))('playwright-core');
    const origin = 'http://127.0.0.1:49533/';
    const fixture = JSON.parse(read('../../tests/v870/fixture.json'));
    fixture.records = records.filter(r => r.id !== 'invalid');
    fixture.yearEndEstimates = [{companyId:'a',year:2026,months:12,baseMode:'fixed',paymentDate:'2027-02-03'}];
    const resources = new Map([['SalaryMate.html', html], ['fixture.json', JSON.stringify(fixture)]]);
    for (const f of ['index.html','check.js','check8.js','check83.js','check87.js','vault.mjs'])
      resources.set(f, read('../../tests/v870/' + f));
    const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome', headless:true});
    try {
      const ctx = await browser.newContext({locale:'zh-TW', timezoneId:'Asia/Taipei', serviceWorkers:'block', viewport:{width:1520,height:1200}});
      await ctx.route('**/*', route => {
        const url = route.request().url().split('?')[0];
        const name = url.slice(origin.length);
        if (!url.startsWith(origin) || !resources.has(name)) return route.abort();
        const mime = name.endsWith('.html') ? 'text/html' : name.endsWith('json') ? 'application/json' : 'text/javascript';
        return route.fulfill({body:resources.get(name), contentType:mime + '; charset=utf-8'});
      });
      const page = await ctx.newPage(), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(origin +'index.html');
      for (const id of [5,6,7]) {
        const result = await page.evaluate(async id => {
          await setup(id);
          showPage(id, id === 5 ? 'tax:tax' : 'annual:tax');
          await tick();
          const history = () => JSON.stringify(win().SM79api.state().records);
          const before = history();
          const set = async (selector, n) => {
            const field = doc().querySelector(selector);
            if (!field) throw Error('Missing '+selector+' in '+doc().body.innerText.slice(0,500));
            field.value = String(n);
            field.dispatchEvent(new (win().Event)('change',{bubbles:true}));
            await tick();
          };
          const values = selector => Array.from(doc().querySelectorAll('.ss-wrap[data-cat="tax"] '+selector), el => Number(el.textContent.replace(/\D/g,'')));
          const band = () => values('.ss-cell > strong').slice(0,3);
          const bars = () => values('.ss-bar-row b');
          const old = band();
          await set(id===5 ? '#yearFilter' : '#yearSelect', 2027);
          const current = band();
          const cutoff = id===5 ? '#annualThroughMonth' : '#annualCutoffSelect';
          await set(cutoff,1);
          const jan = bars();
          await set(cutoff,2);
          const feb = bars();
          failures={};
          for (const width of [320,390,768,1024,1440]) {
            resize(width); await tick(); measure(id,'annual', 'default', width);
          }
          return {old,current,jan,feb,unchanged:before===history(),failures};
        },id);
        assert.deepEqual(result, {old:[7000,0,0], current:[id===5?143000:136000,4625,500],
          jan:[id===5?17000:10000,5000], feb:[id===5?141269:134269,5000], unchanged:true,failures:{}}, 'UI '+id+' '+JSON.stringify(result));
      }
      assert.deepEqual(errors,[]);
    } finally {await browser.close();}
  });
}
