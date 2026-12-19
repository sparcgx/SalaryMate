// SalaryMate 6 / 7 — refuse to silently skip a fix if the upstream template changes.
function one(s, anchor, replacement) {
  const i = s.indexOf(anchor);
  if (i < 0 || s.indexOf(anchor, i + anchor.length) >= 0) {
    throw new Error('Missing or ambiguous SalaryMate layout anchor: ' + anchor.slice(0, 90));
  }
  return s.slice(0, i) + replacement + s.slice(i + anchor.length);
}

export function fix6(s) {
  s = one(s, "          applySharedStyleV6('default', true);\n", "");
  s = one(s,
    "ui.activeTab = 'annual'; ui.annualSubTab = 'appearance'; renderApp();",
    "ui.tab = 'annual'; ui.annualSubTab = 'appearance'; renderApp();");

  // Nested buttons are auto-closed by the HTML parser. Keep both actions native
  // and extend the toggle's hit area to the entire row except the edit button.
  s = one(s,
    '<button type="button" class="payslip-summary" data-action="toggle-payslip" data-id="${esc(r.id)}" aria-expanded="${isOpen}">',
    '<div class="payslip-summary">');
  s = one(s,
    `<div style="display:flex;align-items:center;gap:6px" onclick="event.stopPropagation()">
                      <button type="button" class="btn btn-sm" data-action="edit-payroll-modal" data-id="\${esc(r.id)}">✏️ 編輯</button>
                      <span class="badge \${isOpen ? 'badge-brand' : 'badge-muted'}" data-action="toggle-payslip" data-id="\${esc(r.id)}" style="cursor:pointer">\${isOpen ? '▲ 收合' : '▼ 明細'}</span>
                    </div>
                  </button>`,
    `<div class="payslip-controls">
                      <button type="button" class="btn btn-sm" data-action="edit-payroll-modal" data-id="\${esc(r.id)}">✏️ 編輯</button>
                      <button type="button" class="badge payslip-toggle \${isOpen ? 'badge-brand' : 'badge-muted'}" data-action="toggle-payslip" data-id="\${esc(r.id)}" aria-expanded="\${isOpen}" aria-label="\${esc(getCompanyName(r.companyId))} \${esc(r.year)} 年 \${esc(r.month)} 月薪資單\${isOpen ? '收合' : '明細'}">\${isOpen ? '▲ 收合' : '▼ 明細'}</button>
                    </div>
                  </div>`);

  return one(s, '</style>\n</head>', `
  .payslip-summary { position: relative; isolation: isolate; }
  .payslip-summary > *, .payslip-month-badge > div:last-child { min-width: 0; overflow-wrap: anywhere; }
  .payslip-col strong { white-space: normal; }
  .payslip-controls { display: flex; align-items: center; gap: 8px; }
  .payslip-controls [data-action="edit-payroll-modal"] { position: relative; z-index: 2; }
  .payslip-controls .payslip-toggle { position: static; transform: none; min-height: 32px; }
  .payslip-controls .payslip-toggle::before { content: ""; position: absolute; inset: 0; z-index: 1; }
  @media (max-width: 560px) {
    .payslip-summary { grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); padding: 14px 12px; gap: 10px 8px; }
    .payslip-month-badge { gap: 8px; }
    .payslip-col.net { text-align: right; }
    .payslip-controls { grid-column: 1 / -1; justify-content: flex-end; }
    .payslip-controls .payslip-toggle { min-height: 40px; }
  }
</style>
</head>`);
}

export function fix7(s) {
  s = one(s, "          applySharedStyle('default', true);\n", "");
  s = one(s,
    `.theme-dots-row { display: flex; gap: 6px; align-items: center; }
    .theme-dots-row > span { width: 28px; flex: none; font-size: 0.733rem; color: var(--ink-3); }
    .theme-dot {
      width: 20px; height: 20px; border-radius: 50%; flex: none;`,
    `.theme-dots-row {
      display: grid; grid-template-columns: repeat(8, minmax(0, 1fr));
      place-items: center; gap: 7px 2px; min-width: 0;
    }
    .theme-dots-row > span { grid-column: 1 / -1; justify-self: start; font-size: 0.733rem; color: var(--ink-3); }
    .theme-dot {
      width: 18px; height: 18px; border-radius: 50%; flex: none;`);

  // The company, net amount and reconciliation mark are all visible after the month.
  return one(s,
    '.slips-cols { grid-template-columns: 38px minmax(0, 1fr) auto; gap: 6px; }',
    `.slips-cols { grid-template-columns: 38px minmax(0, 1fr) auto auto; gap: 6px; }
  .slips-cols .l-stat { gap: 3px; }
  .slips-foot .slips-cols > .muted { min-width: 0; overflow-wrap: anywhere; }`);
}
