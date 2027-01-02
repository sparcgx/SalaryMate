import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import releaseGzip from './v874/release-gzip.cjs';
import {Script} from 'node:vm';
import {createHash} from 'node:crypto';
export const version='8.7.4';
const releasePath='download/v8.7.4-desktop.1/SalaryMate_v8.7.4_';
export const hash=s=>"'sha256-"+createHash('sha256').update(s.replace(/\r\n?/g,'\n')).digest('base64')+"'";
export async function entry({classic,bridge,offline,adaptShell}={}) {
  let html=await readFile(new URL('../releases/web/v8.7.4/SalaryMate.html',import.meta.url),'utf8');
  const hashes=new Set(), rendered=[];
  const inline=s=>[...s.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m=>!/(?:type=|src=)/i.test(m[1]));
  html=html.replace(/(<script type="application\/json" id="smx-ui-v([567])">)(.*?)<\/script>/gs,(_,open,id,body)=>{
    rendered.push(id);
    let view=classic && id==='5'?classic:JSON.parse(body);
    if(bridge && classic && id==='5'){
      // Apply the embedded theme styles after the classic native stylesheets.
      const source=JSON.parse(body);
      const start=source.indexOf("html[data-sm-gradient] body{");
      const end=source.indexOf('<style id="smx-responsive">',start);
      if(start<0 || end<=start || !source.slice(start,end).includes('v775-dark')) throw Error('Missing theme styles');
      // The native classic sidebar still occupies space on narrow tablets.
      // Keep the action group intact and put the company/year on a second row.
      const tablet=`<style>@media screen and (min-width:721px) and (max-width:970px){
        body .topbar .topbar-inner{display:grid;grid-template-columns:minmax(0,1fr);gap:9px;width:100%}
        body .topbar .top-actions{grid-column:1;grid-row:1;justify-self:end;max-width:100%;flex-wrap:wrap}
        body .topbar .workspace-context{grid-column:1;grid-row:2;width:100%;min-width:0;display:flex}
        body .workspace-context .company-picker{flex:1 1 0;min-width:0}
        body .company-picker .company-picker-trigger{min-width:0;width:100%;max-width:100%}
        body .workspace-context #yearFilter{flex:none}
      }</style>`;
      view=view.replace('</head>',()=>'<style>'+source.slice(start,end)+tablet+'</head>');
      // The desktop adapter supplies current links. Never rewrite historical URLs.
      for(const suffix of ['win_x64.exe','mac_arm64.dmg']){
        if(!view.includes(releasePath+suffix)) throw Error('Missing desktop link: '+suffix);
      }
    }
    if(bridge && id!=='5'){
      if (!view.includes('</head>')) throw Error('Missing desktop script entry');
      view=view.replace('</head>','<script src="./desktop-updates.js"></script></head>');
      const marker="const answer = window.prompt(";
      const pos=view.indexOf(marker), listener=view.lastIndexOf("document.addEventListener('click', (e) => {",pos);
      if(pos<0 || listener<0) throw Error('Missing legacy deduction form');
      const ask=`async function askLegacyDeduction(message) {
        const dialog=document.createElement('dialog'), form=document.createElement('form');
        form.method='dialog';
        const label=document.createElement('label'), input=document.createElement('input');
        label.textContent=message; input.type='number'; input.min='0'; input.step='any';
        const cancel=document.createElement('button'), ok=document.createElement('button');
        cancel.type='button'; cancel.textContent='略過'; ok.textContent='確認';
        cancel.onclick=()=>dialog.close('cancel');
        form.addEventListener('submit',e=>{e.preventDefault();dialog.close('ok');});
        label.append(input);form.append(label,cancel,ok);dialog.append(form);document.body.append(dialog);
        const result=new Promise(resolve=>dialog.addEventListener('close',()=>{resolve(dialog.returnValue==='ok'?input.value:null);dialog.remove();},{once:true}));
        dialog.showModal();input.focus();return result;
      }
      `;
      view=view.slice(0,listener)+ask+view.slice(listener).replace("document.addEventListener('click', (e) => {","document.addEventListener('click', async (e) => {").replace(marker,"const answer = await askLegacyDeduction(");
    }
    const prior=classic && id==='5'?classic:JSON.parse(body);
    const original=inline(prior);
    inline(view).forEach((m,i)=>{
      new Script(m[2],{filename:'interface-'+id+'-'+i+'.js'});
      const digest=hash(m[2]);
      hashes.add(digest);
      if(original[i]) view=view.replaceAll(hash(original[i][2]),digest);
    });
    return open+JSON.stringify(view).replaceAll('</','<\\/')+'</script>';
  });
  if(bridge && classic && adaptShell) html=adaptShell(html);
  const shell=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
  if(rendered.sort().join('')!=='567') throw Error('Incomplete SalaryMate interfaces');
  new Script(shell,{filename:'smx-shell.js'});
  hashes.add(hash(shell));
  const chooser=shell.match(/'<script>([^'\n]+)<\\\/script>'/)[1]; hashes.add(hash(chooser));
  const header=bridge?'<script src="./web-bridge.js"></script>':`<meta name="salarymate-build" content="${version}"><link rel="manifest" href="./manifest.webmanifest"><script defer src="./pwa-${version.replaceAll('.','')}.js"></script>`;
  if(!offline) html=html.replace('<meta charset="utf-8">',m=>m+'\n'+header);
  return {html,hashes:[...hashes]};
}

