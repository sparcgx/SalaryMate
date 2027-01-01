# SalaryMate v8.7.2 正式站來源

[驗收報告](README.md)　·　[桌面與單檔重建說明](../../tests/v872/README.md)　·　[正式站](https://salarymate.sparcgx2420.chatgpt.site)

## 從 v8.7.1 更新既有網站

正式站有獨立的 Sites 原始碼，包含原本的伺服器模組、站台資源與歷代下載。這裡的 [hosted-worker.patch](hosted-worker.patch) 記錄正式站從 v8.7.1 至 v8.7.2 的封裝程式差異。使用既有 Sites 專案的 v8.7.1 工作副本，保留站台原有的環境與服務設定。GitHub 分支中的舊版封裝程式供歷史測試使用。

1. 確認 Sites 工作副本的 `scripts/build-stock-worker.mjs` 為原始 v8.7.1 版本，使用 LF 換行。用 `git -c core.autocrlf=false apply --check` 檢查補丁後，再以相同設定套用。
2. 從本分支的 `sites-source` 複製 `scripts/v872`、`scripts/standalone-872.mjs`、`server/android-download.mjs`、`server/hosted-tools.mjs`、`tests/v5-formal-download.test.mjs`、`tests/hosted-tools-872.test.mjs` 與 `releases/android/v8.7.2` 至工作副本相同路徑。
3. 將已核對 [SHA-256](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-desktop.1/SHA256SUMS.txt) 的 [v8.7.2 離線檔](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-desktop.1/SalaryMate_v8.7.2_offline.html) 存為 `releases/web/v8.7.2/SalaryMate.html`。
4. 在 Sites 工作副本依次執行測試與封裝。外部版本檔只能用於讀取 JSON，無須開放該來源的腳本執行權限。

```sh
node --test tests/v5-formal-download.test.mjs tests/hosted-tools-872.test.mjs
node scripts/build-stock-worker.mjs --use-built-assets
```

## 驗證

- 套用前的封裝程式 SHA-256 為 `c54dd273712c7c170441d5dbc47edb559e8dbaa6cfa4b28510f7a63e68c738d3`。
- 套用後的封裝程式 SHA-256 為 `f650d0a9ea4779adf8df57b66de8aa1cf1380dc28ebc27a969f6e870dc3817c8`。
- 已核對 22 個站台異動檔案，包括套用後的封裝程式。正式站的 v8.7.2 離線下載與 GitHub 原檔完全相同。
- 逐一測試更新中心、既有 PWA 快取升級、離線重新載入與舊版 Android 下載。使用合成帳本，公開文件不包含使用者資料或簽署私鑰。

## 重新檢查公開網址與兩版單一 HTML

在正式站為 v8.7.2 期間，可從具備 Chrome 及 `playwright-core` 的工作目錄執行 [check-live.mjs](check-live.mjs)。下例假設目前位於 `sites-source`，兩份未修改的 HTML 存放在 `downloads`。程式先核對兩版檔案的 SHA-256。它只使用暫時瀏覽器和合成帳本，不需要 GitHub 或網站帳號。

```sh
node release-evidence/v8.7.2/check-live.mjs downloads/SalaryMate_v8.7.2_offline.html web results downloads/SalaryMate_v8.7.1_offline.html
```

測試會先在 v8.7.1 的各介面建立每日快照後的基準，再逐一檢查正式站與單檔版。每次都要保持目前介面、五個工具均可操作、年度合計符合測試帳本、版本查詢僅發出一次且不附帳本、Cookie 或來源頁，重新載入後的儲存內容也必須一致。HTTP 回應中的版本檔權限僅限 `connect-src`。成功後在 `results/published-tools-872.json` 記錄結果。此項測試停用 Service Worker 以直接驗證伺服器回應，另行執行快取遷移及斷網重啟測試。
