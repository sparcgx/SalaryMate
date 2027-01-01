# SalaryMate v8.7.3 網站封裝與驗證

[驗收報告](README.md)　·　[正式站](https://salarymate.sparcgx2420.chatgpt.site/)　·　[離線與桌面重建](../../tests/v873/README.md)

## 由 v8.7.2 站台更新

正式網站有自己的 Sites 來源庫與原有站台資產。這份補丁只用於該網站的 v8.7.2 工作副本。開發分支內的早期封裝程式仍供舊版測試使用。

1. 保留既有站台下載檔、環境及服務設定。在站台工作副本以 LF 換行驗證並套用 [hosted-worker.patch](hosted-worker.patch)。先執行 `git -c core.autocrlf=false apply --check hosted-worker.patch`，再執行 `git -c core.autocrlf=false apply hosted-worker.patch`。
2. 將開發分支 `sites-source` 中的 `scripts/v873`、`scripts/standalone-873.mjs`、`server/android-download.mjs`、`server/price-history.mjs`、`server/stock-market.mjs`、`server/portable-market.mjs`、[server/hosted-history-873.mjs](../../server/hosted-history-873.mjs)、[tests/hosted-history-873.test.mjs](../../tests/hosted-history-873.test.mjs)、`tests/v5-formal-download.test.mjs`、`releases/android/v8.7.3` 複製到站台相同相對路徑。
3. 取得 [v8.7.3 離線網頁](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.3-desktop.1/SalaryMate_v8.7.3_offline.html)，比對 [SHA-256](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.3-desktop.1/SHA256SUMS.txt) 後存為 `releases/web/v8.7.3/SalaryMate.html`。保留舊版目錄。
4. 在該工作副本執行下列測試與網站封裝。

```sh
node --test tests/v5-formal-download.test.mjs tests/hosted-tools-872.test.mjs tests/hosted-history-873.test.mjs
node scripts/build-stock-worker.mjs --use-built-assets
```

`POST /api/stocks/portable/history?range=120` 是新版查詢。只送市場與代號，最多取 180 筆供均線預先累積。既有短查詢仍可使用。不接受指定上游網址或任意區間。網站行情查詢可在來源不完整時回傳較少資料，前端會核對最後交易日及連續性。

## 上櫃月份缺漏處理

2027 年 1 月 2 日驗收 6488 時，正式服務曾只收到部分月份，回傳 20、63 或 84 筆。原先只要收到部分收盤價就回傳成功，App 雖然會暫停方向判讀，卻無法切換到備援。修正後，若櫃買中心的月查詢失敗，長區間路徑會回傳 HTTP 503，讓前端另外查詢完整序列並顯示「備援來源」。不將兩邊價格拼接。兩邊都無法取得資料時維持停判。

正常的空月份、停牌、掛牌期短、有效但過期的報價及原有短區間查詢均保留原處理。只共用相同代號與月份的去重請求，每次重新驗證收盤時間。櫃買中心的月查詢等待上限為 6.5 秒，已確認某月取不到時不再啟動下一批。桌面程式直接向行情來源取價，這次網站端修正不改寫已發布的安裝包。

## 正式站回讀

準備 Node.js 22 以上、Chrome、curl 與安裝了 `playwright-core` 的獨立工作目錄。設定 `SRC` 為開發分支的 `sites-source` 絕對路徑。將已核對雜湊的 v8.7.3 單檔放在 `$SRC/releases/web/v8.7.3/SalaryMate.html`。以下檢查只適用於正式站仍提供此版且行情完整時。若來源不完整，應先檢查資料狀態。

```sh
OFFLINE="$SRC/releases/web/v8.7.3/SalaryMate.html"
node "$SRC/release-evidence/v8.7.3/check-live.mjs" "$OFFLINE" web results
node "$SRC/release-evidence/v8.7.3/check-otc.mjs" "$OFFLINE" web results
```

測試以拋棄式合成帳本開啟兩種入口的三套介面，檢查請求欄位、價格與回落圖、觸控和鍵盤、比較、離線判讀、行情保存與清除。Google Chrome 開啟的是全新測試環境，不使用個人瀏覽器設定檔。

[上櫃查驗](check-otc.mjs)另外直接查詢 [櫃買中心](https://www.tpex.org.tw/zh-tw/mainboard/trading/info/stock-pricing.html) 6488 的歷史收盤，比對網頁、單檔各三套介面顯示的最近 180 個交易日。若主服務無法提供上櫃歷史行情，前端會嘗試 [FinMind](https://finmind.github.io/tutor/TaiwanMarket/Technical/) 並顯示備援來源。檢查程式會保留實際來源和 HTTP 狀態，若日期、價格或 15 個指標不符即中止。若日後遇到拆股、長期停牌或市場異常而應暫停分析，應另行核對事件。
