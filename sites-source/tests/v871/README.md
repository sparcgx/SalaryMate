# SalaryMate v8.7.1 瀏覽器驗收

使用 Node 24、Chrome 及 Playwright Core 1.66.1。在獨立暫存目錄安裝測試工具，將 `SM` 設為已完成建置的 `sites-source` 絕對路徑。以下為 PowerShell 範例。

```powershell
npm install --no-save --ignore-scripts playwright-core@1.66.1
$html = Join-Path $SM 'releases/web/v8.7.1/SalaryMate_v8.7.1_offline.html'
foreach ($suite in 'all','bonus','annual','history') {
    node "$SM/tests/v871/browser.mjs" $html $suite results
    if ($LASTEXITCODE) { throw "Failed $suite" }
}
node "$SM/tests/v871/file.mjs" $html results
if ($LASTEXITCODE) { throw 'Failed offline test' }
```

每次執行均使用獨立設定檔與合成帳本，阻擋外部網路。可設定環境變數 `BROWSER_CHANNEL=msedge` 選擇已安裝的 Edge。測試輸出含 HTML 的 SHA-256、瀏覽器版本及原始測試結果。

- `all` 直接執行 v8.7.0 八七全測。以測試程式在瀏覽器內攔截 localhost 請求，提供原始驗收檔和候選 HTML。涵蓋薪資、排班、財務、影像辨識、模擬同步、持股交易、備份合併、風格與漸層。
- `bonus` 驗收三種基準、三家公司、六組月數、實領明細、補充保費、同年已發獎金、切換公司與年度、重開、舊年終與薪資投資資料保留。檢查年終頁 320、390、768、1,024、1,440 像素寬度，16 款漸層依序輪配 10 款風格，輸出 9 張截圖。寬度測試採 Chromium 內嵌視窗。
- `annual` 檢查 2026 年 12 月計薪、2027 年 1 月給付的薪資及已發獎金，避免將未入帳試算列入所得。另驗證三套介面版本中心與安裝包網址。
- `file.mjs` 直接以檔案網址載入離線 HTML。在同一個隔離瀏覽器環境切換 7.0、5.0、6.0，確認各公司新試算沿用基準且舊紀錄優先。
- `history` 載入舊 Android 匯出的合成帳本，等候背景投資快照實際存檔。從瀏覽器儲存區讀回原始帳本，驗證三套介面的歷史薪資、年終與投資交易，並比對月薪零工時、派遣時薪及預設工時。

這些測試不會存取正式站或私人帳本，也不涵蓋手機、平板實機及正式同步服務。
