// One palette per scene. Angles and focal points also drive the page wash.
export const scenes={
 horizon:['80c8f7 aacfea ffdab0 ff9275 466ab0',155,27,40,'晨曦山嵐'],
 aurora:['112256 41338d 9b63ef 15cebc 99ffd0',132,68,23,'極夜光幕'],
 blossom:['ff829d ffc3b1 fff1c6 f8afbd bc79a9',46,64,48,'櫻花綻放'],
 opal:['ffa996 ffd893 f79ed7 9981f5 6adefe',110,43,34,'稜鏡光譜'],
 citrus:['003977 007cba 07c4b2 cdf681 ffdf28',43,78,60,'青檸果園'],
 synthwave:['281278 7b32ff e323ba ff5069 ffcf62',175,51,51,'霓虹公路'],
 afterglow:['152b70 285794 8c85c7 ff875f fccb69',164,72,56,'港灣暮光'],
 ember:['270e39 722243 d0311b ff6518 ffcb66',36,36,77,'流火山脈'],
 supernova:['ffcf5c ff6329 e61357 592599 080f37',65,34,51,'星雲爆發'],
 riviera:['fff1c0 ffdf66 45eace 0397e7 0647c6',42,24,28,'帆影海岸'],
 sorbet:['b43776 fc767b ffba69 ff91c4 9c68f7',120,62,38,'莓果冰淇淋'],
 absinthe:['003e32 00805a 36caa2 b5e365 ffe5a2',25,60,26,'薄霧松林'],
 lagoon:['041344 063f94 006fbe 00cfe4 9affef',30,81,4,'深海光束'],
 sunset:['270842 642496 c43173 ff6c17 ffde40',156,71,60,'椰林落日'],
 ultraviolet:['160333 4a0892 8436fc bf48ef ff44bf',126,65,44,'日蝕星環'],
 reef:['005e90 00a8ae 37ded0 85dbf7 f3b5ff',137,35,14,'珊瑚花園']
};
const many=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const path=(d,f='#fff',o=1)=>`<path d="${d}" fill="${f}" opacity="${o}"/>`;
const line=(d,c='#fff',w=1,o=1)=>`<path d="${d}" fill="none" stroke="${c}" stroke-linecap="round" stroke-width="${w}" opacity="${o}"/>`;
const dot=(x,y,r,f='#fff',o=1)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" opacity="${o}"/>`;
const group=(x,y,s,t,r=0)=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${t}</g>`;
const shine='url(#g)',mist='url(#m)',sea='url(#s)';
const stars=many(30,i=>group(5+i*71%311,4+i*29%86,[.5,.7,1][i%3],i%5?dot(0,0,1.1,'#fff',.75):path('M0-5Q0 0 4 0Q0 0 0 5Q0 0-4 0Q0 0 0-5')));
const birds=group(155,38,1,line('M0 1q6-1 9 4q3-6 9-6m7-9q4 0 6 3q2-4 6-4m-24 27q4-2 6 1q1-3 5-4','#323560',1.6,.72));
const water=path('M0 78H320V115H0Z',sea,.78)+many(17,i=>line('M'+(i*71%304)+' '+(80+i*7%30)+'h'+(i*17%38+4),'#fff',1.3,.57));
const sun=(x,y,r,c='#fff7bc')=>dot(x,y,r*2.4,shine,.66)+dot(x,y,r,c);
const trees=(n,col,start=0,step=14)=>many(n,i=>group(start+i*step,113-i%3*3,(4+(i*7)%8)/10,path('M0-61l-8 19h4l-8 16h5l-10 21h14v9h6v-9h14L7-26h5L4-42h4Z',col)));
const skyline=col=>many(25,i=>path('M'+(i*14-8)+' 81v-'+(i*17%39+7)+'h'+(8+i%5)+'V81Z',col,i%2?.8:.6));
const fish=(x,y,s,c)=>group(x,y,s,path('M0 0Q15-14 29 0Q16 14 0 0L-9 7V-7Z',c)+dot(22,-1,1.4,'#0b455f'));
const flower=(x,y,s,r)=>group(x,y,s,many(5,i=>group(0,0,1,path('M0 0Q-17-14-4-20L0-16L4-20Q17-14 0 0','#fffbef',.92),i*72))+dot(0,0,8,shine)+dot(0,0,3,'#ff7977'),r);
const palm=(x,y,s,angle)=>group(x,y,s,path('M0 0Q0-30 10-60Q8-30 7 0Z','#251345')+many(7,i=>group(10,-58,1,path('M0 0Q12-27 42-8L30-9L26-6L25-11L15-7L14-10Z','#251345'),i*48)),angle);
const lemon=(x,y,s,angle)=>group(x,y,s,dot(0,0,34,'#ffc516')+dot(0,0,31,'#ffffd7')+many(8,i=>group(0,0,1,path('M2 3L25 12Q29 0 25-8L3-1Z',i%2?'#ffdc25':'#ffb812'),45*i)),angle);
function artwork(k,[a,b,c,d,e]){
 const bodies={
 horizon:sun(88,47,23)+birds+path('M0 84L49 55L68 64L116 46L137 58L153 51L206 70L264 37L320 68V120H0Z','#a86085',.48)+path('M0 55L74 85L158 62L224 86L320 43V118H0Z','#4f6496',.72)+path('M0 80Q68 96 121 91T237 83L320 70V110H0Z','#2a477c')+line('M0 80Q68 96 121 91T237 83L320 70','#ffebce',1.4),
 aurora:stars+many(8,i=>group(0,i*4,1,path('M-10-15Q55 77 151 4T332-9V0Q232-43 155 20T-10-15',i<5?e:b,.33)))+path('M0 92L74 55L99 78L164 42L252 77L320 51V112H0Z',a,.67)+trees(25,'#101e43'),
 blossom:path('M-6 0Q93 71 198 33Q138 60 70 42L90 71L60 40L-4 15M326 110Q269 62 236 51L313 91Z','#81375e')+[[12,13,1.4],[98,31,.93],[65,50,1.4],[123,46,.69],[173,37,.86],[211,25,.56],[257,70,1.1],[305,87,1.65],[231,94,.7]].map(([x,y,s])=>flower(x,y,s,x)).join('')+many(13,i=>group(i*61%313,10+i*23%98,.54,path('M0 0Q-10 4 0 15Q10 5 0 0','#fff1ef'),i*29)),
 opal:many(7,i=>group(53*i-28,0,1,path('M0 0L52 0L36 43Z',mist,.79)+path('M36 43L52 0L89 43Z','#fff',.25)+path('M36 43H89L43 110Z',i%2?e:d,.5)+path('M0 0L36 43L43 110Z',i%2?c:'#fff',.22)+line('M0 0L36 43H89M52 0L36 43L43 110','#fff',1,.65)))+stars,
 citrus:many(7,i=>group(8+i*55,i%2?103:12,1,path('M0 0Q42-29 89 0Q35 33 0 0',i%2?'#006659':'#04b484')+line('M2 0H78','#c6ff99',1,.7),i%2?-45:52))+lemon(72,69,1.4,17)+lemon(174,18,.86,8)+lemon(262,77,1.15,40)+stars,
 synthwave:stars+sun(160,50,37,'#ffdf80')+many(8,i=>line('M123 '+(39+i*6)+'h74',c,1+i*.5))+path('M0 22L51 55L68 41L143 76H178L226 44L251 63L320 28V115H0Z',a)+line('M0 22L51 55L68 41L143 76H178L226 44L251 63L320 28','#4ceaff',2)+many(15,i=>line('M160 74L'+(i*48-176)+' 114',c,1.2))+line('M0 76H320M0 80H320M0 86H320M0 95H320M0 108H320','#ff86ff',1.4),
 afterglow:sun(235,59,19)+skyline(a)+path('M92 80V38H96V22H100V14H103V22H107V38H112V80ZM124 80V33L146 24V80Z',a)+water+many(6,i=>line('M'+(207+i*3)+' '+(81+i*5)+'h'+(56-i*6),'#ffdb93',2,.94)),
 ember:path('M0 73L80 44L134 70L200 38L320 78V115H0Z',a,.7)+path('M0 79L76 94L160 38L182 42L263 93L320 58V117H0Z','#2e1230')+many(4,i=>line('M165 42Q119 70 177 72T130 94T88 120', [b,c,d,e][i],[26,17,9,3][i],.94))+dot(169,40,60,shine,.64)+many(29,i=>group(i*47%320,i*37%91,1,line('M0 0l2-4',i%2?e:d,1+i%3),12)),
 supernova:stars+many(13,i=>group(107,56,1,path('M0 0Q75-31 173 38Q88-45 0 0',i%2?b:'#ffefb0',.33),i*27))+dot(107,56,58,shine)+group(107,56,1,path('M0-56L3-4L110 0L3 3L0 56L-3 3L-100 0L-3-3Z'))+dot(107,56,8),
 riviera:sun(69,26,15)+path('M320 37L281 49L239 79H320Z','#136185')+path('M320 50L274 61L259 79H320Z','#117f87')+water+path('M-2 71Q105 74 135 96Q174 109 248 110H0Z','#ffebb0')+line('M-2 71Q105 74 135 96Q174 109 248 110','#fff',3)+path('M191 19V73H152ZM195 30L217 73H195Z')+path('M149 77H224L210 86H161Z','#144a79')+group(-45,2,.8,birds),
 sorbet:many(8,i=>dot(47*i,109,26+i*3%24,[c,d,e,b][i%4]))+path('M0 0H320V22Q303 30 288 23T255 44T217 45T184 17T120 30T93 42T65 22T21 46T0 33Z','#fff5cf')+many(32,i=>group(i*39%313+6,i*57%99+6,1,line('M0 0h7',[a,b,'#fff',e][i%4],3),i*49))+dot(162,62,15,'#cd165a')+line('M163 54q0-20 16-25','#136447',3)+dot(157,57,3),
 absinthe:sun(205,31,17)+path('M0 56Q50 28 119 60T287 38L320 27V115H0Z',b,.56)+path('M0 37Q82 91 149 66T320 63V113H0Z',a,.5)+trees(30,'#075244',0,12)+trees(6,'#022f35',-6,16)+trees(7,'#063839',226,18)+birds,
 lagoon:many(7,i=>path('M'+(201+i*17)+' 0l-'+(195-i*17)+' 110h'+(i*9+14)+'Z',mist,.55))+many(11,i=>fish(47+i*20,26+i*31%51,.38+i%4*.14,'#062e65'))+path('M0 57Q60 122 201 104T320 70V115H0Z',a,.72)+dot(240,0,83,shine,.72),
 sunset:sun(225,61,26)+water+path('M0 71Q59 91 171 110H0Z','#251345')+palm(47,94,1.25,20)+palm(72,105,.86,41)+palm(320,115,.92,-23),
 ultraviolet:stars+dot(205,53,78,shine,.87)+dot(205,53,36,'#ffe0fc')+dot(201,51,35,a)+group(205,53,1,line('M-34-9C-182-9-122 30 63 10Q188-4 35-11','#ff92e1',4)+line('M-38-12C-222-10-122 32 64 13Q216-5 37-14','#fff',1),-19)+dot(92,81,7,'#f4baff'),
 reef:many(15,i=>group(i*31%320,5+i*11%75,.5+i%4*.3,line('M0-4a4 4 0 1 0 .01 0','#fff',1,.67)))+fish(120,54,1.26,'#ffefb0')+fish(171,36,.88,'#fff')+fish(194,64,.64,'#fff')+many(9,i=>group(i*42,116,[1,.68,.38,.55][i%4],line('M0 0V-58M0-13Q-19-13-19-35V-47M0-38Q17-37 17-54M0-29Q22-24 22-36M-19-32L-30-39',['#ee628f','#ffb581','#16799c'][i%3],7),i%2?18:-18))
 };
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 110" preserveAspectRatio="xMidYMid slice"><defs><radialGradient id="g"><stop stop-color="white"/><stop offset="1" stop-color="${scenes[k][0].split(' ').map(x=>'#'+x)[2]}" stop-opacity="0"/></radialGradient><linearGradient id="m" x2="0" y2="1"><stop stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient><linearGradient id="s" x2=".15" y2="1"><stop stop-color="${c}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs>${bodies[k]}</svg>`;
 if(!bodies[k])throw Error(k);
 return 'url("data:image/svg+xml,'+encodeURIComponent(svg).replaceAll("'","%27")+'")'
}
export function palette(k){
 const [hex,angle,x,y,title]=scenes[k],p=hex.split(' ').map(h=>'#'+h);
 const stripe='linear-gradient('+angle+'deg,'+p.join(',')+')';
 const paint=`radial-gradient(ellipse 58% 98% at ${x}% ${y}%,${p[3]}bb,transparent 78%),${stripe}`;
 const glow=(i,h,v,w,t)=>`radial-gradient(ellipse ${w}% ${t}% at ${h}% ${v}%,color-mix(in srgb,${p[i]} var(--sm12-level,53%),transparent),transparent 90%)`;
 const haze=[glow(0,x-43,6,62,69),glow(3,x+44,0,68,54),glow(4,104,74,49,64),glow(1,3,91,70,57),glow(2,x,50,55,71)].join(',');
 const css=`html[data-palette="${k}"],html[data-v5-palette="${k}"],.sv-choice[data-sv="${k}"],[data-palette-pick="${k}"]{
 ${p.map((h,i)=>'--sv-'+'abcde'[i]+':'+h+';').join('')}--sv-paint:${paint};--sv-ribbon:${stripe};--sv-haze:${haze};--sv-stroke:${artwork(k,p)};--sm12-name:"${title}"}`;
 return {css,title,paint}
}
