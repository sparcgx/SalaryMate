# 薪伴 SalaryMate v8.7.4 封裝 2 網站與複測

[驗收報告](README.md) · [正式站](https://salarymate.sparcgx2420.chatgpt.site/) · [離線與桌面版重建](../../tests/v874/README.md)

## 重建網站程式

正式站有自己的來源庫及前版歷史資產。以下步驟以 v8.7.3 的第 206 版網站工作副本為起點，直接重建第 208 版。已在乾淨的第 206 版建置程式上套用補丁，與第 208 版逐字比對。

1. 保留原站資產和設定，在網站工作副本用 `git -c core.autocrlf=false apply --check hosted-worker.patch` 驗證[站台差異](hosted-worker.patch)，再執行 `git -c core.autocrlf=false apply hosted-worker.patch`。
2. 從開發分支的 `sites-source` 複製 `scripts/standalone-874.mjs`、`scripts/v874`、`releases/android/v8.7.4`、`releases/android/v8.7.4-build2` 及 `tests/v5-formal-download.test.mjs` 至相同相對路徑。
3. 同步 `server` 中的 `android-download.mjs`、`tpex-archive-874.mjs`、`tpex-history-874.mjs`、`market-reader-874.mjs`、`price-history.mjs`、`hosted-history-873.mjs`、`portable-market.mjs`、`stock-market.mjs`、`twse-close.mjs` 和 `market-hours.mjs`。
4. 將[正式離線網頁](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.4-desktop.2/SalaryMate_v8.7.4_offline.html)驗證為 `b3dcfeffd9ac714d653c654005c95627ebdee0ba21a886677dee5f02b8f866d1`，放入 `releases/web/v8.7.4/SalaryMate.html`。保留舊版目錄，使用與原站一致的 Node.js 建置環境。

```sh
node --test tests/v5-formal-download.test.mjs tests/hosted-tools-872.test.mjs tests/hosted-history-873.test.mjs
node scripts/build-stock-worker.mjs --use-built-assets
```

25 項驗證通過。發行版的 `dist/server/index.js` SHA-256 為 `cf9adadeef96ef903f99138d4fb0c1d0c889476dd0c4a0d4d00d106849e816dc`。PWA 使用 `salarymate-v5-full-8.7.4-b2` 以區分舊快取。`releases/SalaryMate_v8.7.4.html` 供目前封裝使用，[第一份離線版](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.4-desktop.1)另行保留。

## 重跑三套介面查詢

在有 Chrome、Node.js、curl 及 `playwright-core` 的隔離測試目錄執行。將 `SRC` 設定為已重建的 `sites-source` 絕對路徑。`OFFLINE` 指向校驗完成的封裝 2 HTML。測試使用合成帳本，不讀取日常瀏覽器設定。

```sh
export SM_TEST_VERSION=8.7.4
node "$SRC/scripts/v874/suite.mjs"
QA="$SRC/release-evidence/v8.7.4"
node "$QA/check-otc.mjs" "$OFFLINE" web results --primary
node "$QA/check-quotes.mjs" "$OFFLINE" web results
node "$QA/check-live.mjs" "$OFFLINE" web results
```

[check-otc.mjs](check-otc.mjs) 直接向櫃買中心核對 6488，每個介面比較 180 筆與 15 個數值。`--primary` 另要求由主服務取得資料。[check-quotes.mjs](check-quotes.mjs) 核對台美股報價。只有重現 2026 年 12 月 31 日收盤資料時，才加 `--as-tested` 比對本次快照。[check-live.mjs](check-live.mjs) 驗證 2330、AAPL、斷線與重新連線。三個程式各跑正式網頁及單一離線 HTML 的三套介面，本次 18 組全數通過。

實際執行時需能連線到上游供應商。測試分批進行，遇限流依回應標示的時間再試。若正式站已更新、發生除權息或交易日變動，需依目標版本及日期解讀結果。`results.json` 保存當日測試狀態與檔案雜湊。
