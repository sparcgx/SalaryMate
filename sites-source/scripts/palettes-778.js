  function palettePanel(k,host) {
    var cur = host.theme && host.theme.current ? safe(host.theme.current, '') : '';
    var en = useEN();
    var cards = THEMES.map(function(t) {
      var names=t[1].split(' '), selected=t[0]===cur;
      return '<button type="button" class="sv-choice" '+host.theme.attr(t[0])+
        ' data-sv="'+t[0]+'" aria-pressed="'+selected+'" title="'+esc(en?names[0]:t[2])+'">'+
        '<span class="sv-scene" aria-hidden="true"></span>'+
        '<span class="sv-label"><strong>'+esc(names[0])+(en?'':' <span class="sv-locale">'+esc(names.slice(1).join(' '))+'</span>')+'</strong>'+
        '<span class="sv-tick" aria-hidden="true">'+(selected?icon('check','ss-ic ss-ic-sm'):'')+'</span></span>'+
        '<span class="sv-foot" aria-hidden="true"><span class="sv-chips"><i></i><i></i><i></i><i></i><i></i></span><small>'+(en?'In use':'使用中')+'</small></span></button>';
    }).join('');
    return k.card({
      title: en?'Color palettes':'主題配色',
      desc: en?'Choose a gradient for all three layouts. Your interface style stays selected.':'選擇漸層後立即套用到三種介面，保留目前的介面風格。',
      aside: host.theme && host.theme.aside ? safe(function () { return host.theme.aside(k); }, '') : '',
      body: '<div class="sv-palette"><div class="sv-grid" role="group" aria-label="'+(en?'Gradient palettes':'16 款漸層配色')+'">'+cards+'</div></div>'
    });
  }
  function observeBar() {
    if(!root.document || !root.getComputedStyle || !document.querySelector) return;
    var bar=document.querySelector('header.ctx,header.top-capsule,header.topbar');
    if(!bar || !bar.getBoundingClientRect) return;
    var last=0;
    function sync() {
      var s=root.getComputedStyle(bar);
      var n=/^(fixed|sticky)$/.test(s.position) ? Math.ceil((parseFloat(s.top)||0)+bar.getBoundingClientRect().height)+12 : 12;
      if(last!==n){document.documentElement.style.setProperty('--ss-sticky',n+'px');last=n;}
    }
    sync();
    if(typeof root.ResizeObserver==='function') new root.ResizeObserver(sync).observe(bar);
    root.addEventListener('resize',sync,{passive:true});
  }

