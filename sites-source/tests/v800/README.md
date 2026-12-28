# SalaryMate v8.0.0 驗收

在乾淨的建置目錄從 sites-source/native-desktop 執行下列指令。建議使用 Node 24。

```sh
node ../scripts/desktop-800.mjs
npm ci --ignore-scripts --no-audit --no-fund
npm run assets
for t in ../scripts/v800/test-*.mjs; do
  SM_DESKTOP_TEST=1 node "$t" ../releases/web/v8.0.0/SalaryMate_v8.0.0_offline.html || exit 1
done
```

將建置出的 SalaryMate.html 與本目錄檔案放在同一個暫存資料夾，透過獨立的 localhost 測試來源開啟 index.html。使用全新的瀏覽器設定檔，避免測試資料覆蓋個人帳本。點「財務驗收」檢查四項功能，或用「八版全測」一併執行前版回歸與版面掃描。測試使用合成圖片、合成帳本和記憶體儲存的模擬同步服務。

同步後端使用同專案的 /api/v8/vault。來源為 scripts/v800/vault.mjs，部署時綁定 BUCKET。獨立網頁與桌面程式也會在使用者主動同步時連線至正式站。只在信任的裝置輸入配對碼，測試連線無須輸入配對碼。
