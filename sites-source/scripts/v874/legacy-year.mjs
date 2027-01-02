// The 5.0 adapter hides 6.0/7.0 estimates that have no id. Preserve them
// during a merge, but do not append the copy we just exported. Never make
// this a normalization step on load, quote refresh, save or full restore.
export function additionalEstimates874(local,incoming){
  const fingerprint=row=>{
    if(!row||typeof row!=='object'||Array.isArray(row)||
      (row.id!=null&&row.id!=='')||row.companyId==null||row.year==null)return null;
    return JSON.stringify(row,(_key,value)=>value&&typeof value==='object'&&!Array.isArray(value)
      ?Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]])):value);
  };
  // Retain the larger multiplicity for each exact record. This preserves
  // pre-existing duplicates and different settings for the same year.
  const remaining=new Map();
  for(const row of local){
    const key=fingerprint(row);
    if(key!==null)remaining.set(key,(remaining.get(key)||0)+1);
  }
  return incoming.filter(row=>{
    const key=fingerprint(row),count=remaining.get(key)||0;
    if(!count)return true;
    remaining.set(key,count-1);
    return false;
  });
}
