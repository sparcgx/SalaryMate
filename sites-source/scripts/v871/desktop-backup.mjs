// The shared mobile adapter receives the classic (5.0) representation. On the
// desktop, exportPayload() already generated the cross-interface representation
// for the native scheduler and checkpoints. A second conversion loses allowances.
export function desktopBackup871(runtime) {
  const original = [
    '  const raw=root.SalaryMateData.exportPayload();',
    '  if(!root.SalaryMateShell?.completeExport)return raw;',
    '  return JSON.stringify(root.SalaryMateShell.completeExport(JSON.parse(raw)),null,2);'
  ].join('\n');
  if (runtime.split(original).length !== 2) throw Error('Unexpected desktop backup adapter');
  return runtime.replace(original, '  return root.SalaryMateData.exportPayload();');
}
