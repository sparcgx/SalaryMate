/* SalaryMate 8.0 · in-memory payslip capture. No external OCR, network or image persistence. */
;(function(root){
'use strict';
const fields={
 baseSalary:'本薪|底薪|基本薪資|基本薪金|基本工資|基本薪|基本給|本俸|月薪|基本工時薪資|basepay|basesalary|basicsalary',
 mealAllowance:'伙食津貼|伙食費|伙食補助|膳食津貼|餐費補助|餐費津貼|膳食費|餐費|餐補|mealallowance',
 positionAllowance:'職務津貼|職位津貼|主管津貼|職務加給|職等津貼|positionallowance',
 attendanceBonus:'全勤獎金|全勤津貼|全勤獎勵|全勤|attendancebonus',
 nightAllowance:'夜班津貼|夜班加給|大夜津貼|輪班津貼|nightallowance',
 overtime:'加班費|加班工資|加班薪資|加班金額|延時工資|overtimepay',
 bonus:'獎金|績效獎金|工作獎金|獎勵金|其他獎金|業績獎金|bonus',
 extra:'其他加給|其他津貼|其他給付|其他應發|其他加項|其他收入',
 laborIns:'勞保費|勞工保險費|勞工保險|勞保自付額|勞保自付|勞保|laborinsurance',
 healthIns:'健保費|全民健保費|健康保險費|健保自付額|健保自付|健保|healthinsurance',
 taxWithheld:'預扣所得稅|代扣所得稅|薪資所得稅|扣繳稅額|所得稅|預扣稅額|所得稅代扣|incometax',
 pensionSelf:'勞退自提|自提勞退|自提退休金|自願提繳|退休金自提|勞退自提金|自提金額',
 otherDeduction:'其他扣款|其他應扣|其他扣項|其他扣除額|其他減項',
 gross:'應發合計|應發總額|應發金額|應發薪資|應領合計|應領薪資|應發總計|加項合計|應發|應領總額|grosspay',
 deducted:'扣款合計|應扣總額|應扣金額|應扣合計|扣項合計|扣除合計|應扣|totaldeductions',
 actual:'實領金額|實領薪資|實發金額|實領合計|實際入帳|入帳金額|實發薪資|實領總額|實發總額|應付淨額|實發|實領|實付金額|淨薪|netpay',
 baseHourlyRate:'基本時薪|時薪|hourlyrate',regularHours:'正常工時|正常時數|正常工作時數|regularhours'
};
const earns=Object.keys(fields).slice(0,8),cuts=Object.keys(fields).slice(8,13),totals=['gross','deducted','actual'];
const aliases=Object.entries(fields).flatMap(([k,f])=>f.split('|').map(label=>[label,k])).sort((a,b)=>b[0].length-a[0].length);
const title=k=>fields[k].split('|')[0],labelMap=new Map(aliases),labels=new RegExp(aliases.map(x=>x[0]).join('|'),'gi');
const pad=n=>String(n).padStart(2,'0');
const dateLabel='發薪日期|入帳日期|給付日期|薪資發放日|實際入帳日|發薪日|發放日|入帳日|給薪日|付款日|paydate';
const monthLabel='薪資年月|計薪年月|薪資月份|計薪月份|所屬年月|薪資所屬月份|計薪月|薪資月|薪資期間|薪資單|payperiod';
const dob='(\\d{3,4})(?:年|[./-])(\\d{1,2})';
const isoValid=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const yearOf=y=>String(y).length===3?1911+(+y):+y;
const clean=t=>String(t??'').normalize('NFKC').replace(/[−–]/g,'-').replace(/[ \t\u3000]/g,'').toLowerCase();
const money=v=>Number((+v).toFixed(2));
function asNumber(text){
 let s=clean(text).replace(/^(?:nt\$?|twd|\$)/,'').replace(/元$/,'');
 if(!/^(?:\d{1,9}|\d{1,3}(?:,\d{3}){1,2})(?:\.\d{1,2})?$/.test(s))return NaN;
 return Number(s.replace(/,/g,''))
}
function parse(t){
 const raw=clean(t).replace(/\r\n?/g,'\n'),values={},warnings=[],repeated=new Set();
 const salary=raw.match(new RegExp('(?:'+monthLabel+')[:：]?(?:民國)?'+dob))||raw.match(new RegExp('(?:^|\\n)(?:民國)?'+dob+'(?:月(?:份)?(?:薪資|薪水|薪資明細|薪資單)?|(?=\\n|$))'));
 const span=salary&&raw.slice(salary.index+salary[0].length).match(/^(?:(?:月|[./-])\d{1,2}日?)?(?:[~～至—]|-(?=\d{3,4}[./年-]))/);
 if(span)warnings.push('計薪期間是一段日期，請手動核對薪資年月');
 if(salary&&!span&&yearOf(salary[1])>=1900&&yearOf(salary[1])<=2199&&+salary[2]>=1&&+salary[2]<=12){values.year=yearOf(salary[1]);values.month=+salary[2]}
 const pay=raw.match(new RegExp('(?:'+dateLabel+')[:：]?(?:民國)?'+dob+'(?:月|[./-])(\\d{1,2})(?!\\d)'));
 if(pay){
   const ymd=yearOf(pay[1])+'-'+pad(pay[2])+'-'+pad(pay[3]);
   if(isoValid(ymd))values.payDate=ymd;
   else warnings.push('請更正發薪日期')
 }
 for(const line of raw.split('\n')){
   const hits=[...line.matchAll(labels)];
   for(let i=0;i<hits.length;i++){
     const hit=hits[i],k=labelMap.get(hit[0]);
     if(repeated.has(k))continue;
     let rest=line.slice(hit.index+hit[0].length,hits[i+1]?.index).replace(/^[：:=|]*([\s\S]*)$/,'$1');
     const amount=rest.match(/^(?:\(元\)|\(新臺幣\)|\(nt\$?\))?(?:nt\$?|twd|\$)?([-(]?)([\d,.]+)\)?(?=元|$|\||;|[\u3400-\u9fff])/);
     if(!amount||/^[年月日時天]/.test(rest.slice(amount[0].length))){
       if(/[?？]/.test(rest))warnings.push(title(k)+'有模糊字元，請手動確認');
       continue
     }
     if(amount[1]&&!cuts.includes(k)&&k!=='deducted'){warnings.push(title(k)+'出現負數，請確認');continue}
     const n=k==='baseHourlyRate'&&/^\d{1,7}\.\d{3}$/.test(amount[2])?Number(amount[2]):asNumber(amount[2]);
     if(!Number.isFinite(n)){warnings.push(title(k)+'格式不明');continue}
     if(Object.hasOwn(values,k)){
       delete values[k];repeated.add(k);warnings.push(title(k)+'出現多次，請合計後填入')
     }else values[k]=n
   }
 }
 return {values,warnings}
}
const sum=(o,ks)=>money(ks.reduce((a,k)=>a+(o[k]||0),0));
function build(api,input,state=api.state()){
 const fail=m=>{throw new Error(m)},c=api.company?.(),id=String(input.companyId||'');
 if(!id||!c||c.id!==id||!state.companies.some(x=>x.id===id))fail('所選公司已變更，請重新開啟辨識。');
 const year=+input.year,month=+input.month,payDate=input.payDate||'';
 if(!Number.isInteger(year)||year<1900||year>2199||!Number.isInteger(month)||month<1||month>12)fail('請填妥薪資年度及月份。');
 if(api.locked(id,year,month))fail('這個月已鎖定，無法新增薪資。');
 if(state.records.some(r=>r.companyId===id&&+r.year===year&&+r.month===month))fail('同公司同月份已有薪資單。請到薪資紀錄查看，這裡不會覆蓋。');
 if(!isoValid(payDate)||+payDate.slice(0,4)<1900||+payDate.slice(0,4)>2199)fail('請確認薪資單上的發薪日。');
 if(Math.abs((+payDate.slice(0,4)-year)*12+Number(payDate.slice(5,7))-month)>12)fail('發薪日和計薪月份相距超過一年，請確認。');
 const amounts={};
 for(const k of [...earns,...cuts,...totals]){
   if(String(input[k]??'').trim()===''){amounts[k]=0;continue}
   const n=asNumber(input[k]);if(!Number.isFinite(n))fail(title(k)+'請填入非負金額，最多兩位小數。');
   amounts[k]=n
 }
 const gross=sum(amounts,earns),deducted=sum(amounts,cuts),net=money(gross-deducted);
 if(gross<=0||net<0)fail('請補齊本薪、津貼或扣款，實領不可為負。');
 for(const [k,n] of [['gross',gross],['deducted',deducted]])if(String(input[k]??'').trim()!==''&&n!==amounts[k])fail(title(k)+'與明細不符，請核對。');
 if(String(input.actual??'').trim()===''||amounts.actual!==net)fail('請輸入薪資單實領金額，且須與試算相符。');
 const hourly=c.employmentMode==='dispatch_hourly';
 let rate=0,hours=0;
 if(hourly){
   rate=+input.baseHourlyRate;hours=+input.regularHours;
   if(!(rate>0&&rate<1e7&&hours>0&&hours<=744&&/^\d+(?:\.\d{1,3})?$/.test(input.baseHourlyRate)&&/^\d+(?:\.\d{1,2})?$/.test(input.regularHours)))fail('派遣時薪制須填寫時薪與正常工時。');
   if(Math.round(rate*hours)!==amounts.baseSalary)fail('時薪乘正常工時四捨五入後與本薪不符。')
 }
 const uid=root.crypto.randomUUID?.()||Array.from(root.crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
 const rid='rec_'+uid,r={id:rid,companyId:id,year,month,payDate,employmentMode:hourly?'dispatch_hourly':'monthly',baseHourlyRate:rate,regularHours:hours,sideIncome:0,customEarnings:[],customDeductions:[],note:'薪資單辨識匯入',reconciliation:null};
 for(const k of [...earns,...cuts])if(k!=='extra')r[k]=amounts[k];
 if(amounts.extra)r.customEarnings.push({id:'other-'+rid,name:'其他加給',amount:amounts.extra,affectsHourly:false});
 if(api.view===5)for(const [k,sourceKey] of [['attendanceBonus','smx-attendance'],['nightAllowance','smx-night']]){
   if(r[k])r.customEarnings.push({id:sourceKey+'-'+rid,name:title(k),amount:r[k],affectsHourly:true,sourceType:'company-fixed',sourceKey});
   delete r[k]
 }
 if(money(api.net(r))!==net)fail('共用薪資計算結果不符，請改用手動建立。');
 return r
}
function save(api,values,ack){
 if(!ack)throw Error('請先核對原始薪資單並勾選確認。');
 const r=build(api,values);
 let msg='';
 const ok=api.commit(s=>{
   try{build(api,values,s);s.records.push(r)}catch(e){msg=e.message;return false}
 });
 if(!ok)throw Error(msg||'薪資未儲存，請檢查儲存空間後重試。');
 return r
}

// Fallback recognizer for upright printed slips. Build a small template set
// from installed fonts, then score normalized ink profiles, never arbitrary text.
const space=16,cache={};
function bitmap(ctx,w,h){
 const data=ctx.getImageData(0,0,w,h).data,gray=new Uint8Array(w*h),hist=new Uint32Array(256);
 let total=0;
 for(let p=0;p<gray.length;p++){
   const i=p*4;
   const level=gray[p]=255-data[i+3]+Math.round((.299*data[i]+.587*data[i+1]+.114*data[i+2])*data[i+3]/255);
   hist[level]++;total+=level
 }
 let n=0,a=0,best=0,t=127;
 for(let j=0;j<255;j++){
   n+=hist[j];a+=hist[j]*j;
   if(!n||n===gray.length)continue;
   const score=n*(gray.length-n)*Math.pow(a/n-(total-a)/(gray.length-n),2);
   if(score>best){best=score;t=j}
 }
 const lightPage=total/gray.length>t;
 for(let i=0;i<gray.length;i++)gray[i]=best>0&&((gray[i]<=t)===lightPage)?1:0;
 return {w,h,b:gray}
}
function profile(pic,x1,x2,y1,y2){
 let l=x2,r=x1,t=y2,u=y1;
 const {w,b}=pic;
 for(let y=y1;y<y2;y++)for(let x=x1;x<x2;x++)if(b[y*w+x]){
   l=Math.min(l,x);r=Math.max(r,x+1);t=Math.min(t,y);u=Math.max(u,y+1)
 }
 if(l>=r||t>=u)return null;
 const width=r-l,height=u-t,v=new Float32Array(space*space);
 // Bitmap coverage sampled at 2× along each axis to tolerate anti-aliasing.
 for(let i=0;i<space*2;i++){
   const x=l+Math.floor((i+.5)*width/(space*2)),off=(i>>1)*space;
   for(let j=0;j<space*2;j++){
     const y=t+Math.floor((j+.5)*height/(space*2));
     v[off+(j>>1)]+=b[y*w+x]*.25
   }
 }
 let length=0;
 for(const p of v)length+=p*p;
 return {width,height,ratio:width/height,v,length:Math.sqrt(length)}
}
const glyphs=Array.from(new Set((aliases.map(([s])=>s).join('')+dateLabel+monthLabel+'民國年月日新臺幣元薪資明細勞健保發扣款淨額').replace(/[a-z|]/g,'')));
function alphabet(numeric){
 const kind=numeric?'digits':'labels';
 if(cache[kind])return cache[kind];
 const cv=root.document.createElement('canvas');cv.width=cv.height=64;
 const ctx=cv.getContext('2d',{willReadFrequently:true}),list=[];
 for(const font of numeric?['Arial','sans-serif','serif','monospace','"Microsoft JhengHei",sans-serif','"PingFang TC",sans-serif']:['"Noto Sans CJK TC"','"NotoTC"','sans-serif','serif','"Microsoft JhengHei",sans-serif','"PingFang TC",sans-serif']){
   for(const weight of ['400','700']){
     ctx.font=weight+' 40px '+font;
     for(const label of numeric?'0123456789$/':glyphs){
       ctx.fillStyle='#fff';ctx.fillRect(0,0,64,64);
       ctx.fillStyle='#000';ctx.fillText(label,5,48);
       const p=profile(bitmap(ctx,64,64),0,64,0,64);
       if(p)list.push({...p,label})
     }
   }
 }
 cache[kind]=list;return list
}
function score(p,numeric){
 let top=-1,found='?',second=-1;
 for(const sample of alphabet(numeric)){
   const ratio=Math.abs(sample.ratio-p.ratio);if(ratio>.48)continue;
   let dot=0;
   for(let i=0;i<space*space;i++)dot+=p.v[i]*sample.v[i];
   const value=dot/(sample.length*p.length||1)-ratio*.26;
   if(value>top){
     if(found!==sample.label)second=top;
     top=value;found=sample.label
   }else if(found!==sample.label)second=Math.max(value,second)
 }
 return {label:top<(numeric?.655:.61)||top-second<.004?'?':found,confidence:top}
}
function ranges(arr){
 const r=[];let start=-1;
 for(let i=0;i<=arr.length;i++){
   if(arr[i]&&start<0)start=i;
   if(!arr[i]&&start>=0){r.push([start,i]);start=-1}
 }
 return r
}
function lines(pic,numberOnly){
 const {w,h,b}=pic,rows=new Uint32Array(h);
 // Strip long continuous rules without turning isolated short minus signs into blanks.
 for(let y=0;y<h;y++){
   for(let x=0;x<w;){
     if(!b[y*w+x]){x++;continue}
     const start=x;while(x<w&&b[y*w+x])x++;
     if(x-start>Math.max(w*.46,50))b.fill(0,y*w+start,y*w+x)
   }
 }
 for(let x=0;x<w;x++){
   for(let y=0;y<h;){
     if(!b[y*w+x]){y++;continue}
     const start=y;while(y<h&&b[y*w+x])y++;
     if(y-start>Math.max(h*.45,80))for(let k=start;k<y;k++)b[k*w+x]=0;
     else for(let k=start;k<y;k++)rows[k]++
   }
 }
 const slices=ranges(rows).filter(([a,z])=>z-a>=6);
 const text=[];let chars=0;
 for(const [a,z] of slices.slice(0,140)){
   const hei=z-a,xs=new Uint32Array(w);
   for(let y=a;y<z;y++)for(let x=0;x<w;x++)xs[x]+=b[y*w+x];
   const blocks=ranges(xs);
   let s='',prev=0;
   for(let i=0;i<blocks.length;i++){
     if(++chars>2700)throw Error('影像內容過多，請先裁切成單張薪資單。');
     let [x,r]=blocks[i];
     if(x-prev>hei*.92&&s)s+=numberOnly?'?':' ';
     let p=profile(pic,x,r,a,z);prev=r;
     if(!p)continue;
     if(p.height<hei*.43){
       if(p.width>hei*.33)s+='-';
       else if(p.width>=1&&p.height>=1)s+=p.height>p.width*1.35?',':'.';
       continue
     }
     const numeric=numberOnly||p.ratio<.78;
     let result=score(p,numeric);
     if(!numberOnly&&result.confidence<.78&&p.ratio<1.2&&p.ratio>.49){
       const other=score(p,!numeric);if(other.confidence>result.confidence)result=other;
     }
     const next=blocks[i+1];
     if(!numberOnly&&next&&r-x<hei*.68&&next[0]-r<hei*.17&&next[1]-x>hei*.75&&next[1]-x<hei*1.20){
       const joined=score(profile(pic,x,next[1],a,z),false);
       if(joined.label!=='?'&&joined.confidence>.66&&(joined.confidence>result.confidence+.035||result.label==='?')){
         prev=next[1];i++;result=joined
       }
     }
     s+=result.label
   }
   if(s.trim())text.push(s.trim())
 }
 return text.join('\n')
}
function readCanvas(cv,numberOnly=false){
 return lines(bitmap(cv.getContext('2d',{willReadFrequently:true}),cv.width,cv.height),numberOnly)
}
async function readImage(canvas){
 let native='',local='';
 if(typeof root.TextDetector==='function')try{
   const found=await new root.TextDetector().detect(canvas);
   const byLine=[];
   for(const {rawValue,boundingBox:b} of [...found].sort((u,v)=>u.boundingBox.y-v.boundingBox.y)){
     const mid=b.y+b.height/2;
     let row=byLine.find(x=>Math.abs(x.mid-mid)<b.height*.5);
     if(!row){row={mid,words:[]};byLine.push(row)}
     row.words.push({x:b.x,text:rawValue})
   }
   native=byLine.map(r=>r.words.sort((a,b)=>a.x-b.x).map(o=>o.text).join(' ')).join('\n')
 }catch{}
 if(!native||Object.keys(parse(native).values).length<2)try{local=readCanvas(canvas)}catch(e){if(!native)throw e}
 return native&&Object.keys(parse(native).values).length>=Object.keys(parse(local).values).length?native:local
}
async function renderFile(file,canvas){
 if(!file||file.size>12*1024*1024||!/^image\/(png|jpe?g|webp)$/i.test(file.type))throw Error('請選擇 12 MB 以下的 JPG、PNG 或 WebP 圖片。');
 let img,uri;
 try{
   if(typeof root.createImageBitmap==='function')img=await root.createImageBitmap(file);
   else{uri=URL.createObjectURL(file);img=new Image();img.src=uri;await img.decode()}
   const scale=Math.min(1,2800/Math.max(img.width,img.height));
   canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(img,0,0,canvas.width,canvas.height)
 }finally{img?.close?.();if(uri)URL.revokeObjectURL(uri)}
}

const css=`<style>
 dialog.n79 .ocr8{display:grid;gap:14px;color:var(--n-ink);font-size:.94rem;line-height:1.6;min-width:0}
 dialog.n79 .ocr8 *{box-sizing:border-box;min-width:0;max-width:100%}
 dialog.n79 .ocr8 [hidden]{display:none!important}
 dialog.n79 .ocr8 .oc-box{border-radius:15px;padding:14px;background:var(--n-bg);border:1px solid var(--n-line);display:grid;gap:10px}
 dialog.n79 .ocr8 :is(.oc-bar,.oc-buttons){display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:space-between}
 dialog.n79 .ocr8 .oc-buttons{justify-content:flex-start}
 dialog.n79 .ocr8 p{margin:0;color:var(--n-muted);font-size:.86rem;overflow-wrap:anywhere}
 dialog.n79 .ocr8 h3{font-size:1.04rem;margin:0;color:var(--n-ink)}
 dialog.n79 .ocr8 :is(label,.oc-grid){display:grid;gap:4px;color:var(--n-ink);font-size:.86rem}
 dialog.n79 .ocr8 .oc-grid{grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr));gap:10px}
 dialog.n79 .ocr8 :is(textarea,input:not([type=checkbox]),select){font:inherit;color:var(--n-ink);border:1px solid var(--n-line);width:100%;background:var(--n-card);border-radius:9px;padding:9px;min-height:42px;font-variant-numeric:tabular-nums;font-size:16px;line-height:1.35}
 dialog.n79 .ocr8 textarea{min-height:108px;resize:vertical;white-space:pre-wrap;font-size:15px}
 dialog.n79 .ocr8 button{font:inherit;padding:9px 13px;border-radius:10px;cursor:pointer;line-height:1.3;font-size:.9rem;white-space:normal;min-height:40px}
 dialog.n79 .ocr8 button:not(.n79-go){color:var(--n-ink);border:1px solid var(--n-line);background:var(--n-card)}
 dialog.n79 .ocr8 button:disabled{opacity:.55;cursor:default}
 dialog.n79 .ocr8 label.oc-check{display:flex;align-items:center;gap:8px}
 dialog.n79 .ocr8 input[type=checkbox]{width:20px;height:20px;margin:0;flex:none}
 dialog.n79 .ocr8 .oc-status{border-left:3px solid var(--n-accent);padding:3px 10px;overflow-wrap:anywhere;font-size:.89rem}
 dialog.n79 .ocr8 .oc-tot{display:flex;gap:12px;justify-content:space-between;flex-wrap:wrap;border-top:1px solid var(--n-line);padding-top:12px;font-size:.9rem;font-variant-numeric:tabular-nums}
 dialog.n79 .ocr8 .oc-tot b{display:block;font-size:1.16rem;overflow-wrap:anywhere}
 dialog.n79 .ocr8 .oc-scan{position:relative;display:block;margin:0 auto;max-width:100%;width:fit-content;background:white;line-height:0;overflow:hidden}
 dialog.n79 .ocr8 .oc-scan canvas{display:block;width:auto;max-width:100%;max-height:440px;touch-action:none;cursor:crosshair;height:auto}
 dialog.n79 .ocr8 .oc-scan i{position:absolute;border:2px solid #0074e8;background:#009cff30;pointer-events:none}
 dialog.n79 .ocr8 :is(.oc-error,.oc-result){padding:10px;border-radius:10px;background:color-mix(in srgb,#db8530 15%,var(--n-card));color:var(--n-ink);overflow-wrap:anywhere}
 dialog.n79 .ocr8 .oc-result.ok{background:color-mix(in srgb,#31b788 13%,var(--n-card))}
 dialog.n79 .ocr8 .oc-result.ok::before{content:'✓ ';font-weight:700}
 dialog.n79 .ocr8 .oc-check{cursor:pointer}
</style>`;
const amountInput=k=>`<label>${title(k)}${k==='actual'?'（必填）':''}<input autocomplete="off" type="text" inputmode="decimal" name="${k}" placeholder="${totals.includes(k)?(k==='actual'?'核對原單':'可留白'):'0'}"></label>`;
const grid=ks=>'<div class="oc-grid">'+ks.map(amountInput).join('')+'</div>';
function open(api){
 if(root.document?.documentElement?.hasAttribute?.('data-private12'))return api.toast('請先解除金額遮蔽，才能檢查原圖及進行辨識。');
 const c=api.company?.();
 if(!c?.id)return api.toast('請先建立或選取一家公司。');
 const hourly=c.employmentMode==='dispatch_hourly';
 const d=api.dialog('薪資單辨識',css+`<form class="ocr8" autocomplete="off" novalidate>
   <section class="oc-box">
    <div class="oc-bar"><h3>1　讀取薪資單</h3><button type="button" data-oc8="upload">選擇圖片</button></div>
    <p>在本機辨識，不會上傳或儲存原圖。建議使用清楚、平整的薪資單截圖（JPG、PNG 或 WebP），也能貼上 PDF 的文字。</p>
    <input data-oc8="file" type="file" hidden accept="image/jpeg,image/png,image/webp">
    <div data-oc8="picture" hidden>
      <div class="oc-scan"><canvas aria-label="薪資單圖片，拖曳框選單筆金額"></canvas><i hidden></i></div>
      <div class="oc-bar"><label>框選金額帶入<select data-oc8="target">${[...earns,...cuts,...totals,...(hourly?['baseHourlyRate','regularHours']:[])].map(k=>'<option value="'+k+'">'+title(k)+'</option>').join('')}</select></label><button type="button" data-oc8="rotate">旋轉 90°</button><button type="button" data-oc8="remove">移除圖片</button></div>
      <p>欄位不準時，先選擇要填入的欄位，再拖曳框住一個完整金額。也可直接在下方鍵入。</p>
    </div>
    <label>薪資單原文或辨識結果<textarea spellcheck="false" maxlength="32000" placeholder="薪資月份 2026 年 12 月　發薪日 2027/01/05&#10;本薪 45,000　伙食津貼 3,000&#10;勞保費 1,200　實領金額 46,800"></textarea></label>
    <div class="oc-buttons"><button class="n79-go" type="button" data-oc8="read">辨識並帶入</button><button type="button" data-oc8="clear">清空重填</button></div>
    <div role="status" aria-live="polite" class="oc-status">重新辨識會更新下方欄位。請確定每個項目名稱與金額在同一行。</div>
   </section>
   <section class="oc-box">
    <div class="oc-bar"><h3>2　逐項核對</h3><strong>${api.esc(c.name)}</strong></div>
    <p>金額單位為新臺幣，請以正數填寫。沒有辨識到的加扣項以 0 計算。發薪日可跨年度。</p>
    <div class="oc-grid">
      <label>薪資年度<input name="year" type="number" min="1900" max="2199" inputmode="numeric"></label>
      <label>薪資月份<select name="month">${Array.from({length:12},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+' 月</option>').join('')}</select></label>
      <label>發薪日（必填）<input type="date" name="payDate"></label>
    </div>
    ${hourly?grid(['baseHourlyRate','regularHours']):''}
    <strong>應發明細</strong>${grid(earns)}
    <strong>扣款明細</strong>${grid(cuts)}
    <p>請假等未列出的扣項可合計填入其他扣款。勞退自提只填個人提繳的金額。</p>
    <strong>原單合計</strong>${grid(totals)}
    <div class="oc-tot" aria-live="polite"></div><div class="oc-result"></div>
   </section>
   <p>只建立這期的薪資紀錄，不新增加班、請假或投資紀錄。入帳後仍須在薪資頁完成核對。</p>
   <label class="oc-check"><input type="checkbox" name="ack">我已確認公司、月份、發薪日、明細與實領金額。</label>
   <div role="alert" class="oc-error" hidden></div>
   <div class="oc-bar"><button type="button" data-oc8="cancel">取消</button><button type="submit" class="n79-go" data-oc8="save" disabled>新增薪資紀錄</button></div>
 </form>`);
 const form=d.querySelector('.ocr8'),q=s=>form.querySelector(s),at=k=>q('[data-oc8="'+k+'"]'),field=k=>form.elements.namedItem(k);
 const status=q('.oc-status'),error=q('.oc-error'),raw=q('textarea'),cv=q('canvas'),box=q('.oc-scan i'),ack=field('ack'),commit=at('save');
 const keys=['year','month','payDate',...earns,...cuts,...totals,...(hourly?['baseHourlyRate','regularHours']:[])];
 const readFields=()=>Object.fromEntries([['companyId',c.id],...keys.map(k=>[k,field(k).value])]);
 let reading=false,busy=false,serial=0,drag=null,dirty=false;
 const fmt=x=>Number.isFinite(x)?Number(x).toLocaleString('zh-TW',{maximumFractionDigits:2}):'—';
 function refresh(keep=false){
   if(!keep)ack.checked=false;
   error.hidden=true;
   const input=readFields(),nums=Object.fromEntries([...earns,...cuts,...totals].map(k=>[k,input[k]?asNumber(input[k]):0]));
   const total=ks=>money(ks.reduce((s,k)=>s+nums[k],0)),gross=total(earns),deduct=total(cuts),net=money(gross-deduct);
   q('.oc-tot').innerHTML=`<span>試算應發<b>${fmt(gross)}</b></span><span>扣款與自提<b>${fmt(deduct)}</b></span><span>試算實領<b>${fmt(net)}</b></span>`;
   const message=q('.oc-result');
   let valid=false;
   try{
     if(dirty)throw Error('原文有變動，請先按「辨識並帶入」。');
     build(api,input);valid=true;message.textContent='明細與原單實領相符。'
   }catch(e){
     message.textContent=e.message;
     if(input.actual&&Number.isFinite(net-nums.actual)&&net!==nums.actual)message.textContent+=' 試算差額 '+fmt(net-nums.actual)+' 元。'
   }
   message.classList.toggle('ok',valid);
   commit.disabled=reading||busy||!ack.checked||!valid;
 }
 function reset(values={}){
   for(const k of keys)field(k).value=values[k]??(k==='year'?api.year():k==='month'?api.month():'');
   dirty=false;refresh()
 }
 function apply(){
   const {values,warnings}=parse(raw.value);
   const n=Object.keys(values).length;
   if(!n){
     status.textContent='未讀到明確欄位。請改用框選金額或直接填寫下方欄位。';
     reset();return
   }
   reset(values);
   status.textContent='已帶入 '+n+' 個欄位。'+(!values.year?'未辨識出薪資月份，請確認預設年月。':'')+warnings.join('、')+' 請按原單核對每筆金額。';
 }
 function remove(){
   serial++;reading=false;drag=null;box.hidden=true;at('picture').hidden=true;cv.width=cv.height=1;at('file').value='';raw.value='';
   for(const k of ['read','rotate','upload'])at(k).disabled=false;
   reset();status.textContent='已清空圖片及欄位。'
 }
 async function detect(file){
   const next=++serial;
   reading=true;box.hidden=true;raw.value='';reset();
   for(const k of ['read','rotate','upload'])at(k).disabled=true;
   status.textContent='正在本機辨識，請稍候。';
   try{
     const tmp=root.document.createElement('canvas');
     if(file)await renderFile(file,tmp);
     else{
       tmp.width=cv.height;tmp.height=cv.width;
       const g=tmp.getContext('2d');g.translate(tmp.width,0);g.rotate(Math.PI/2);g.drawImage(cv,0,0);
     }
     if(next!==serial||!d.open)return;
     cv.width=tmp.width;cv.height=tmp.height;
     cv.getContext('2d',{willReadFrequently:true}).drawImage(tmp,0,0);
     at('picture').hidden=false;
     await new Promise(resolve=>root.setTimeout(resolve,40));
     if(next!==serial||!d.open)return;
     const text=await readImage(cv);
     if(next!==serial||!d.open)return;
     raw.value=text.slice(0,32000);apply()
   }catch(e){
     if(next!==serial)return;
     if(file&&at('picture').hidden)at('file').value='';
     status.textContent='無法完整辨識圖片。請使用清晰的 JPG、PNG 或 WebP（12 MB 以下），或改貼文字。'
   }finally{
     if(next===serial){
       for(const k of ['read','rotate','upload'])at(k).disabled=false;
       reading=false;refresh()
     }
   }
 }
 const where=e=>{
   const r=cv.getBoundingClientRect();
   return {x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))}
 };
 cv.onpointerdown=e=>{
   if(reading||drag||e.button>0)return;
   e.preventDefault();cv.setPointerCapture(e.pointerId);drag={...where(e),pointerId:e.pointerId};box.hidden=true
 };
 function region(e){
   const p=where(e);
   return [Math.min(p.x,drag.x),Math.min(p.y,drag.y),Math.abs(p.x-drag.x),Math.abs(p.y-drag.y)]
 }
 cv.onpointermove=e=>{
   if(!drag||drag.pointerId!==e.pointerId)return;
   const area=region(e);
   ['left','top','width','height'].forEach((k,i)=>box.style[k]=area[i]*100+'%');box.hidden=false
 };
 cv.onpointercancel=()=>{drag=null;box.hidden=true};
 cv.onpointerup=e=>{
   if(!drag||drag.pointerId!==e.pointerId)return;
   const [x,y,w,h]=region(e).map((v,i)=>Math.round(v*(i%2?cv.height:cv.width)));
   drag=null;
   if(w<5||h<6)return;
   try{
     const tmp=root.document.createElement('canvas');tmp.width=w;tmp.height=h;
     tmp.getContext('2d',{willReadFrequently:true}).drawImage(cv,x,y,w,h,0,0,w,h);
     const text=readCanvas(tmp,true),n=asNumber(text);
     if(!Number.isFinite(n))throw Error();
     const key=at('target').value;
     field(key).value=n;refresh();status.textContent='已將 '+fmt(n)+' 帶入「'+title(key)+'」，請確認數字與小數點。'
   }catch{status.textContent='無法讀取這個金額。請框住單一金額並留白，或手動輸入。'}
 };
 form.oninput=e=>{
   if(e.target===raw)dirty=!!raw.value.trim();
   if(e.target!==at('target'))refresh(e.target===ack)
 };
 form.onchange=e=>{if(e.target!==at('target'))refresh(e.target===ack)};
 at('upload').onclick=()=>at('file').click();
 at('file').onchange=e=>{const file=e.target.files?.[0];if(file){remove();detect(file)}};
 raw.onpaste=e=>{const img=e.clipboardData?.files?.[0];if(img?.type?.startsWith('image/')){e.preventDefault();remove();detect(img)}};
 at('rotate').onclick=()=>detect();
 at('clear').onclick=at('remove').onclick=()=>remove();
 at('cancel').onclick=()=>d.close();
 at('read').onclick=apply;
 form.onsubmit=e=>{
   e.preventDefault();e.stopPropagation();
   if(commit.disabled||busy||reading||dirty)return;
   busy=true;commit.disabled=true;
   try{
     const r=save(api,readFields(),ack.checked);
     d.close();api.toast('已新增 '+r.year+' 年 '+r.month+' 月薪資，請至薪資紀錄核對。')
   }catch(err){busy=false;refresh();error.textContent=err.message;error.hidden=false}
 };
 d.addEventListener('close',()=>{serial++;cv.width=cv.height=1;raw.value='';form.reset()},{once:true});
 reset();return d
}
root.SM8OCR=Object.freeze({open,parse,build,save,readCanvas,readImage});
})(window);
