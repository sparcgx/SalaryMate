import {readFileSync as file} from 'node:fs';
const part=name=>file(new URL(name,import.meta.url),'utf8').replace(/\r\n?/g,'\n').trim();
function replaceRange(text,start,end,value,from=0){
  const a=text.indexOf(start,from),b=text.indexOf(end,a+start.length);
  if(a<0||b<0)throw Error('v873 anchor missing '+start+' / '+end);
  return text.slice(0,a)+value+'\n'+text.slice(b);
}
export function market873(src) {
  const dates=JSON.parse(part('../../server/price-history.mjs').match(/const tw2027=(\[[^\]]+\]);/)[1]);
  const p=src.indexOf('const BASE_CALENDARS = {');
  if(p<0||dates.length<20)throw Error('Calendar base missing');
  src=src.slice(0,p)+src.slice(p).replace("TW: { '2026':",`TW: { '2027': {closed:${JSON.stringify(dates)},early:{},open:[]}, '2026':`);
  src=src.slice(0,p)+src.slice(p).replace("'06-19', '09-25'","'06-19', '07-10', '09-25'");
  src=src.replace('證交所 2026 開休市表＋10/23','證交所 2026–2027 開休市表＋7/10 巴威及 10/23')
    .replace('5.0 v5.3.2 stocks-insights.js 的規則，逐字移植','v8.7.3 共用收盤價分析');
  src=replaceRange(src,'function rsi(closes, period = 14) {','/* 收盤價走勢圖：與 5.0',part('indicators.js'),p);
  src=replaceRange(src,'async function serviceHistory(a, signal) {','root.SalaryMateInsights = Object.freeze({',part('loader.js'),p);
  return src.replace(/(root\.SalaryMateInsights = Object\.freeze\(\{\s*)version: '7\.6\.1',/,"$1version: '8.7.3',\n    drawdown873, analysisCalendars, optIn, setOptIn, clearSignals, diskError:()=>diskError873,");
}
export function signals873(src){
  const before='/* SalaryMate v7.6 公開資料自動更新';
  if(!src.includes(before))throw Error('No shared runtime');
  // Extract just the read-only validation and valuation path of the shipped
  // alert module. Do not run dividends/plans or mutate the alert implementation.
  const alerts=part('../v870/alerts.js').replace(/\r\n?/g,'\n');
  if(!src.includes(alerts))throw Error('Mismatched alert rules');
  const init=alerts.indexOf('const list='),save=alerts.indexOf('function save(');
  const from=alerts.indexOf('function summary(api){'),end=alerts.indexOf('for(const r of rules){',from);
  if(init<0||save<init||from<save||end<from||!alerts.slice(from,end).includes('group.value+=h.marketValueTwd;groups.set(key,group)'))
    throw Error('Portfolio validation not found');
  const valuation=`const validatePositions873=(()=>{
    ${alerts.slice(init,save)}
    ${alerts.slice(from,end)}
      return {book:b,estimated,stale,damaged,cfg,today};
    }
    return summary;
  })();`;
  const ui=part('panel.js').replace('/* insert controller */',()=>part('controller.js')).replace('/* insert chart */',()=>part('chart.js'))
    .replace('/* insert positions */',()=>valuation+'\n'+part('positions.js'))
    .replace("'/* insert stylesheet */'",()=>JSON.stringify(part('panel.css')));
  return market873(src).replace(before,()=>ui+'\n'+before);
}
export function classic873(src){
  const end='root.SalaryMateInvestmentInsights=Object.freeze({analyze,rsi,expectedClose,supported,create});';
  const i=src.indexOf(end), a=src.lastIndexOf('(function(root){',i);
  if(i<0||a<0||!src.slice(a,i).includes('function rsi('))throw Error('5.0 signals not found');
  const output=src.slice(0,a)+`(function(root){
'use strict';
const {analyze,rsi,expectedClose,supported}=root.SalaryMateInsights;
function create({portfolio,active,detail,renderIcon}){
  const ui=root.SMSignals873;
  return {view:()=>ui.render(5,portfolio(),{detail,renderIcon}),
    pause:ui.pause,refresh:ui.refresh,resume(){if(active())ui.resume()},change(){return false},click(){return false}};
}
`+src.slice(i);
  const sync=output.match(/const saved=(api\.commit\(.+?api\.id\('market-sync'\),false\));/);
  if(!sync)throw Error('Missing classic price refresh');
  return output.replace(sync[0],()=>`const saved=window.SalaryMateShell.saveQuotes873(p(),result.next,()=>${sync[1]});`)
    .replace('if(!commitUiPreferencePatch({interfaceStyle:target})) return null;',
    'if(!window.SalaryMateShell.saveTheme873(()=>commitUiPreferencePatch({interfaceStyle:target}))) return null;')
    .replace("if(node.matches('[data-v5=", "if(node.closest('.sm873')||node.matches('[data-v5=")
    .replace('let shell=select.parentElement;', "if(select.closest('.sm873'))continue;\n        let shell=select.parentElement;")
    .replace("const label=input.closest('label');if(!label||label.querySelector('svg,.theme-dot,.color-dot'))continue;",
      "const label=input.closest('label');if(!label||label.closest('.sm873')||label.querySelector('svg,.theme-dot,.color-dot'))continue;");
}
export function modern873(src,n) {
  const quotes='const applied = MK'+(n===6?'6':'')+'.applyQuotes(state.stockPortfolio.assets, result,';
  const commit='if (applied.updated.length) saveToStorage();';
  if(!src.includes(quotes)||!src.includes(commit))throw Error('Missing modern price refresh');
  // Quote services modify flat quote fields in place. Snapshot the assets,
  // not the user's transaction history, just before that synchronous step.
  src=src.replace(quotes,'const before873={assets:state.stockPortfolio.assets.map(a=>({...a}))};\n    '+quotes)
    .replace(commit,'if (applied.updated.length && !window.SalaryMateShell.saveQuotes873(before873,{assets:state.stockPortfolio.assets},saveToStorage)) throw Error("報價未儲存，請重新整理後再試。");');
  const theme=src.indexOf('window.SalaryMateThemeBridge = Object.freeze({');
  const save=src.indexOf('saveToStorage();',theme);
  if(theme<0||save<theme||save>theme+1700)throw Error('Missing shared appearance setting');
  src=src.slice(0,save)+'window.SalaryMateShell.saveTheme873(saveToStorage);'+src.slice(save+'saveToStorage();'.length);
  if(n===6){
    src=replaceRange(src,'const si6 = { selected:', 'const si6Avatar =','');
    src=replaceRange(src,'const si6Short =','/* 新增／編輯標的時選擇原創圖示 */',
      'function mk6Signals(p){return window.SMSignals873.render(6,state.stockPortfolio);}');
    const i=src.indexOf('const act = t.dataset.si6;');
    return replaceRange(src,"if (act === 'pick')","if (act === 'icon')", '',i);
  }
  src=replaceRange(src,'const si = { selected:', 'const siAvatar =','');
  src=replaceRange(src,'/* 可以分析的標的：台股、美股的股票與 ETF', 'if (SI) {',
    'function renderSignalsView(p,head){return head+window.SMSignals873.render(7,state.stockPortfolio);}');
  const i=src.indexOf('const act = t.dataset.si;');
  return replaceRange(src,"if (act === 'pick')","if (act === 'icon')",'',i);
}
