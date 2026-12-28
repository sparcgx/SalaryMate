// node test-ocr.mjs [path/to/SalaryMate.html]. Local tests only, all slips are synthetic.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {webcrypto} from 'node:crypto';
import {runInNewContext} from 'node:vm';
const read=f=>readFileSync(f,'utf8').replace(/\r\n?/g,'\n');
const html=read(process.argv[2]||new URL('../../releases/web/v8.0.0/SalaryMate.html',import.meta.url));
const module=read(new URL('./ocr.js',import.meta.url));
if(html.includes('root.SM8OCR='))assert(html.includes(module.trim()),'shipped recognizer differs from test target');
const clone=o=>JSON.parse(JSON.stringify(o)),window={crypto:webcrypto};
runInNewContext(module,{window});
const {parse,build,save,readCanvas,readImage}=window.SM8OCR;
function engine(v){
 const view=JSON.parse(html.match(new RegExp('id="smx-ui-v'+v+'">([\\s\\S]*?)</script>'))[1]);
 if(v===5){
   const lines=['numberValue','customTotal','gross','deductions','pension','mainNet'].map(k=>view.match(new RegExp('const '+k+' = \\([^)]*\\) => [^\\n]+;'))[0]);
   return runInNewContext(lines.join('\n')+'\nmainNet')
 }
 const src=view.match(/function calcRecordGross\(r\)[\s\S]*?function calcRecordNet\(r\) \{[\s\S]*?\n\s*\}/)[0];
 const numeric=view.match(/const num = \(v\) => .+;/)[0];
 return runInNewContext(numeric+'\n'+src+'\ncalcRecordNet')
}
const company={id:'employer-one',name:'甲公司',employmentMode:'monthly'};
function context(v=7){
 const s={companies:[{...company},{id:'b',name:'乙公司'}],records:[],sm79:{locks:[]}};
 return {state:()=>s,net:engine(v),view:v,company:()=>s.companies[0],locked:()=>false,commit:fn=>fn(s)!==false}
}
const statement='薪資月份 民國 115 年 12 月　發薪日 116/1/5\n本薪 NT$45,000　伙食津貼 3,000\n全勤獎金 1,000 夜班津貼 700 其他加給 1,000\n勞保費 (1,200) 健保費 -700 勞退自提 1,000\n應發合計 50,700 扣款合計 2,900 實領金額 47,800';
const input=()=>({companyId:company.id,...parse(statement).values});
test('ROC year and next-year payment, spaced labels, decimals and duplicate categories',()=>{
 assert.deepEqual(clone(parse(statement).values),{year:2026,month:12,payDate:'2027-01-05',baseSalary:45000,mealAllowance:3000,attendanceBonus:1000,nightAllowance:700,extra:1000,laborIns:1200,healthIns:700,pensionSelf:1000,gross:50700,deducted:2900,actual:47800});
 const mixed=parse('薪資年月：2026-04\n發薪日2026/02/29\n底 薪：４５，０００.９５元\n加班費100\n加班費200\n伙食費99,9\n實發金額 -20');
 assert.equal(mixed.values.year,2026);assert.equal(mixed.values.month,4);
 assert.equal(mixed.values.baseSalary,45000.95);
 for(const key of ['overtime','payDate','mealAllowance','actual'])assert(!Object.hasOwn(mixed.values,key));
 assert(mixed.warnings.length>=4);
 assert(!parse('薪資期間 2026/12/16 至 2027/01/15').values.month);
 assert(!parse('實領 123?45').values.actual);
 assert(!parse('加班費 8時').values.overtime);
 assert.equal(parse('時薪 179.167').values.baseHourlyRate,179.167);
 assert.deepEqual(clone(parse('Pay period 2027-01\nBase salary 1200\nIncome tax 100\nNet pay 1100').values),{year:2027,month:1,baseSalary:1200,taxWithheld:100,actual:1100});
});
for(const v of [5,6,7])test('SalaryMate v'+v+' native net matches the confirmed draft, without sharing raw OCR',()=>{
 const a=context(v),s=a.state(),data=input(),before=clone(s);
 const r=build(a,data);assert.deepEqual(s,before);assert.equal(a.net(r),47800);
 if(v===5){assert.equal(r.customEarnings[1].sourceKey,'smx-attendance');assert.equal(r.customEarnings[2].sourceKey,'smx-night')}
 assert.throws(()=>save(a,data,false),/先核對/);assert.equal(s.records.length,0);
 const stored=save(a,{...data,raw:'secret text',image:'image pixels'},true);
 assert.equal(stored.reconciliation,null);assert.equal(s.records.length,1);
 assert(!JSON.stringify(s).includes('secret text')&&!JSON.stringify(s).includes('image pixels'));
 assert.throws(()=>save(a,data,true),/已有薪資單/);assert.equal(s.records.length,1);
 const b=context(v);b.state().records.push({...stored,companyId:'b'});save(b,data,true);assert.equal(b.state().records.length,2)
});
test('Company, locks, period, gross, deductions, net and malformed amount are enforced',()=>{
 const a=context();
 for(const bad of [{companyId:'b'},{year:'2039'},{month:'0'},{payDate:'2027-02-30'},{actual:''},{gross:'1'},{deducted:'3'},{actual:999},{laborIns:-50},{positionAllowance:'5.333'},{taxWithheld:'1e4'}])assert.throws(()=>save(a,{...input(),...bad},true));
 assert.throws(()=>save({...a,locked:()=>true},input(),true),/鎖定/);
 assert.throws(()=>save({...a,commit:()=>false},input(),true),/未儲存/);
 assert.throws(()=>save({...a,net:()=>1},input(),true),/計算結果/);
 assert.equal(a.state().records.length,0);
 a.state().companies[0].employmentMode='dispatch_hourly';
 assert.throws(()=>save(a,input(),true),/時薪/);
 assert.throws(()=>save(a,{...input(),regularHours:'140',baseHourlyRate:'200'},true),/本薪/);
 const r=save(a,{...input(),regularHours:'150',baseHourlyRate:'300'},true);
 assert.equal(r.baseSalary,45000);assert.equal(r.employmentMode,'dispatch_hourly')
});
// A binary, hand-composed 26 px synthetic slip and an independent 40 px atlas.
// Rendering these fixtures in advance keeps CI independent of system CJK fonts.
const decode=s=>inflateSync(Buffer.from(s,'base64'));

