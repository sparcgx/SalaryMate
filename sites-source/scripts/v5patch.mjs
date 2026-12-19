// Input: original classic HTML. The caller recalculates final CSP hashes.
// The desktop build extracts this same bridge before injecting native hooks.
function between(s,start,end,replacement) {
  const a=s.indexOf(start), b=s.indexOf(end,a+start.length);
  if (a<0||b<=a||s.lastIndexOf(start)!==a) throw Error('Missing v5 boundary '+start);
  return s.slice(0,a)+replacement+s.slice(b);
}
function once(s,old,next){
  const pieces=s.split(old);
  if(pieces.length!==2) throw Error('Missing v5 boundary '+old);
  return pieces.join(next);
}
export function webV5(input){
  if (input.includes('function syncV5GradientSurface(')) return input;
  const eol=input.includes('\r\n')?'\r\n':'\n';
  let s=input.replace(/\r\n?/g,'\n');
  s=between(s,'    const applyV5SharedGradient =','    const V5_SHARED_STYLES =',`    // Keep the palette separate from the style. Only classic cards need the
    // legacy skin, which would override the textured and dark style layers.
    function syncV5GradientSurface(style) {
      const html=document.documentElement;
      const palette=html.getAttribute('data-v5-palette');
      const legacy=palette && (style==='cards'||style==='default') ? palette : '';
      if(legacy) {
        if(html.getAttribute('data-sm-gradient')!==legacy) html.setAttribute('data-sm-gradient',legacy);
      } else if(html.getAttribute('data-sm-gradient')) html.removeAttribute('data-sm-gradient');
    }
    let v5Palette='';
    const applyV5SharedGradient = (raw, persist = false) => {
      const mapped=V5_GRADIENT_MAP[raw]||raw;
      if(raw!=='native' && !V5_GRADIENT_KEYS.has(mapped)) return v5Palette;
      v5Palette=raw==='native'?'':mapped;
      if(v5Palette) document.documentElement.setAttribute('data-v5-palette',v5Palette);
      else document.documentElement.removeAttribute('data-v5-palette');
      syncV5GradientSurface(ui.interfaceStyle);
      if(persist) {
        try {
          if(v5Palette) localStorage.setItem('salarymate_shared_palette_v1',v5Palette);
          else localStorage.removeItem('salarymate_shared_palette_v1');
        } catch(e) { toast('配色只會套用於目前介面。','warning'); }
      }
      return v5Palette;
    };
    try { const initial=localStorage.getItem('salarymate_shared_palette_v1'); if(initial) applyV5SharedGradient(initial); } catch(e) {}
`);
  s=between(s,'    const getV5SharedStyle =','    /* v7.7：5.0 的「設定」',`    const getV5SharedStyle = () => {
      try {
        const value=localStorage.getItem('salarymate_shared_style_v1');
        if(V5_SHARED_STYLE_KEYS.has(value)) return value;
      } catch(e) {}
      return V5_SHARED_STYLE_KEYS.has(ui.interfaceStyle)?ui.interfaceStyle:'default';
    };
    const saveV5SharedStyle = style => {
      const key=style==='cards'?'default':style;
      try {
        if(V5_SHARED_STYLE_KEYS.has(key)) localStorage.setItem('salarymate_shared_style_v1',key);
        else localStorage.removeItem('salarymate_shared_style_v1');
      } catch(e) { toast('風格只會套用於目前介面。','warning'); }
    };
    const applyV5SharedStyle = (style,persist=true) => {
      const key=V5_SHARED_STYLE_KEYS.has(style)?style:'default';
      const target=key==='default'?'cards':key;
      if(persist){
        if(!commitUiPreferencePatch({interfaceStyle:target})) return null;
        saveV5SharedStyle(key);
      }
      ui.interfaceStyle=target;
      applyInterfaceStyle(target);
      syncV5GradientSurface(target);
      return key;
    };
    try {
      const initial=localStorage.getItem('salarymate_shared_style_v1');
      if(V5_SHARED_STYLE_KEYS.has(initial)) setTimeout(()=>{
        const before=ui.interfaceStyle;
        applyV5SharedStyle(initial,false);
        if(before!==ui.interfaceStyle) renderAll();
      },0);
    } catch(e) {}
    window.SalaryMateThemeBridge = Object.freeze({
      get: () => ({style:getV5SharedStyle(),palette:v5Palette,native:!v5Palette}),
      set: t => {
        const key=V5_SHARED_STYLE_KEYS.has(t?.style)?t.style:'default';
        if(!applyV5SharedStyle(key,true)) return;
        if(t?.native) applyV5SharedGradient('native',true);
        else if(t?.palette) applyV5SharedGradient(t.palette,true);
        renderAll();
      }
    });
`);
  s=once(s,"      const curGrad = document.documentElement.getAttribute('data-sm-gradient') || '';","      const curGrad = v5Palette;");
  s=once(s,"        const curGrad=document.documentElement.getAttribute('data-sm-gradient')||'';","        const curGrad=v5Palette;");
  s=once(s,"        if(picked!=='native'){ try{ localStorage.setItem('salarymate_shared_style_v1','default'); }catch(e){} }\n","");
  s=once(s,"        const sk=applyV5SharedStyle(button.dataset.value,true);","        const sk=applyV5SharedStyle(button.dataset.value,true);\n        if(!sk) return;");
  s=once(s,"      if (!saved) ui[key] = before;","      if (!saved) ui[key] = before;\n      else if (key==='interfaceStyle') saveV5SharedStyle(next);");
  const hook='      ui.interfaceStyle = style;';
  s=once(s,hook,hook+'\n      syncV5GradientSurface(style);');
  return eol==='\n'?s:s.replaceAll('\n',eol);
}
