// Five colour stops per palette. The swatch, workspace and toolbar share these values.
const series={
 horizon:    ['b6c9e3 ffa584 f5867b 3388ee 8fe4fa','sun',29,24],
 aurora:     ['ee8ae8 9a55df 545ed6 1dceac 97ffcd','veil',63,27],
 blossom:    ['fa7d96 ffafab ffe496 ffc2bf b477d6','bloom',70,32],
 opal:       ['fc8a92 ffb870 eca4cc a597fa 68bfff','prism',36,21],
 citrus:     ['102768 0961b4 14b7cf e5f787 ffd310','sun',77,30],
 synthwave:  ['7861f8 c138fe fe3296 ff7781 f4f996','grid',62,26],
 afterglow:  ['113a91 356fc6 838bdb f59c82 ff7639','glow',70,36],
 ember:      ['352462 912957 e63f1d f98a3b ffd59b','ember',65,24],
 supernova:  ['ffaf46 f54055 9550eb 3742ae 040d2d','nova',32,30],
 riviera:    ['fff1cd ffe873 33e5da 118efa 102dd5','sea',31,31],
 sorbet:     ['d76992 fda764 ff8b88 e95b9e 9260ed','bloom',29,21],
 absinthe:   ['014733 00a58c 56dea1 cce778 f1bcdb','veil',67,34],
 lagoon:     ['08125c 0555b2 008bce 04c8d9 97f3ed','sea',73,22],
 sunset:     ['260751 6927a6 e63c82 ff761f ffdb37','sun',69,29],
 ultraviolet:['230540 520798 7a27ea b33ce1 ff5bba','nova',74,25],
 reef:       ['00587b 00bbb0 43d7d1 78cdf4 e9b9fa','prism',64,28]
};
const shape={
 sun:'M0 58 Q32 78 92 51 T197 47 T320 29', glow:'M0 37 Q65 88 156 59 T320 65',
 sea:'M0 46 C80 90 122 18 218 58 Q277 84 320 43', grid:'M0 52 L42 34 110 65 208 62 262 40 320 60',
 veil:'M0 30 C130 126 170 -35 320 39', bloom:'M0 70 C69 -10 130 106 216 42 Q281 0 320 56',
 ember:'M0 8 C126 135 168 0 320 48', prism:'M0 20 L96 71 194 39 239 51 320 9',
 nova:'M0 63 C90 83 184 91 320 16'
};
function illustration(kind,x,y,stops){
 const [a,b,c,d,e]=stops;
 const cx=x*3.2,cy=y*1.15;
 const disc=['sun','glow','grid','sea'].includes(kind);
 const night=['nova','grid','glow','veil','ember'].includes(kind);
 const silk=shape[kind];
 const stars=Array.from({length:night?21:4},(_,i)=>{
   const X=(x*3+i*47+33)%312+4,Y=(y+i*67)%55+4;
   return i%6===1?`<path transform="translate(${X} ${Y})" d="M0 -5Q0 0 4 0Q0 0 0 5Q0 0 -4 0Q0 0 0 -5Z" fill="white"/>`:`<circle cx="${X}" cy="${Y}" r="${(i%3+1)*.45}" fill="white" opacity=".67"/>`;
 }).join('');
 let extra='';
 if(kind==='nova')extra=`<g transform="rotate(-23 ${cx} ${cy})" fill="none" stroke="white"><ellipse cx="${cx}" cy="${cy}" rx="62" ry="11" opacity=".43"/><ellipse cx="${cx}" cy="${cy}" rx="81" ry="18" opacity=".22"/></g><circle cx="${cx}" cy="${cy}" r="12" fill="url(#orb)"/>`;
 if(kind==='grid')extra=`<path d="M0 79 H320 M0 87 H320 M0 99 H320 M160 64 L10 110 M160 64 L80 110 M160 64 V110 M160 64 L240 110 M160 64 L310 110" stroke="white" opacity=".28" fill="none"/>`;
 if(kind==='bloom')extra=`<g fill="url(#orb)" opacity=".47" transform="translate(${cx} ${cy}) rotate(16)">${[0,72,144,216,288].map(n=>'<ellipse transform="rotate('+n+')" cx="0" cy="-15" rx="10" ry="18"/>').join('')}</g>`;
 if(kind==='prism')extra='<path d="M63 0 H161 L107 110 H5Z M231 0H257L193 110H167Z" fill="white" opacity=".13"/>';
 if(kind==='veil')extra='<path d="M0 1Q75 76 154 26T320 24V46Q211 11 137 52T0 19" fill="url(#orb)" opacity=".37"/>';
 const art=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 110" preserveAspectRatio="none"><defs><linearGradient id="orb" x2=".26" y2="1"><stop stop-color="white"/><stop offset="1" stop-color="white" stop-opacity=".18"/></linearGradient><linearGradient id="wave" x2="1" y2=".55"><stop stop-color="${a}"/><stop offset=".48" stop-color="${c}"/><stop offset="1" stop-color="${e}"/></linearGradient></defs>${stars}${disc?'<circle cx="'+cx+'" cy="'+cy+'" r="19" fill="url(#orb)"/>':''}<path d="${silk}V120H0Z" fill="url(#orb)" opacity=".39"/><path d="${silk}" fill="none" stroke="white" opacity=".6"/><path d="M0 76Q75 24 163 68T320 56V110H0Z" fill="url(#wave)" opacity=".53"/><path d="M0 65Q90 117 174 78T320 73V110H0Z" fill="${d}" opacity=".27"/><path d="M0 101Q130 61 212 92T320 78V110H0Z" fill="${a}" opacity=".33"/>${extra}</svg>`;
 return 'url("data:image/svg+xml,'+encodeURIComponent(art).replaceAll("'","%27")+'")';
}
function colors(key,[hex,kind,x,y]){
 const p=hex.split(' ').map(c=>'#'+c),[a,b,c,d,e]=p;
 const left=(x<50?100-x:x);
 const stripe='linear-gradient(112deg,'+p.join(',')+')';
 const swatch=`radial-gradient(ellipse 44% 90% at ${x}% ${y}%,#ffffffe0,transparent 68%),radial-gradient(ellipse 58% 140% at 100% 0%,${e},transparent 75%),radial-gradient(ellipse 48% 160% at 0% 100%,${b}bb,transparent 76%),${stripe}`;
 const mesh=`radial-gradient(ellipse 48% 59% at ${100-left}% 0%,${b}80,transparent 90%),radial-gradient(ellipse 55% 70% at 101% 22%,${d}8a,transparent 87%),radial-gradient(ellipse 66% 60% at ${left}% 104%,${e}87,transparent 82%),radial-gradient(ellipse 63% 61% at -8% 76%,${c}68,transparent 85%),linear-gradient(126deg,${a}3d,${b}0a 52%,${c}25)`;
 return `html[data-palette="${key}"],html[data-v5-palette="${key}"],.sv-choice[data-sv="${key}"],[data-palette-pick="${key}"]{
 --sv-a:${a};--sv-b:${b};--sv-c:${c};--sv-d:${d};--sv-e:${e};--sv-ribbon:${stripe};--sv-haze:${mesh};--sv-paint:${swatch};
 --sv-stroke:${illustration(kind,x,y,p)};
}`;
}
export const paletteCss=Object.entries(series).map(([key,data])=>colors(key,data)).join('\n');

