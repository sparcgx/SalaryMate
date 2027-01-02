import {marketSession,MARKET_CALENDARS} from './market-hours.mjs';

// The extended history route must work on a cold worker before /sessions.
// https://www.twse.com.tw/holidaySchedule/holidaySchedule?queryYear=116&response=html
const tw2027=["01-01","02-02","02-03","02-04","02-05","02-06","02-07","02-08","02-09","02-10","02-28","03-01","04-04","04-05","04-06","04-30","05-01","06-09","09-15","09-28","10-10","10-11","10-25","12-24","12-25","12-31"];
export function historyCalendars874(calendars){
  const TW={...calendars.TW};
  for (const [year,closed] of [['2027',tw2027],['2026',['07-10','10-23']]]) {
    const base=TW[year]||MARKET_CALENDARS.TW[year]||{open:[],early:{},closed:[]};
    TW[year]={...base,closed:[...new Set([...base.closed,...closed])]};
  }
  return {...calendars,TW};
}
export function lastComplete874(market,now,calendars){
  for(let i=0;i<22;i++){
    const s=marketSession(market,now-i*86400000,calendars);
    if(!s.calendarKnown)return null;
    if(s.phase!=='holiday'&&now>=s.closesAt)return s.date;
  }
  return null;
}

// Fixed public providers; this endpoint never accepts a URL or portfolio records.
export function createPriceHistory(read,clock=()=>Date.now(),getCalendars=()=>MARKET_CALENDARS,openData=null,hints=null){
  const dateOK=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  const numeric=v=>typeof v==='number'?v:typeof v==='string'&&/^\$?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(v.trim())?Number(v.replace(/[$,]/g,'')):NaN;
  const roc=v=>{const m=String(v).match(/^(\d{3})\/(\d{2})\/(\d{2})$/);return m?`${+m[1]+1911}-${m[2]}-${m[3]}`:'';};
  const usDate=v=>{const m=String(v).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);return m?`${m[3]}-${m[1]}-${m[2]}`:'';};
  async function taiwan(symbol,months){
    async function load(exchange,dates=months){
      const outcomes=[];
      const batch=months.length>4?3:2;
      for(let i=0;i<dates.length;i+=batch)outcomes.push(...await Promise.allSettled(dates.slice(i,i+batch).map(async month=>{
        const url=exchange==='TWSE'?`https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=${month.replaceAll('-','')}01&stockNo=${encodeURIComponent(symbol)}`:`https://www.tpex.org.tw/www/zh-tw/afterTrading/tradingStock?code=${encodeURIComponent(symbol)}&date=${month.replaceAll('-','/')}/01&response=json`;
        const d=await read(url,600000,{headers:{referer:exchange==='TWSE'?'https://www.twse.com.tw/zh/trading/historical/stock-day.html':'https://www.tpex.org.tw/zh-tw/mainboard/trading/info/stock-pricing.html'}});
        if(exchange==='TWSE'){
          if(d?.stat!=='OK'){if(typeof d?.stat==='string'&&/沒有符合|查無|無資料/.test(d.stat))return [];throw Error('上市歷史資料暫時無法取得');}
          if(!String(d.title||'').split(/\s+/).includes(symbol)||!Array.isArray(d.data)||d.date!==month.replaceAll('-','')+'01')throw Error('上市歷史資料識別不符');
          return d.data;
        }
        if(String(d?.code||'').toUpperCase()!==symbol||String(d?.stat).toLowerCase()!=='ok'||!Array.isArray(d.tables?.[0]?.data))throw Error('上櫃歷史資料暫時無法取得');
        const stamp=d.tables[0].date??d.date;
        if((stamp&&String(stamp).slice(0,6)!==month.replace('-',''))||
           (stamp||openData)&&d.tables[0].data.some(v=>!Array.isArray(v)||roc(v[0]).slice(0,7)!==month))throw Error('上櫃歷史資料月份不符');
        return d.tables[0].data;
      })));
      if(outcomes.every(r=>r.status==='rejected'))console.warn('SalaryMate history provider unavailable',exchange,outcomes.map(r=>r.reason?.providerStatus||r.reason?.name||'unavailable'));
      return {rows:outcomes.flatMap(r=>r.status==='fulfilled'?r.value:[]),partial:outcomes.some(r=>r.status==='rejected'),exchange};
    }
    let result,otc;
    if(months.length>4){
      // Three empty, valid TWSE months usually indicate an OTC listing.
      // Avoid seven redundant requests without classifying an outage as OTC.
      const first=await load('TWSE',months.slice(0,3));
      if(!first.rows.length&&!first.partial)otc=await load('TPEx');
      if(otc?.rows.length)result=otc;
      else {
        const rest=await load('TWSE',months.slice(3));
        result={...first,rows:[...first.rows,...rest.rows],partial:first.partial||rest.partial};
      }
    }else result=await load('TWSE');
    if(!result.rows.length)result=otc||await load('TPEx');
    if(!result.rows.length)throw Error('沒有可分析的台股歷史收盤資料');
    return {...result,bars:result.rows.map(r=>({date:roc(r[0]),close:numeric(r[6]),corporateAction:String(r[9]||'').includes('**'),nonComparable:String(r[7]||'').includes('X')})),source:result.exchange+' 每日收盤',sourceUrl:result.exchange==='TWSE'?'https://www.twse.com.tw/zh/trading/historical/stock-day.html':'https://www.tpex.org.tw/zh-tw/mainboard/trading/info/stock-pricing.html'};
  }
  async function usa(symbol,from,to,limit){
    for(const kind of hints?.order(symbol)||['stocks','etf']){
      try{
        const matches=d=>String(d?.symbol||'').toUpperCase()===symbol&&Array.isArray(d?.tradesTable?.rows)&&d.tradesTable.rows.length>0;
        const d=(await read(`https://api.nasdaq.com/api/quote/${encodeURIComponent(symbol)}/historical?assetclass=${kind}&fromdate=${from}&todate=${to}&limit=${limit}`,600000,{},'json',data=>matches(data?.data)))?.data;
        if(!matches(d))continue;
        hints?.remember(symbol,kind);
        return {bars:d.tradesTable.rows.map(r=>({date:usDate(r.date),close:numeric(r.close),corporateAction:false})),partial:false,source:'Nasdaq 每日收盤',sourceUrl:`https://www.nasdaq.com/market-activity/${kind==='etf'?'etf':'stocks'}/${encodeURIComponent(symbol.toLowerCase())}/historical`};
      }catch{}
    }
    throw Error('沒有可分析的美股歷史收盤資料');
  }
  return async ({market,symbol},extended=false,store)=>{
    const calendars=extended||openData?historyCalendars874(getCalendars()):getCalendars();
    const now=clock(),session=marketSession(market,now,calendars),expectedDate=lastComplete874(market,now,calendars);
    const months=Array.from({length:extended?10:4},(_,i)=>new Date(Date.UTC(+session.date.slice(0,4),+session.date.slice(5,7)-1-i,1)).toISOString().slice(0,7));
    let result;
    if(market==='TW'){
      if(openData)try{result=await openData({symbol,expectedDate,months,calendars,store})}catch{}
      if(!result)try{result=await taiwan(symbol,months)}
      catch(e){
        if(openData)try{result=await openData({symbol,expectedDate,months,calendars,store,discover:true})}catch{}
        if(!result)throw e;
      }
    }
    else {
      try{result=await usa(symbol,months.at(-1)+'-01',session.date,extended?220:150);}
      catch(error){
        if(!extended)throw error;
        // Keep the verified short range available if a provider caps lookback.
        // Never pad a short series or mix prices from two requests.
        result=await usa(symbol,months[3]+'-01',session.date,150);
      }
    }
    const unique=new Map();let invalid=false;
    for(const b of result.bars){
      if(!dateOK(b.date)||!Number.isFinite(b.close)||b.close<=0){invalid=true;continue;}
      // Never mix the incomplete current session into daily-close indicators.
      if(b.date>session.date||expectedDate&&b.date>expectedDate)continue;
      if(unique.has(b.date)&&unique.get(b.date).close!==b.close)throw Error('來源同日價格不一致，暫停分析');
      const prev=unique.get(b.date);
      if(prev?.corporateAction)b.corporateAction=true;
      if(prev?.nonComparable)b.nonComparable=true;
      unique.set(b.date,b);
    }
    const bars=[...unique.values()].sort((a,b)=>a.date.localeCompare(b.date)).slice(extended?-180:-120);
    if(!bars.length)throw Error('尚無有效的已收盤資料，請稍後重試');
    return {market,symbol,currency:market==='TW'?'TWD':'USD',bars,expectedDate,calendarKnown:!!expectedDate,partial:result.partial||invalid,source:result.source,sourceUrl:result.sourceUrl,...(result.license?{license:result.license,tradingDay:result.tradingDay}:{}),adjustment:'unadjusted',fetchedAt:new Date(now).toISOString()};
  };
}