const atlas='0123456789$/本薪勞保費實領金額,',bits=decode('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');
const scan=decode('eNrtndu22yAMRJn//+l2raYJSCPZbcTlJDMvPY6bGG8jEELg1iRJkiRJkiRJkiRJkuYJSD+kp8VKrP6VFZ7q/xax+6w2FxGmbP4/IDwsLP75NogrVubD8fD9hw2qsK4dwyqudj3Q7tCcnMtquw3+vnjK6kWFHJqT75fDGbtpsLY3qBes2siqDazaOlZH9D2mykSs4A/NyffLYX4I/rFs7gNvsbJFHli1Klbmh7qLnMBqaIp8mwALB8PNVbF6lsO6J8+ubzur4ZFRl2ENq86inXNyiDNq2yBiiqtYsYbpMFbsRq1bPp8VRlZgzqepdLvGX7tZBS6cqVdtMys+eucH0/pBN26AbUDPZcXBTfOv8Met6ovS/xy8q3VQLCRiNcdvt9EpdMb9qE/HOVnR4fTxIOKYzF9WOI0VHA0siTNksb4HyuNYWV8UpomdFb/6kaweN876pz1xUTQ7wjk32L66ZHzsPo4pjmXVpEOrlVB9ByshkCRJkiRJkiRJkiTpJ4pMCPozwbe+KHjUzUC8/uxnQticb5Zi+umw0GX2NTtnGBIBvq12PQA9Zm1Mch853MeKVV6k01oT6ruFYwyUsFpvg+EyiWS6dELJbENkHiRntdr6gmUSQ31L5+jLqnZ3VbcSgLLa0lL5ekWZ0dyPqufVdXjjRSJW2NMRhtegaUOF2f+8rRou/fo3yRNbOH9/mxU7LGsHWB3JWSF4igew4oczWZklJ7j6UtvNKs2tLb6+dxUiVkka/hZWWM2KNuHt5jhxN6t2BKvA1rYMB4OrYBUr1viEo8FwYehOVnCLv3axOt4GCZNZ/WByyWGl0Bh/OMgGSXFn+VfxJUfXySyYO6ZexV1Svd/ue30/HvQxwFNY5SOJOV4yb6SGAJXFuNMGwdfyzo8ztNC6hmWzvrWf1h7kHdAw4B+f1Zr4VRz4M6zgvrSkWvmxKmM1OS5KHEzDagwVUTzr5ya2xPdN7CCqYg358G81LKUen12thOrjWQmBJEmSJEmSJEmSJEkfoouJyuhLJDX4S2GlmX1B5NhvYYePIZQknuVZkI3uHfvB7xK4YpXsdQ+2062dsKsubPiY2MfF+19lOQLDqgmWiO/skKZClD7X8ZnwB88PK94L4OrWmPMRmBPA5p2HLdjKTRAumxy8de0LVrxfX5B8Te46sE46x1jeXNkN5lfvAwlkiciuiD0FahyNfn8VK2r/de8FsO3wkF9hb7u9Mi/8/q123Uk1K/J6gpusCt8LYFi9LDNg1dD8/q1+iU6xDYLtxY/4Rua8F+A6kyo86/eOHBZClW/piTStItgwvPa9ALcdC1wvh3a+VeVOscYfoNemacmYU6/cesoTWOE2K98w1bIK6lDI6mJYNKEfZD0+aHsFzLTBgBV3VnNW3WrE0vbq1hKEyFFdYIOdo3rXBjsLqK1Xd/a6R5DfXtwPprdPLxR2z3N80XuseD9Q7F/hIkIVrj8hq3zn+e3t6t0cEavCniaqV/0m9/dZNe+tlrMC9bD8SKx2PJjaYHqf7P1D481MYxW8FwDB4KYyzhDbIIDEa27NbqlCVg5UR7AaeQousjEpfsVDP1fdcIsDgEO9qk7mvvNegHlx0Zbs+9GCZYtJ3HkMtxd0PP8f3Z0Vb09C1mS1zh1WWPpWWiUmH1athOrbWAmBJEmSJEmSJEmSVK5fzcYNCQ==');
function pixels(pic){
 const data=new Uint8ClampedArray(4*pic.length);data.fill(255);
 pic.forEach((bit,i)=>{if(bit)data.fill(0,4*i,4*i+3)});
 return {data}
}
const fakeCtx={fillRect(){},fillText(label){this.label=label},getImageData(){
 const offset=atlas.indexOf(this.label)*4096;
 return offset<0?pixels(new Uint8Array(4096)):pixels(bits.subarray(offset,offset+4096))
}};
const cv={width:300,height:135,getContext:()=>({getImageData:()=>pixels(scan)})};
test('Image fallback reads printed Chinese fields and numbers from raster pixels without TextDetector',async()=>{
 window.document={createElement:()=>({getContext:()=>fakeCtx})};
 const text=readCanvas(cv);
 assert.deepEqual(clone(parse(text).values),{baseSalary:45000,laborIns:1200,actual:43800},text);
 assert.equal(await readImage(cv),text)
});
test('Platform detector groups fragmented words by row position',async()=>{
 window.TextDetector=class{async detect(){return [['45,000',120,2],['本薪',5,4],['實領',5,50],['42,000',121,52]].map(([rawValue,x,y])=>({rawValue,boundingBox:{x,y,height:20}}))}};
 const text=await readImage(cv);
 assert.deepEqual(clone(parse(text).values),{baseSalary:45000,actual:42000})
});
