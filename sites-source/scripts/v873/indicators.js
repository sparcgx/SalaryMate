// Injected into the existing, shared market closure; no account or network access.
// SMA and drawdown use closes, return and volatility use differences between closes.
function rsi(closes, period = 14) {
  if (!Array.isArray(closes) || !Number.isInteger(period) || period < 1 || closes.length <= period ||
      !closes.every(n=>Number.isFinite(n)&&n>0))return null;
  let gain = 0, loss = 0;
  for (let i = 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    if (!Number.isFinite(d)) return null;
    gain = i <= period ? gain + Math.max(0,d) : (gain*(period-1)+Math.max(0,d))/period;
    loss = i <= period ? loss + Math.max(0,-d) : (loss*(period-1)+Math.max(0,-d))/period;
    if (i === period) { gain /= period; loss /= period; }
  }
  return gain === loss ? 50 : loss === 0 ? 100 : 100 * gain / (gain + loss);
}
const DAY873 = 86400000;
// A missing index quote alone is not a market closure. Only use exchange days.
function analysisCalendars() {
  const table = mergeCalendars(BASE_CALENDARS, storedCalendars()), schedule = readCache().twse?.data;
  return schedule && isObj(schedule) ? mergeCalendars(table, schedule) : table;
}
function day873(market, date, calendars) {
  const info = calendars?.[market]?.[date.slice(0,4)];
  if (!info || info.derived) return null;
  const day = date.slice(5), wd = new Date(date+'T12:00:00Z').getUTCDay();
  return !info.closed?.includes(day) && ((wd>0 && wd<6) || !!info.open?.includes(day));
}
function expectedClose(market, now = Date.now(), calendars = BASE_CALENDARS) {
  if (!['TW','US'].includes(market) || !Number.isFinite(+now)||!Number.isFinite(new Date(+now).getTime())) return '';
  // Find today's exchange-local date once. Walking civil days avoids DST shifts.
  const session = marketSession(market, +now, calendars);
  const noon = Date.parse(session.date+'T12:00:00Z');
  for (let i = 0; i < 22; i++) {
    const date = new Date(noon-i*DAY873).toISOString().slice(0,10);
    const open = day873(market,date,calendars);
    if (open === null) return '';
    if (open && (i > 0 || now >= session.closesAt)) return date;
  }
  return '';
}
const delta873 = (price,base)=> Math.abs(price-base)<=Math.max(price,base)*1e-12?0:100*(price/base-1);
function drawdown873(rows) {
  let peak=rows[0], high=peak, low=peak, max=0;
  const series=rows.map(b=>{
    if (b.close>peak.close) peak=b;
    const d=delta873(b.close,peak.close);
    if (d<max) { max=d; high=peak; low=b; }
    return d;
  });
  return {max,high,low,series,current:last(series),peak};
}
function analyze(history, opts={}) {
  const {now=Date.now(),calendars=BASE_CALENDARS}=opts||{};
  const market = history?.market, issues=[], notes=[], gaps=[], events=[];
  const invalid={status:'unavailable',title:'無法確認歷史價格',issues:['請確認市場及收盤資料。'],bars:[],metrics:null,events,gaps,notes};
  if(!['US','TW'].includes(market)||!Array.isArray(history.bars)||history.bars.length>600)return invalid;
  const expected=expectedClose(market,now,calendars);
  const limit=expected||(!Number.isFinite(new Date(+now).getTime())?'':marketLocal(+now,ZONES[market]).date);
  const unadjusted=history.adjustment==='unadjusted';
  if (!expected) issues.push('交易日曆尚未確認，暫停判讀。');
  if (!unadjusted) issues.push('尚未確認價格是否經過還原。');
  const unique=new Map(),conflicts=new Set();
  let incomplete=0, holiday=0, future=0, duplicates=0;
  // No edits to the provider rows. Merge identical quotes but never pick one of
  // two different prices for a single session.
  for (const row of history.bars) {
    if (!row || !validDate(row.date)) { incomplete++; continue; }
    const {date,close}=row;
    if (!limit || date>limit || (!expected&&date===limit)) { future++; continue; }
    if (day873(market,date,calendars)===false) { holiday++; continue; }
    if (!(Number.isFinite(close) && close>=1e-10 && close<=1e14)) { incomplete++; continue; }
    if(conflicts.has(date))continue;
    const prev=unique.get(date);
    if(prev){
      if (close!==prev.close) { unique.delete(date); conflicts.add(date); continue; }
      duplicates++;
    }
    unique.set(date,{date,close,corporateAction:!!(row.corporateAction||prev?.corporateAction),
      nonComparable:!!(row.nonComparable||prev?.nonComparable)});
  }
  const bars=[...unique.values()].sort((a,b)=>a.date<b.date?-1:1).slice(-180);
  const n=bars.length,asOf=last(bars)?.date||'';
  if (conflicts.size) issues.push(`${[...conflicts][0]} 出現不同收盤價，已排除該日。`);
  if (incomplete || history.partial) issues.push('行情來源不完整，請稍後再更新。');
  if (holiday) issues.push(`排除 ${holiday} 筆休市日報價，請核對來源。`);
  if (future) notes.push(`尚未收盤或超出交易日的 ${future} 筆價格已排除。`);
  if (duplicates) notes.push(`已合併 ${duplicates} 筆相同日期與價格。`);
  if (!n) issues.push('尚無可核對的收盤資料。');
  else if (expected && asOf!==expected) issues.push(`等待 ${expected} 的收盤價，目前截至 ${asOf}。`);
  if (n<60) issues.push(`目前 ${n} 筆，完整判讀需 60 筆有效收盤價。`);
  let start=0;
  for (let i=0;i<n;i++) {
    const b=bars[i],prev=bars[i-1];
    const change=prev?delta873(b.close,prev.close):null;
    let gap='';
    if(prev){
      const end=Date.parse(b.date);
      const from=Date.parse(prev.date)+DAY873;
      if (end-from>31*DAY873) gap='長時間缺價';
      else for(let d=from;d<end;d+=DAY873) {
        const day=new Date(d).toISOString().slice(0,10);
        if(day873(market,day,calendars)!==false){gap=day;break;}
      }
    }
    const unknown=day873(market,b.date,calendars)===null;
    const jump=change!==null && Math.abs(change)>=20-1e-9;
    if(gap||unknown)gaps.push({index:i,date:gap||b.date,unknown});
    if(b.corporateAction||b.nonComparable||jump)events.push({index:i,date:b.date,kind:b.corporateAction?'公司事件':jump?'單日跳動達 20%':'不比價',severe:b.corporateAction||jump});
    b.breakBefore=!!(gap||unknown||b.corporateAction||jump);
    if(b.breakBefore)start=i;
    b.sequence=i-start+1;
    b.change=b.breakBefore?null:change;
    const sma=k=>b.sequence>=k?mean(bars.slice(i-k+1,i+1).map(x=>x.close)):null;
    b.sma20=sma(20); b.sma60=sma(60);
  }
  const gap=gaps.find(g=>g.index>n-60||g.unknown&&g.index>=n-60);
  const event=events.find(e=>e.index>=n-60&&e.severe);
  if(gap)issues.push(gap.unknown?'近期交易日曆不完整。':`近期交易日有缺價（${gap.date}），走勢已分段。`);
  if(event)issues.push(`${event.date} ${event.kind}，請先核對分割或除權息。`);
  const out={bars,expectedDate:expected,asOf,issues,events,gaps,notes,unadjusted,
    cacheable:!!(n&&unadjusted&&!incomplete&&!history.partial&&!conflicts.size&&!holiday),
    status:'unavailable',title:issues[0]||'等待資料',metrics:null,risks:[]};
  if (!n || !expected || !unadjusted) return out;
  const row=last(bars),prices=bars.slice(start).map(b=>b.close), price=row.close;
  const change=k=>prices.length>k?delta873(price,prices[prices.length-k-1]):null;
  const {sma20,sma60}=row, dd=drawdown873(bars.slice(Math.max(n-60,start)));
  const strength=rsi(prices);
  let volatility=null;
  if(prices.length>=21){
    const p=prices.slice(-21), returns=p.slice(1).map((v,i)=>Math.log(v/p[i])),avg=mean(returns);
    volatility=Math.sqrt(252*returns.reduce((s,v)=>s+(v-avg)**2,0)/19)*100;
  }
  const distance20=sma20===null?null:delta873(price,sma20);
  const facts={price,sma20,sma60,rsi:strength,volatility,change1:change(1),change5:change(5),
    change20:change(20),change60:change(60),distance20,distance60:sma60===null?null:delta873(price,sma60),
    maxDrawdown:sma60===null?null:dd.max,currentDrawdown:sma60===null?null:dd.current,
    peakDate:dd.high.date,troughDate:dd.low.date,highDate:dd.peak.date,high:dd.peak.close};
  out.observations=facts;
  const ordinary=events.filter(e=>!e.severe&&e.index>=n-60);
  if(ordinary.length)out.risks.push(`${last(ordinary).date} 有不比價註記，可能涉及除權息。未還原收盤可能低估含息報酬。`);
  if(volatility>=40)out.risks.push('近 20 日年化波動達 40% 以上，價格變化幅度較大。');
  if(dd.max<=-15 && sma60!==null)out.risks.push('近 60 筆收盤曾從高點回落至少 15%，請一併檢視集中度。');
  if(issues.length||sma60===null)return out;
  const prior20=mean(prices.slice(-25,-5)), slope=delta873(sma20,prior20);
  const spread=delta873(sma20,sma60);
  const up=distance20>0&&spread>0&&slope>0,down=distance20<0&&spread<0;
  let signal='neutral',title='方向未明',summary='價格、均線與動能尚未一致。可觀察下次收盤是否改變均線排列。';
  if(down&&strength<45){
    signal='reduce';title='減碼風險評估';summary='收盤低於 20 日線，短均線也低於 60 日線，動能偏弱。留意部位集中度與可承受的回落。';
  }else if(strength>=70){
    signal='wait';title='動能偏熱';summary='近期漲幅相對強，RSI 已達 70。強勢可能延續，這個數值無法預告反轉。';
  }else if(strength<=30){
    signal='wait';title='動能偏弱';summary='RSI 不高於 30，近期下跌動能較強。低檔可能持續，無法推論何時反彈。';
  }else if(up && strength>=45 && strength<=65 && distance20<5 && volatility<60){
    signal='buy';title='分批買入觀察';summary='均線向上排列，價格距 20 日線不到 5%。這項觀察條件沒有納入估值、費用與個人風險承受度。';
  }else if(up){
    signal='hold';title='續抱觀察';summary='價格與均線方向偏上，仍需留意短期乖離及價格波動。';
  }else if(distance20===0 && spread===0 && volatility===0){
    title='價格持平';summary='近期收盤價沒有變化，RSI 以 50 標示中性。仍請留意成交量與流動性。';
  }
  const relation=n=>n===0?'等於':n>0?'高於':'低於';
  return {...out,status:'ready',title,summary,signal,metrics:{...facts,slope,spread},
    reasons:[`收盤${relation(distance20)} 20 日線${distance20? ' '+fmt(Math.abs(distance20))+'%':''}。`,
      `20 日線${relation(spread)} 60 日線，較 5 個交易日前${slope===0?'持平':(slope>0?'上升 ':'下降 ')+fmt(Math.abs(slope))+'%'}。`,
      `RSI 目前 ${fmt(strength,1)}，${strength>=70?'已達偏熱門檻':strength<=30?'已達偏弱門檻':'位於 30 與 70 之間'}。`]};
}
