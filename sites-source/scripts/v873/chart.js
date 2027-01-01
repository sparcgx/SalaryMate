// A native SVG plot sized to its container. Pointer/keyboard tracking only
// changes the cursor and readout, never the outer view or the indicator series.
function chartData(r){
  const rows=r.bars.slice(-state.range);
  let peak=null;
  return rows.map((b,i)=>{
    if(!i||b.breakBefore)peak=b.close;
    peak=Math.max(peak,b.close);
    return {...b,dd:100*(b.close/peak-1)};
  });
}
function chartBlock(r,a){
  if(!r?.bars.length||!r.unadjusted)return '';
  const rows=chartData(r), first=rows[0], end=rows.at(-1), dd=state.mode==='drawdown';
  const warning=rows.some((b,i)=>i&&b.breakBefore);
  const notes=r.events.filter(e=>e.date>=first.date).map(e=>e.date+' '+e.kind);
  const ranges=[20,60,120].map(n=>button('range',n+' 日',n,n===state.range)).join('');
  const lines=dd?'<span class="sm873-mark sm873-dd">距區間高點</span>':
    '<span class="sm873-mark">收盤</span>'+[20,60].map(n=>
      `<button type="button" class="sm873-mark sm873-m${n}" aria-pressed="${state.ma[n]}" data-sm873="line" data-val="${n}">${n} 日線</button>`).join('');
  const count=rows.length<state.range?'目前僅有 '+rows.length+' 筆':rows.length+' 筆';
  return `<div class="sm873-chart">
    <div class="sm873-row">
      <div class="sm873-tabs" role="group" aria-label="圖表內容">${button('mode','收盤價','price',!dd)}${button('mode','回落','drawdown',dd)}</div>
      <div class="sm873-tabs" role="group" aria-label="走勢期間">${ranges}</div>
    </div>
    <div class="sm873-lines" aria-label="圖例">${lines}${notes.length?'<span class="sm873-mark sm873-event">事件</span>':''}</div>
    <div class="sm873-plot" data-plot873 role="slider" tabindex="0" aria-label="${dd?'回落':'收盤價'}，按左右方向鍵逐日檢視" aria-valuemin="1" aria-valuemax="${rows.length}" aria-valuenow="${rows.length}"></div>
    <div class="sm873-read" data-read873>
      <strong data-day></strong><span>收盤 <b data-price></b></span>
      ${dd?'<span>回落 <b data-dd></b></span>':'<span>20 日線 <b data-avg20></b></span><span>60 日線 <b data-avg60></b></span>'}
      <span data-event></span>
    </div>
    <div class="sm873-caption"><span>${count} · ${esc(a.currency)} · ${first.date} 至 ${end.date}</span><span>滑動或按 ← → 查價</span></div>
    ${dd?'<p class="sm873-fine">以圖中截至當日的最高收盤計算，遇斷點重新起算。</p>':''}
    ${warning?'<p class="sm873-caution">缺價或大幅變動處不連線，均線與回落從該處重新計算。</p>':''}
    ${notes.length?`<details class="sm873-ev"><summary>查看 ${notes.length} 筆事件</summary><p>${esc(notes.join('、'))}。請核對公司公告，未還原價格可能受分割或除權息影響。</p></details>`:''}
  </div>`;
}
function attachPlot(el,r){
  const plot=el.querySelector('[data-plot873]');
  if(!plot||!r?.bars.length)return;
  const rows=chartData(r), n=rows.length, dd=state.mode==='drawdown';
  const event=new Map(r.events.map(e=>[e.date,e.kind]));
  const read=el.querySelector('[data-read873]');
  const fields=Object.fromEntries(['day','price','dd','avg20','avg60','event'].map(k=>[k,read.querySelector('[data-'+k+']')]));
  const series=dd?['dd']:['close',...state.ma[20]?['sma20']:[],...state.ma[60]?['sma60']:[]];
  const values=rows.flatMap(b=>series.map(k=>b[k])).filter(Number.isFinite);
  const min=Math.min(...values), max=Math.max(...values);
  const span=max-min||Math.max(Math.abs(max)*0.02,dd?1:1e-4);
  const lo=dd?min-span*0.075:Math.max(0,min-span*(min===max?0.5:0.1));
  const hi=dd?0:max+span*(min===max?0.5:0.1);
  const decimals=Math.min(8,Math.max(0,Math.ceil(-Math.log10((hi-lo)/5))+1));
  const round=x=>Math.round(x*10)/10;
  const yLabel=v=>(Math.abs(v)>1e7?v.toExponential(2):number(v,decimals))+(dd?'%':'');
  let index=rows.findIndex(b=>b.date===state.cursor);
  if(index===-1)index=n-1;
  let width=0,left=0,right=0,height=0,frame=0,line=null,dot=null;
  const x=i=>round(n>1?left+(right-left)*i/(n-1):(left+right)/2);
  const y=v=>round(14+(height-47)*(hi-v)/(hi-lo));
  function select(i){
    index=Math.max(0,Math.min(n-1,i));
    const b=rows[index],date=b.date;
    state.cursor=index===n-1?'':date;
    const px=x(index),py=y(b[series[0]]);
    line.setAttribute('x1',px);line.setAttribute('x2',px);
    dot.setAttribute('cx',px);dot.setAttribute('cy',py);
    fields.day.textContent=date;
    fields.price.textContent=number(b.close,6);
    if(dd)fields.dd.textContent=pct(b.dd,false);
    else{fields.avg20.textContent=number(b.sma20,4);fields.avg60.textContent=number(b.sma60,4);}
    fields.event.textContent=event.get(date)||(b.breakBefore?'分段起點':'');
    plot.setAttribute('aria-valuenow',index+1);
    plot.setAttribute('aria-valuetext',Array.from(read.children,c=>c.textContent).join(' '));
  }
  function draw(){
    const w=Math.round(plot.clientWidth);
    if(w===width||w<50||!plot.isConnected)return;
    width=w;height=w<430?194:234;
    const labels=Array.from({length:5},(_,i)=>hi-(hi-lo)*i/4);
    left=Math.min(w*0.4,Math.max(38,...labels.map(v=>yLabel(v).length*7+11)));
    right=w-10;
    const dashes=labels.map(v=>`<path class="sm873-gridline" d="M${left},${y(v)}H${right}"/><text x="${left-8}" y="${y(v)+4}" text-anchor="end">${esc(yLabel(v))}</text>`).join('');
    const count=Math.min(n,Math.max(2,Math.floor((right-left)/72)+1));
    const dates=Array.from({length:count},(_,tick)=>{
      const i=count===1?0:Math.round((n-1)*tick/(count-1));
      const side=count===1?'middle':!tick?'start':tick===count-1?'end':'middle';
      return `<text x="${x(i)}" y="${height-8}" text-anchor="${side}">${rows[i].date.slice(5).replace('-','/')}</text>`;
    }).join('');
    const lines=series.slice().reverse().map(k=>{
      let path='',area='',begin=-1,isolated='';
      const end=i=>{
        if(begin===-1)return;
        if(begin===i)isolated+=`<circle class="sm873-single" cx="${x(i)}" cy="${y(rows[i][k])}" r="2.6"/>`;
        area+='L'+x(i)+','+(dd?14:height-33)+'H'+x(begin)+'Z';
        begin=-1;
      };
      rows.forEach((b,i)=>{
        if(b.breakBefore||!Number.isFinite(b[k]))end(i-1);
        if(!Number.isFinite(b[k]))return;
        const cmd=(begin===-1?'M':'L')+x(i)+','+y(b[k]);
        if(begin===-1)begin=i;
        path+=cmd;area+=cmd;
      });
      end(n-1);
      return `<g class="sm873-${k}">${k===series[0]?`<path d="${area}" fill="url(#sm873wash)"/>`:''}<path class="sm873-curve" d="${path}"/>${isolated}</g>`;
    }).join('');
    const events=rows.map((b,i)=>!event.has(b.date)?'':
      `<circle class="sm873-marker" cx="${x(i)}" cy="${y(b[series[0]])}" r="4"><title>${b.date} ${esc(event.get(b.date))}</title></circle>`).join('');
    plot.innerHTML=`<svg aria-hidden="true" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
      <defs><linearGradient id="sm873wash" x1="0" x2="0" y1="${dd?1:0}" y2="${dd?0:1}"><stop stop-color="currentColor" stop-opacity=".19"/><stop offset="1" stop-color="currentColor" stop-opacity=".015"/></linearGradient></defs>
      ${dashes}${dates}${lines}${events}<line class="sm873-cursor" y1="8" y2="${height-31}"/><circle class="sm873-dot" r="4.5"/>
    </svg>`;
    plot.classList.toggle('sm873-below',dd);
    line=plot.querySelector('line');dot=plot.querySelector('.sm873-dot');
    select(index);
  }
  draw();
  const pointer=e=>{
    if(!line)return;
    const box=plot.getBoundingClientRect(), offset=(e.clientX-box.left)*width/box.width;
    const i=Math.round((offset-left)*(n-1)/(right-left));
    if(i!==index)select(i);
  };
  plot.onpointerdown=pointer;
  plot.onpointermove=e=>{if(e.pointerType==='mouse'||e.buttons)pointer(e)};
  plot.onkeydown=e=>{
    const next={ArrowRight:index+1,ArrowUp:index+1,ArrowLeft:index-1,ArrowDown:index-1,Home:0,End:n-1,PageUp:index+5,PageDown:index-5}[e.key];
    if(typeof next==='number'&&line){e.preventDefault();e.stopPropagation();select(next);}
  };
  const resized=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(draw)};
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(resized):null;
  if(observer)observer.observe(plot);else root.addEventListener('resize',resized);
  return ()=>{observer?.disconnect();root.removeEventListener('resize',resized);cancelAnimationFrame(frame)};
}
