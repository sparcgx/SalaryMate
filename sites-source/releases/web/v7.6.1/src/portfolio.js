// Shared by the 6.0 and 7.0 views, including the offline HTML build.
(function (root) {
  'use strict';
  const num = value => Number.isFinite(Number(value)) ? Number(value) : 0;
  const zero = () => ({qty: 0, costNative: 0, costTwd: 0});

  function addTotals(left, right) {
    return {
      qty: left.qty + right.qty,
      costNative: left.costNative + right.costNative,
      costTwd: left.costTwd + right.costTwd
    };
  }

  // Each purchase moves to the selling stack once between splits. Save the
  // newer lots' sums so selling a large lot never subtracts away a small one.
  class LotQueue {
    constructor() {
      this.incoming = [];
      this.incomingTotals = zero();
      this.forSale = [];
    }

    add(lot) {
      this.incoming.push(lot);
      this.incomingTotals = addTotals(this.incomingTotals, lot);
    }

    sell(quantity) {
      let costTwd = 0;
      while (quantity > 1e-8) {
        if (!this.forSale.length) {
          if (!this.incoming.length) break;
          let after = zero();
          while (this.incoming.length) {
            const lot = this.incoming.pop();
            this.forSale.push({lot, after});
            after = addTotals(lot, after);
          }
          this.incomingTotals = zero();
        }
        const {lot} = this.forSale[this.forSale.length - 1];
        const used = Math.min(quantity, lot.qty);
        const fraction = used / lot.qty;
        const cost = lot.costTwd * fraction;
        costTwd += cost;
        lot.qty -= used;
        lot.costNative -= lot.costNative * fraction;
        lot.costTwd -= cost;
        quantity -= used;
        if (lot.qty <= 1e-8) this.forSale.pop();
      }
      return costTwd;
    }

    totals() {
      const head = this.forSale[this.forSale.length - 1];
      return head ? addTotals(addTotals(head.lot, head.after), this.incomingTotals) : this.incomingTotals;
    }

    ordered() {
      return this.forSale.slice().reverse().map(entry => entry.lot).concat(this.incoming);
    }

    split(ratio) {
      const lots = this.ordered();
      this.forSale = [];
      this.incoming = [];
      this.incomingTotals = zero();
      for (const lot of lots) {
        lot.qty *= ratio;
        this.add(lot);
      }
      return this.incomingTotals.qty;
    }
  }

  function calculate(state, year) {
    const p = state.stockPortfolio || { assets: [], transactions: [] };
    const posMap = new Map();
    const books = new Map();
    for (const a of p.assets) {
      books.set(a.id, new LotQueue());
      posMap.set(a.id, {
        asset: a,
        quantity: 0,
        costNative: 0,
        costTwd: 0,
        realizedTwd: 0,
        yearRealizedTwd: 0,
        dividendsTwd: 0,
        yearDividendsTwd: 0
      });
    }
    const ordered = [...p.transactions].sort((a, b) => a.date.localeCompare(b.date) || String(a.time || '').localeCompare(String(b.time || '')));
    const events = [];

    for (const t of ordered) {
      const s = posMap.get(t.assetId);
      if (!s) continue;
      const book = books.get(t.assetId);
      const fx = num(t.fx || (s.asset.currency === 'USD' ? 32.1 : 1));
      const inYear = String(t.date).slice(0, 4) === String(year);
      let realized = 0;
      let divTwd = 0;

      if (t.type === 'buy' || t.type === 'opening') {
        const costNative = num(t.quantity) * num(t.price) + num(t.fee) + num(t.tax);
        const costTwd = costNative * fx;
        book.add({ qty: num(t.quantity), costNative, costTwd, date: t.date });
        s.quantity += num(t.quantity);
        s.costNative += costNative;
        s.costTwd += costTwd;
      } else if (t.type === 'sell') {
        const matchedCostTwd = book.sell(Math.min(num(t.quantity), s.quantity));
        const proceedsTwd = (num(t.quantity) * num(t.price) - num(t.fee) - num(t.tax)) * fx;
        realized = proceedsTwd - matchedCostTwd;
        s.realizedTwd += realized;
        if (inYear) s.yearRealizedTwd += realized;
        const remaining = book.totals();
        s.quantity = remaining.qty;
        s.costNative = remaining.costNative;
        s.costTwd = remaining.costTwd;
      } else if (t.type === 'dividend') {
        divTwd = (num(t.amount) - num(t.fee) - num(t.tax)) * fx;
        s.dividendsTwd += divTwd;
        if (inYear) s.yearDividendsTwd += divTwd;
      } else if (t.type === 'split' && num(t.quantity) > 0) {
        s.quantity = book.split(num(t.quantity));
      }
      events.push({ ...t, asset: s.asset, realized, divTwd, balance: s.quantity });
    }

    const holdings = [...posMap.values()].map(s => {
      const a = s.asset;
      const fx = num(a.quoteFx || (a.currency === 'USD' ? 32.1 : 1));
      const price = a.quotePrice != null ? num(a.quotePrice) : (s.quantity > 0 ? s.costNative / s.quantity : 0);
      const marketValueTwd = s.quantity * price * fx;
      const unrealizedTwd = marketValueTwd - s.costTwd;
      const roiPct = s.costTwd > 0 ? (unrealizedTwd / s.costTwd) * 100 : 0;
      const avgCost = s.quantity > 0 ? s.costNative / s.quantity : 0;
      return { ...s, lots: books.get(a.id).ordered(), avgCost, price, fx, marketValueTwd, unrealizedTwd, roiPct };
    });

    const totalMarketValueTwd = holdings.reduce((s, h) => s + h.marketValueTwd, 0);
    const totalCostTwd = holdings.reduce((s, h) => s + h.costTwd, 0);
    const totalUnrealizedTwd = totalMarketValueTwd - totalCostTwd;
    const totalRoiPct = totalCostTwd > 0 ? (totalUnrealizedTwd / totalCostTwd) * 100 : 0;
    const yearRealizedTwd = holdings.reduce((s, h) => s + h.yearRealizedTwd, 0);
    const yearStockDivTwd = holdings.reduce((s, h) => s + h.yearDividendsTwd, 0);
    const yearExtraPassiveTwd = state.investmentRecords
      .filter(r => String(r.date).slice(0, 4) === String(year))
      .reduce((s, r) => s + num(r.amount), 0);

    return {
      holdings,
      events: events.reverse(),
      totalMarketValueTwd,
      totalCostTwd,
      totalUnrealizedTwd,
      totalRoiPct,
      yearRealizedTwd,
      yearStockDivTwd,
      yearExtraPassiveTwd,
      totalYearPassiveTwd: yearStockDivTwd + yearExtraPassiveTwd
    };
  }

  root.SalaryMatePortfolio = Object.freeze({calculate});
})(globalThis);
