import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {Script} from 'node:vm';
import {createHash} from 'node:crypto';
export const version='7.12.0';
const oldPath='download/v7.9.0-desktop.1/SalaryMate_v7.9.0_';
const releasePath='download/v7.12.0-desktop.1/SalaryMate_v7.12.0_';
export const hash=s=>"'sha256-"+createHash('sha256').update(s.replace(/\r\n?/g,'\n')).digest('base64')+"'";
export async function entry({classic,bridge,offline,adaptShell}={}) {
  let html=await readFile(new URL('../releases/web/v7.12.0/SalaryMate.html',import.meta.url),'utf8');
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
      view=view.replace('</head>',()=>'<style>'+source.slice(start,end)+'</head>');
    }
    view=view.replaceAll(oldPath,releasePath).replaceAll('tag/v5.3.2-desktop.1','tag/v7.12.0-desktop.1');
    if(bridge && id!=='5'){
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
    view=view.replaceAll(releasePath+'mac_arm64.dmg','tag/v7.12.0-desktop.1');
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
  html=html.replaceAll(oldPath,releasePath).replaceAll('tag/v5.3.2-desktop.1','tag/v7.12.0-desktop.1');
  if(bridge && classic && adaptShell) html=adaptShell(html);
  const shell=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
  if(rendered.sort().join('')!=='567') throw Error('Incomplete SalaryMate interfaces');
  new Script(shell,{filename:'smx-shell.js'});
  hashes.add(hash(shell));
  const chooser=shell.match(/'<script>([^'\n]+)<\\\/script>'/)[1]; hashes.add(hash(chooser));
  const header=bridge?'<script src="./web-bridge.js"></script>':'<meta name="salarymate-build" content="7.12.0"><link rel="manifest" href="./manifest.webmanifest"><script defer src="./pwa-7120.js"></script>';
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
  const bridge=await readFile(bridgeUrl,'utf8')+'\n;('+installDesktopDownload.toString()+')(...'+JSON.stringify(args)+');\n';
  new Script(bridge,{filename:'web-bridge.js'});
  await writeFile(join(stage,'offline.gz'),gzipSync(raw,{level:9}));
  await writeFile(join(stage,'web-bridge.js'),bridge);
}