// A copy of the live Electron document would point to native-only scripts.
// Resolve the verified offline build on demand, using the existing save dialog.
function installDesktopDownload(fileName,expected,size){
  let saving=false;
  const notify=(zh,en)=>{
    const message=/^en\b/i.test(document.documentElement.lang)?en:zh;
    if(window.SM79api?.toast) window.SM79api.toast(message);
    else window.alert(message);
  };
  document.addEventListener('click',async event=>{
    const button=event.target.closest?.('[data-action="download-self-html"],[data-ss="download-self"]');
    if(!button)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if(saving)return;
    saving=true;
    button.disabled=true;
    button.setAttribute('aria-busy','true');
    try{
      const response=await fetch('./offline.gz',{cache:'no-store'});
      if(!response.ok)throw Error('Missing offline build');
      const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
      const data=new Uint8Array(await new Response(stream).arrayBuffer());
      if(data.byteLength!==size)throw Error('Offline size mismatch');
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
      if(Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')!==expected)throw Error('Offline digest mismatch');
      const saved=await window.SalaryMateDesktop.saveDocument({fileName,encoding:'bytes',mimeType:'text/html',data});
      if(!saved?.verified||saved.size!==size||saved.sha256!==expected)throw Error('Saved file mismatch');
      notify('已儲存並驗證單一網頁版。','Offline HTML saved and verified.');
    }catch(error){
      if(error?.code!=='SAVE_CANCELLED'){
        notify('無法儲存或驗證單一網頁版，請重試或至 GitHub 發行頁下載。','Could not save or verify the offline HTML. Retry or download it from GitHub Releases.');
      }
    }finally{
      saving=false;
      button.disabled=false;
      button.removeAttribute('aria-busy');
    }
  },true);
}
export async function writeDesktopBridge(stage,bridgeUrl){
  const file='SalaryMate_v'+version+'_offline.html';
  const raw=await readFile(new URL('../releases/web/v'+version+'/'+file,import.meta.url));
  const args=[file,createHash('sha256').update(raw).digest('hex'),raw.length];
  const bridge=await readFile(new URL('./v872/desktop-bridge.js',import.meta.url),'utf8')+'\n;('+installDesktopDownload.toString()+')(...'+JSON.stringify(args)+');\n';
  new Script(bridge,{filename:'web-bridge.js'});
  await writeFile(join(stage,'offline.gz'),releaseGzip(gzipSync(raw,{level:9})));
  await writeFile(join(stage,'web-bridge.js'),bridge);
}
