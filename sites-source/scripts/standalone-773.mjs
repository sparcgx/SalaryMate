import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
export const version='7.7.3';
const win='https://github.com/sparcgx/SalaryMate/releases/download/v7.7.3-desktop.1/SalaryMate_v7.7.3_win_x64.exe';
export const hash=s=>"'sha256-"+createHash('sha256').update(s.replace(/\r\n?/g,'\n')).digest('base64')+"'";
export async function entry({classic,bridge}={}) {
  let html=await readFile(new URL('../releases/web/v7.7.3/SalaryMate.html',import.meta.url),'utf8');
  const hashes=new Set();
  const inline=s=>[...s.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m=>!/(?:type=|src=)/i.test(m[1]));
  html=html.replace(/(<script type="application\/json" id="smx-ui-v([567])">)(.*?)<\/script>/gs,(_,open,id,body)=>{
    let view=classic && id==='5'?classic:JSON.parse(body);
    view=view.replaceAll('https://github.com/sparcgx/SalaryMate/releases/download/v7.6.1-desktop.5/SalaryMate_v7.6.1_win_x64.exe',win);
    const prior=classic && id==='5'?classic:JSON.parse(body);
    const original=inline(prior);
    inline(view).forEach((m,i)=>{const digest=hash(m[2]); hashes.add(digest); if(original[i]) view=view.replaceAll(hash(original[i][2]),digest);});
    return open+JSON.stringify(view).replaceAll('</','<\\/')+'</script>';
  });
  html=html.replace("href: DESKTOP_BASE + 'win_x64.exe'","href: '"+win+"'");
  const shell=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
  hashes.add(hash(shell));
  const chooser=shell.match(/'<script>([^'\n]+)<\\\/script>'/)[1]; hashes.add(hash(chooser));
  const header=bridge?'<script src="./web-bridge.js"></script>':'<meta name="salarymate-build" content="7.7.3"><link rel="manifest" href="./manifest.webmanifest"><script defer src="./pwa-773.js"></script>';
  html=html.replace('<meta charset="utf-8">',m=>m+'\n'+header);
  return {html,hashes:[...hashes]};
}
