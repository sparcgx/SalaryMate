import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
export const version='7.9.0';
const oldPath='download/v7.7.8-desktop.1/SalaryMate_v7.7.8_';
const releasePath='download/v7.9.0-desktop.1/SalaryMate_v7.9.0_';
export const hash=s=>"'sha256-"+createHash('sha256').update(s.replace(/\r\n?/g,'\n')).digest('base64')+"'";
export async function entry({classic,bridge,offline,adaptShell}={}) {
  let html=await readFile(new URL('../releases/web/v7.9.0/SalaryMate.html',import.meta.url),'utf8');
  const hashes=new Set();
  const inline=s=>[...s.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m=>!/(?:type=|src=)/i.test(m[1]));
  html=html.replace(/(<script type="application\/json" id="smx-ui-v([567])">)(.*?)<\/script>/gs,(_,open,id,body)=>{
    let view=classic && id==='5'?classic:JSON.parse(body);
    if(bridge && classic && id==='5'){
      // Apply the embedded theme styles after the classic native stylesheets.
      const source=JSON.parse(body);
      const start=source.indexOf("html[data-sm-gradient] body{");
      const end=source.indexOf('<style id="smx-responsive">',start);
      if(start<0 || end<=start || !source.slice(start,end).includes('v775-dark')) throw Error('Missing theme styles');
      view=view.replace('</head>',()=>'<style>'+source.slice(start,end)+'</head>');
    }
    view=view.replaceAll(oldPath,releasePath).replaceAll('tag/v5.3.2-desktop.1','tag/v7.9.0-desktop.1');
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
    view=view.replaceAll(releasePath+'mac_arm64.dmg','tag/v7.9.0-desktop.1');
    const prior=classic && id==='5'?classic:JSON.parse(body);
    const original=inline(prior);
    inline(view).forEach((m,i)=>{const digest=hash(m[2]); hashes.add(digest); if(original[i]) view=view.replaceAll(hash(original[i][2]),digest);});
    return open+JSON.stringify(view).replaceAll('</','<\\/')+'</script>';
  });
  html=html.replaceAll(oldPath,releasePath).replaceAll('tag/v5.3.2-desktop.1','tag/v7.9.0-desktop.1');
  if(bridge && classic && adaptShell) html=adaptShell(html);
  const shell=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
  hashes.add(hash(shell));
  const chooser=shell.match(/'<script>([^'\n]+)<\\\/script>'/)[1]; hashes.add(hash(chooser));
  const header=bridge?'<script src="./web-bridge.js"></script>':'<meta name="salarymate-build" content="7.9.0"><link rel="manifest" href="./manifest.webmanifest"><script defer src="./pwa-790.js"></script>';
  if(!offline) html=html.replace('<meta charset="utf-8">',m=>m+'\n'+header);
  return {html,hashes:[...hashes]};
}
