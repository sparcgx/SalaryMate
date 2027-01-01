/** Adapt the hash-checked 8.7.2 templates; changes must fail closed on source drift. */
function edit(text, anchor, replacement) {
  const index = text.indexOf(anchor);
  if (index < 0 || text.lastIndexOf(anchor) !== index) throw Error('Unexpected Android render code: ' + anchor.slice(0, 72));
  return text.replace(anchor, () => replacement);
}

export function optimizeRenderShell(shell) {
  // The initial choice screen supplies its own CSS. Selecting a UI reloads
  // the document, at which point the full appearance rules are needed.
  shell = edit(shell, 'function installLookCss(){', 'function installLookCss(){\n    if (!root.SalaryMateShell?.current) return;');
  // The first launch after an upgrade may have to infer the layout from the
  // ledger. Hand that parsed object off once, only if storage still matches.
  shell = edit(shell, 'var stored = current ? null : parse(sget(DATA_KEY));',
    'var initialRaw = current ? null : sget(DATA_KEY);\n  var stored = initialRaw ? parse(initialRaw) : null;');
  shell = edit(shell, 'var text = JSON.stringify(adapter.read(JSON.parse(value), report));', [
    'var source = initialRaw === value && isObj(stored) ? stored : JSON.parse(value);',
    '        initialRaw = stored = null;',
    '        var text = JSON.stringify(adapter.read(source, report));'
  ].join('\n'));
  // The strong Set exists for the initial ResizeObserver registration. Keep
  // only connected hosts, or each old menu retains its entire removed subtree.
  shell = edit(shell, 'runs++;\n    try {\n      var seen = {};', [
    'runs++;',
    '    try {',
    '      hosts.forEach(function(c) {',
    '        if (c.isConnected) return;',
    '        if (resizeObs) resizeObs.unobserve(c);',
    '        hosts.delete(c);',
    '      });',
    '      var seen = {};'
  ].join('\n'));
  // refresh() synchronously measures all live controls. Do not run the exact
  // same layout pass again because it decorated those controls itself.
  return edit(shell, '    } finally {\n      refreshing = false;', [
    '      if (observer) observer.takeRecords();',
    '    } finally {',
    '      refreshing = false;'
  ].join('\n'));
}

function compactNavigation(html) {
  const counts = html.match(/      function navCounts\(\) \{[\s\S]*?\n      \}/)[0];
  html = edit(html, counts, [
    "      const compactNav = matchMedia('(max-width: 1099px)');",
    "      const onWidthChange = () => { if (!compactNav.matches) renderNav(); };",
    "      if (compactNav.addEventListener) compactNav.addEventListener('change', onWidthChange);",
    "      else compactNav.addListener(onWidthChange);",
    '      function navCounts() {',
    "        if (ui.tab === 'payroll') return { ledger: getScopedRecords().length };",
    "        if (ui.tab === 'portfolio') return { transactions: state.stockPortfolio.transactions.length };",
    "        if (ui.tab !== 'calendar') return { companies: state.companies.length };",
    '        return {',
    "          'overtime-list': getScopedOvertime(ui.selectedYear, 0).length,",
    "          'leave-list': getScopedLeaves(ui.selectedYear, 0).length,",
    '          comptime: state.compTimeCredits.length',
    '        };',
    '      }'
  ].join('\n'));
  html = edit(html, '        const counts = navCounts();\n','');
  html = edit(html, 'if (side) {\n          side.innerHTML = NAV.map', [
    'if (side && !compactNav.matches) {',
    '          const counts = navCounts();',
    '          side.innerHTML = NAV.map'
  ].join('\n'));
  html = edit(html, 'if (bar) {\n          bar.innerHTML = NAV.map', [
    'if (bar && bar.childElementCount === NAV.length) {',
    '          for (const button of bar.children) {',
    '            const active = button.dataset.nav === ui.tab;',
    '            if (active && !button.hasAttribute("aria-current")) button.setAttribute("aria-current", "page");',
    '            if (!active && button.hasAttribute("aria-current")) button.removeAttribute("aria-current");',
    '            button.classList.toggle("fx-select", active && tabChanged);',
    '          }',
    '        } else if (bar) {',
    '          bar.innerHTML = NAV.map'
  ].join('\n'));
  for (const [key,option] of [['palettePick','palette'],['motionPick','motionMode']]) {
    const condition = 'String(b.dataset.' + key + ' === ui.' + option + ')';
    html = edit(html, "b => b.setAttribute('aria-pressed', " + condition + ")",
      "b => { const pressed = " + condition + "; if (b.getAttribute('aria-pressed') !== pressed) b.setAttribute('aria-pressed', pressed); }");
  }
  html = edit(html, "const note = $('#saveNote');\n        if (note) {", "const note = $('#saveNote');\n        if (note && !compactNav.matches) {");
  html = edit(html, 'if (dots && !dots.childElementCount)', 'if (dots && !compactNav.matches && !dots.childElementCount)');
  return html;
}

