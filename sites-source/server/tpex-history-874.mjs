import {TPEX_ARCHIVE_874} from './tpex-archive-874.mjs';

// The same TPEx daily close data is available through the government CSV and
// the smaller mainboard feed. Keep exact day keys, not "today" or request time.
// https://data.gov.tw/dataset/11371  https://data.gov.tw/license
export const TPEX_DAILY_874='https://www.tpex.org.tw/openapi/v1/tpex_mainboard_quotes';
const TP_CSV874='https://www.tpex.org.tw/web/stock/aftertrading/otc_quotes_no1430/stk_wn1430_result.php?l=zh-tw&o=data&se=EW&d=';
const TP_SEED_END874=TPEX_ARCHIVE_874.days.at(-1);
const tpRoc874=d=>(+d.slice(0,4)-1911)+'/'+d.slice(5).replace('-','/');
const badDay874=()=>Error('櫃買中心日報日期、欄位或價格不符');
const code874=s=>typeof s==='string'&&/^[0-9A-Z]{2,12}$/.test(s);
export function tpexLast874(expected,symbols){
  if(expected!==TP_SEED_END874)return null;
  const {final,closes}=TPEX_ARCHIVE_874,rows=[];
  for(const code of symbols||Object.keys(final)){
    const meta=final[code];
    if(!meta)continue;
    const [CompanyName,Change,TradingShares]=meta;
    const end=closes[code].slice(closes[code].lastIndexOf(',')+1);
    rows.push({Date:tpRoc874(expected).replaceAll('/',''),SecuritiesCompanyCode:code,CompanyName,Change,TradingShares,Close:end==='-'?'----':end.replace(/^[PD]/,'')});
  }
  return rows;
}
const validTP874=s=>typeof s==='string'&&/^[DP]?\d{1,7}(?:\.\d{1,4})?$/.test(s)&&+s.replace(/^[DP]/,'')>0;
function cell874(close,change){
  if(close==='----')return '-';
  const flag=change==='除息'?'D':/^除權息?$/.test(change)?'P':'';
  if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,4})?$/.test(close)||
     !flag&&!/^[+-]?[\d,.]+$/.test(change))throw badDay874();
  const value=flag+Number(String(close).replaceAll(',',''));
  if(!validTP874(value))throw badDay874();
  return value;
}
// Keep null close distinct from an absent security. Never interpolate, convert
// missing prices to 0 or let the previous trade stand for a day with no trades.
export function parseTpexDay874(data,day){
  const expected=tpRoc874(day).replaceAll('/',''),values=Object.create(null);
  let rows=0,traded=0;
  function add(date,symbol,close,change){
    if(date!==expected||!code874(symbol)||symbol in values)throw badDay874();
    const value=cell874(close,change);
    values[symbol]=value;
    if(value!=='-')traded++;
    rows++;
  }
  if(typeof data==='string'){
    const lines=data.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/);
    if(!lines.shift()?.startsWith('資料日期,代號,名稱,收盤,漲跌,')||lines.length>2999)throw badDay874();
    for(const line of lines){
      // The TPEx download quotes every field. A comma inside a name or an
      // amount is part of that field. Reject unrecognized schema changes.
      if(line[0]!=='"'||line.at(-1)!=='"')throw badDay874();
      const f=line.slice(1,-1).split('","');
      if(f.length!==16)throw badDay874();
      add(f[0],f[1],f[3],f[4]);
    }
  }else{
    if(!Array.isArray(data)||data.length>2999)throw badDay874();
    for(const r of data)add(r?.Date,r?.SecuritiesCompanyCode,r?.Close,r?.Change);
  }
  if(rows<650||traded<550)throw badDay874();
  return values;
}
function covered874(days){
  return days&&typeof days==='object'&&!Array.isArray(days)&&Object.keys(days).length>=650&&
    Object.keys(days).length<3000&&Object.entries(days).every(([k,v])=>code874(k)&&(v==='-'||validTP874(v)))&&
    Object.values(days).filter(v=>v!=='-').length>=550;
}
function append874(bars,date,value){
  if(value==null||value===''||value==='-')return;
  if(!validTP874(value))throw badDay874();
  bars.push({date,close:+value.replace(/^[DP]/,''),nonComparable:/^[DP]/.test(value),corporateAction:value.startsWith('P')});
}
function datesAfterSeed874(end,from,calendar){
  let days=[];
  for(let t=Date.parse(end);days.length<180;t-=86400000){
    const stamp=new Date(t),date=stamp.toISOString().slice(0,10);
    if(date<=TP_SEED_END874||date<from)break;
    const year=calendar[date.slice(0,4)],mmdd=date.slice(5);
    if(!year)return null;
    if(year.closed.includes(mmdd)||[0,6].includes(stamp.getUTCDay())&&!year.open.includes(mmdd))continue;
    days.push(date);
  }
  return days.reverse();
}
async function limitTP874(work,ms){
  let timer;
  try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>reject(badDay874()),ms)})])}
  finally{clearTimeout(timer)}
}
// 12 rotating calendar slots on Sites. Writes contain only daily market-wide
// public closes. No stock request, user key or portfolio is recorded. An absent
// object store (desktop), contention or failed I/O cannot block other providers.
export function createTpexHistory874(read){
  const memory=new Map(),pending=new Map();
  const monthKey=ym=>'public-market/tpex/1/'+ym.slice(5)+'.json';
  const keep=(date,row)=>{
    if(memory.size>=200&&!memory.has(date))memory.delete(memory.keys().next().value);
    memory.set(date,row);
  };
  const shared=(k,fn)=>{
    if(pending.has(k))return pending.get(k);
    const job=Promise.resolve().then(fn).finally(()=>pending.delete(k));
    pending.set(k,job);return job;
  };
  async function month(store,ym){
    if(!store)return null;
    return shared('m:'+ym,async()=>{
      const row=await limitTP874(store.get(monthKey(ym)),1100);
      if(!row)return {ym,days:{}};
      if(!row.size||row.size>1500000||!row.etag)throw badDay874();
      const data=JSON.parse(await limitTP874(new Response(row.body).text(),700));
      if(data.ym>ym)throw badDay874();
      const days=data.ym===ym?data.days:{};
      if(!days||Object.keys(days).length>31)throw badDay874();
      for(const [day,v] of Object.entries(days)){
        if(day.slice(0,7)!==ym||!/^\d{4}-\d\d-\d\d$/.test(day)||!covered874(v))throw badDay874();
      }
      for(const [d,v] of Object.entries(days))keep(d,v);
      return {ym,days,etag:row.etag};
    }).catch(()=>null);
  }
  async function daily(day,end){
    return shared('d:'+day,async()=>{
      if(memory.has(day))return memory.get(day);
      let values;
      if(day===end){
        try{
          const data=await read(TPEX_DAILY_874,30000,{},'json',rows=>!!(values=parseTpexDay874(rows,day)));
          values??=parseTpexDay874(data,day);
        }catch{}
      }
      if(!values){
        const url=TP_CSV874+tpRoc874(day);
        values=parseTpexDay874(await read(url,0,{headers:{accept:'text/csv'}},'csv'),day);
      }
      keep(day,values);
      return values;
    });
  }
  async function extend(days,end,store,expired){
    const absent=days.filter(d=>!memory.has(d));
    if(!absent.length)return;
    const months=[...new Set(absent.map(d=>d.slice(0,7)))];
    const slots=[];
    if(store)for(let i=0;i<months.length&&!expired();i+=4)
      slots.push(...await Promise.all(months.slice(i,i+4).map(ym=>month(store,ym))));
    const missing=absent.filter(d=>!memory.has(d)).reverse();
    // A two-week break can still fit the normal response budget. For a larger
    // gap reserve capacity for the existing per-month fallback. Load at most
    // two public reports concurrently, never one per symbol.
    const count=missing.length>14?6:missing.length;
    for(let i=0;i<count&&!expired();i+=2){
      const result=await Promise.allSettled(missing.slice(i,i+2).map(d=>daily(d,end)));
      if(result.every(v=>v.status==='rejected'))break;
    }
    if(store)await Promise.all(slots.filter(Boolean).map(async slot=>{
      const {ym,days:old,etag}=slot,updates=missing.filter(d=>d.startsWith(ym)&&memory.has(d)&&!(d in old));
      if(!updates.length)return;
      const days={...old};
      for(const d of updates)days[d]=memory.get(d);
      try{
        await limitTP874(store.put(monthKey(ym),JSON.stringify({ym,days}),{
          onlyIf:etag?{etagMatches:etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json'}
        }),850);
      }catch{} // Lost a race or unavailable. The next cold read can repopulate.
    }));
  }
  return async function lookup({symbol,expectedDate:end,months,calendars,store,discover=false}){
    if(!end||end<TP_SEED_END874)return null;
    const line=TPEX_ARCHIVE_874.closes[symbol],seeded=!!line?.split(',').at(-1);
    // An IPO can be absent from the packaged dates. Probe its current board
    // only if the ordinary symbol lookup failed, or we already saw that day.
    if(seeded&&discover)return null;
    if(!seeded&&(end===TP_SEED_END874||!discover&&!memory.get(end)?.[symbol]))return null;
    const start=months.at(-1)+'-01',days=datesAfterSeed874(end,start,calendars.TW);
    if(!days)return null;
    if(days.length){
      let expired=false;
      try{
        if(!seeded&&!(await daily(end,end))?.[symbol])return null;
        await limitTP874(extend(days,end,store,()=>expired),4200);
      }catch{return null}
      finally{expired=true}
      if(days.some(day=>!memory.has(day))||!memory.get(end)?.[symbol])return null;
    }
    const bars=[],values=seeded?line.split(','):[];
    if(seeded&&days.length<180)TPEX_ARCHIVE_874.days.forEach((d,i)=>{if(d>=start)append874(bars,d,values[i])});
    for(const d of days)append874(bars,d,memory.get(d)[symbol]);
    if(!bars.length)return null;
    return {bars,partial:false,source:'TPEx 上櫃收盤日報',sourceUrl:'https://data.gov.tw/dataset/11371',
      tradingDay:end,license:'https://data.gov.tw/license'};
  };
}
