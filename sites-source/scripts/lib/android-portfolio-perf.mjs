// Apply only to the audited v8.7.2 templates. Fail the build on source drift.
function once(text, before, after) {
  if (!text.includes(before) || text.indexOf(before) !== text.lastIndexOf(before)) {
    throw new Error('Unexpected SalaryMate portfolio source: ' + before.slice(0, 70));
  }
  return text.replace(before, () => after);
}

export function optimizePortfolioShell(shell) {
  // Keep the full public API for edits and sale validation. Views still run every
  // FIFO operation in the same order but only materialize the rows they display.
  shell = once(shell, 'function calculate(state, year) {', `function calculate(state, year, view = 'full', limit = 0) {
    const full = view === 'full';`);
  shell = once(shell, 'for (const t of ordered) {\n      const s = posMap.get(t.assetId);\n      if (!s) continue;', `let eventCount = 0;
    let start = ordered.length;
    if (view === 'transactions') {
      let remaining = Math.trunc(limit);
      while (start && remaining > 0) {
        if (posMap.has(ordered[--start].assetId)) remaining--;
      }
    }
    for (let index = 0; index < ordered.length; index++) {
      const t = ordered[index];
      const s = posMap.get(t.assetId);
      if (!s) continue;
      eventCount++;
      const emit = full || index >= start || (view === 'dividends' && t.type === 'dividend');`);
  for (const push of ['events.push({...t,asset:s.asset,invalidSale:true', 'events.push({ ...t, asset: s.asset, realized, divTwd']) {
    shell = once(shell, push, 'if (emit) ' + push);
  }
  shell = once(shell, 'lots: books.get(a.id).ordered()', 'lots: full ? books.get(a.id).ordered() : null');
  shell = once(shell, 'events: events.reverse(),', '...(full ? {} : {eventCount}), events: events.reverse(),');
  return once(shell, 'P.calculate(state, year).totalYearPassiveTwd', "P.calculate(state, year, 'summary').totalYearPassiveTwd");
}

export function optimizePortfolioUI(html, code) {
  if (code !== 'v6' && code !== 'v7') return html;
  const v7 = code === 'v7';
  // SMInvest83.book needs complete events for its invested-cost and valuation
  // calculations. Page only the separate raw transaction list, never that book.
  html = once(html, "const activity83=ui.portfolioSubTab==='transactions'?window.SalaryMatePortfolio.calculate(state,ui.selectedYear).events:[]",
    "const page83=ui.portfolioSubTab==='transactions'?window.SalaryMatePortfolio.calculate(state,ui.selectedYear,'transactions',txLimit()):{events:[],eventCount:0};\n        const activity83=page83.events");
  html = once(html, 'activity83.slice(0, txLimit()).map', 'activity83.map').replaceAll('activity83.length', 'page83.eventCount');

  // Accumulate the two income sources independently to preserve their original
  // floating-point addition order. V6 charts include only manual records.
  const monthly = 'const monthlyData = Array.from({ length: 12 }, (_, idx) => {';
  html = once(html, monthly, `const incomeByMonth = (rows, field) => {
          const sums = new Map();
          const prefixLength = String(ui.selectedYear).length + 3;
          for (const row of rows) {
            const key = String(row.date).slice(0, prefixLength);
            sums.set(key, (sums.get(key) ?? 0) + num(row[field]));
          }
          return sums;
        };
        const cutoff = todayIso();
        const manualIncome = incomeByMonth(state.investmentRecords.filter(r=>r.date<=cutoff), 'amount');
        ${v7 ? "const stockIncome = incomeByMonth(portfolio.events.filter(ev=>ev.type==='dividend'), 'divTwd');" : ''}
        ${monthly}`);
  const original = v7 ? `const divPart = state.investmentRecords.filter(r=>r.date<=todayIso())
            .filter(iv => String(iv.date).startsWith(mPrefix))
            .reduce((s, iv) => s + num(iv.amount), 0)
            + portfolio.events
              .filter(ev => ev.type === 'dividend' && String(ev.date).startsWith(mPrefix))
              .reduce((s, ev) => s + num(ev.divTwd), 0);` : `const divPart = state.investmentRecords.filter(r=>r.date<=todayIso())
            .filter(iv => String(iv.date).startsWith(\`\${ui.selectedYear}-\${pad2(m)}\`))
            .reduce((s, iv) => s + num(iv.amount), 0);`;
  return once(html, original, v7
    ? 'const divPart = (manualIncome.get(mPrefix) ?? 0) + (stockIncome.get(mPrefix) ?? 0);'
    : 'const divPart = manualIncome.get(ui.selectedYear + "-" + pad2(m)) ?? 0;');
}