export function optimizeRenderUI(html, code) {
  if (code === 'v5') {
    html = edit(html, "document.documentElement.lang=language()==='zh'?'zh-Hant':'en';",
      "const lang=language()==='zh'?'zh-Hant':'en'; if(document.documentElement.lang!==lang)document.documentElement.lang=lang;");
    html = edit(html, "button=>button.setAttribute('aria-pressed',String(button.dataset.language===language()))",
      "button=>{const value=String(button.dataset.language===language());if(button.getAttribute('aria-pressed')!==value)button.setAttribute('aria-pressed',value);}");
    html = edit(html, "select=>{select.value=preference;}", "select=>{if(select.value!==preference)select.value=preference;}");
    return edit(html, "button.setAttribute('aria-current', active ? 'page' : 'false');",
      "const value = active ? 'page' : 'false'; if (button.getAttribute('aria-current') !== value) button.setAttribute('aria-current', value);");
  }
  if (code === 'v7') html = compactNavigation(html);
  for (const field of ['palette', 'density', 'motion']) {
    const lhs = 'document.documentElement.dataset.' + field;
    const source = html.split('function syncHeaderControls() {')[1].split(lhs + ' = ')[1].split(';')[0];
    const assignment = lhs + ' = ' + source + ';';
    html = edit(html, assignment, 'if (' + lhs + ' !== (' + source + ')) ' + assignment);
  }
  // Keep selection and focus when the backing options have not changed.
  html = edit(html, 'function syncHeaderControls() {', [
    'const previousOptions = new WeakMap();',
    '      function updateSelect(element, options, value) {',
    '        if (previousOptions.get(element) !== options) {',
    '          element.innerHTML = options;',
    '          previousOptions.set(element, options);',
    '        }',
    '        if (element.value !== String(value)) element.value = String(value);',
    '      }',
    '      function syncHeaderControls() {'
  ].join('\n'));
  for (const [name,value] of [['compSel','ui.companyFilter'],['yrSel','ui.selectedYear']]) {
    const assignment = html.split(name + '.innerHTML = ')[1].split(';\n')[0];
    html = edit(html, name + '.innerHTML = ' + assignment + ';', 'updateSelect(' + name + ', ' + assignment + ', ' + value + ');');
  }
  // Avoid expanding every day of a leave outside the requested month/year.
  // Restrict this fast path to well-formed dates. Retain the old handling
  // of unknown years, malformed dates, and reversed/empty ranges.
  const scopedLeaves = 'function getScopedLeaves(year = ui.selectedYear, month = 0) {';
  html = edit(html, scopedLeaves, [
    'function canonicalDay(d) {',
    '        if (typeof d !== "string" || !/^\\d{4}-\\d\\d-\\d\\d$/.test(d)) return false;',
    '        const t = Date.parse(d + "T00:00:00Z");',
    '        return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d;',
    '      }',
    '      ' + scopedLeaves,
    '        const scope = /^\\d{4}$/.test(String(year)) ? String(year) + (month > 0 ? "-" + pad2(month) : "") : "";'
  ].join('\n'));
  const filter = "if (ui.companyFilter !== 'ALL' && l.companyId !== ui.companyFilter) return false;";
  html = edit(html, filter, [
    filter,
    '            if (scope) {',
    '              const first = l.startDate || l.date;',
    '              const last = l.durationMode === "range" && l.endDate ? l.endDate : first;',
    '              if (typeof first === "string" && typeof last === "string" && last >= first &&',
    '                  (first.slice(0,scope.length) > scope || last.slice(0,scope.length) < scope) &&',
    '                  canonicalDay(first) && (first === last || canonicalDay(last))) return false;',
    '            }'
  ].join('\n'));
  // Multiple payroll rows and year/month summaries ask for the same leave
  // allocation. Never reuse it after a render, even if an edit mutates in place.
  html = edit(html, 'function getLeaveDailyEntries(lv, comp) {', [
    'let dailyRenderCache = null;',
    '      function getLeaveDailyEntries(lv, comp) {',
    '        if (!dailyRenderCache || !lv || typeof lv !== "object") return calculateDailyEntries(lv, comp);',
    '        const cached = dailyRenderCache.get(lv);',
    '        if (cached && cached.comp === comp) return cached.entries;',
    '        const entries = calculateDailyEntries(lv, comp);',
    '        dailyRenderCache.set(lv, {comp, entries});',
    '        return entries;',
    '      }',
    '      function calculateDailyEntries(lv, comp) {'
  ].join('\n'));
  html = edit(html, 'function renderApp() {\n        syncHeaderControls();', [
    'function renderApp() {',
    '        const previous = dailyRenderCache;',
    '        dailyRenderCache = new WeakMap();',
    '        try { renderCurrentView(); } finally { dailyRenderCache = previous; }',
    '      }',
    '      function renderCurrentView() {',
    '        syncHeaderControls();'
  ].join('\n'));
  html = html.replaceAll('requestAnimationFrame(syncTableTopScrollbars)', 'scheduleTableScrollbars()');
  html = edit(html, 'function syncTableTopScrollbars() {', [
    'let tableFrame = null;',
    '      function scheduleTableScrollbars() {',
    '        if (tableFrame !== null) return;',
    '        tableFrame = requestAnimationFrame(() => { tableFrame = null; syncTableTopScrollbars(); });',
    '      }',
    '      function syncTableTopScrollbars() {'
  ].join('\n'));
  const glass = 'html[data-sm-style="glass"] body { background-size: 160% 160%;';
  html = edit(html,glass,[
    'html.fx-paused[data-sm-style="glass"] body, html.fx-paused .v5-surface-effects > i { animation-play-state: paused !important; }',
    '    html[data-motion="static"][data-sm-style="glass"] body { animation: none !important; }',
    '    ' + glass
  ].join('\n'));
  if (code === 'v6') {
    html = edit(html,'const topScrollControls = new Map();', [
      'const topScrollControls = new Map();',
      '      function pauseBackground() {',
      '        document.documentElement.classList.toggle("fx-paused", document.hidden || !!document.querySelector("dialog[open]"));',
      '      }',
      '      const dialogWatch = new MutationObserver(pauseBackground);',
      '      document.querySelectorAll("dialog").forEach(d => dialogWatch.observe(d, {attributeFilter:["open"]}));',
      '      document.addEventListener("visibilitychange", pauseBackground);',
      '      pauseBackground();'
    ].join('\n'));
  }
  return html;
}
