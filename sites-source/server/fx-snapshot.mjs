// Historical public USD fixings from the Frankfurter v2 rates API.
// Row order follows the currency list. Missing observations stay null.
export function createFxSnapshot(data) {
 const indexes=new Map(data.currencies.map((currency,i)=>[currency,i]));
 const bounds=Object.keys(data.rows).sort();
 const value=(row,currency)=>currency===data.base?1:row[indexes.get(currency)];
 return function lookup(date,base,quote) {
  if(date<bounds[0]||date>bounds.at(-1))return null;
  const requested=Date.parse(date);
  for(let offset=0;offset<=7;offset++){
   const day=new Date(requested-offset*86400000).toISOString().slice(0,10);
   const row=data.rows[day];
   if(!row)continue;
   const from=value(row,base),to=value(row,quote);
   if(!(from>0&&to>0))continue;
   return {date:day,requestedDate:date,base,quote,rate:to/from,source:'Frankfurter (archived USD reference rates)'};
  }
  return null;
 };
}
