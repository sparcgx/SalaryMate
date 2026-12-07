// Shared by the browser renderer and the Worker build when it computes CSP hashes.
(function (root) {
  'use strict';
  function prepareView(code, source) {
    if (code === 'v5') {
      // The standalone document has a file-specific CSP. The hosted document
      // already has its own strict CSP before the first script is parsed.
      return source.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i, '')
        .replace(/@@SMX_ART:([a-z0-9.-]+)@@/g, './art/$1')
        .replaceAll('/download/v7.6.1-desktop.4/', '/download/v7.6.1-desktop.5/')
        .replaceAll('download/v5.3.2-desktop.1/SalaryMate_v5.3.2_win_x64.exe',
          'download/v7.6.1-desktop.5/SalaryMate_v7.6.1_win_x64.exe')
        .replace('window.SalaryMatePortable=Object.freeze(',
          'if(location.hostname==="sparcgx.github.io")window.SalaryMatePortable=Object.freeze(');
    }
    return source.replace(' onclick="event.stopPropagation()"', '');
  }
  root.SalaryMateWebView = Object.freeze({ prepareView });
})(globalThis);
