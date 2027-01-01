# SalaryMate v8.7.3 驗收與重建

## 適用範圍

三套介面的「股票投資 → 智慧分析」共用同一個分析模組和市場日曆。行情與投資交易分開。顯示趨勢前會核對預期收盤日、停市、缺價、重複資料與價格異常。未還原收盤價的漲跌不等於含息總報酬。資料不完整或離線時保留可查看的走勢，暫停判讀。

選擇比較標的才會取得第二檔歷史行情。單一歷史請求只傳送市場和代號。裝置保存預設關閉，開啟後以最近 8 檔、30 天為限，可取消並清除。交易明細、帳戶、持股數與薪資不會進入這份行情快取。

## 在獨立目錄重建

在此分支的乾淨工作副本，從 `sites-source/native-desktop` 執行。建置程式會更新該副本裡的舊版桌面設定與入口。

```sh
node ../scripts/desktop-873.mjs
npm ci --ignore-scripts --no-audit --no-fund
npm run assets
node --test ../tests/v871/desktop-backup.test.mjs ../tests/v5-formal-download.test.mjs ../tests/v873/*.test.mjs
node --test ../tests/v5-content-updates.test.mjs
```

此流程連續重建 v8.7.1 和 v8.7.2，核對基準檔雜湊後產生 v8.7.3。單檔的 SHA-256 為 `0851bbb84eb9eb1e85e5c19a0a6d59850263164079db78f00255f5dee646b47a`。Windows、Apple Silicon 及舊版回歸的完整命令在 [發行流程](../../../.github/workflows/release-873.yml)。原生選單驗收使用 `electron.cjs` 讀取打包完成的 `app.asar`，測試資料儲存在臨時目錄，系統對話框會自動選取測試用路徑。

[Android 建置與簽章驗證](../../native-android/README.md)保留舊版入口。公開發行流程會核對預先簽署的 APK 與來源，倉庫中不含私人簽章材料。

## 瀏覽器與資料回歸

在另一個已安裝 `playwright-core` 與 Chrome 的空白目錄執行，`SRC` 指向上一步的 `sites-source`。測試使用合成帳本和獨立瀏覽器，更新服務與原生對話框由測試程式提供回應。

```sh
export SM_TEST_VERSION=8.7.3
export SM_ALL_COLORS=1
for suite in signals quotes geometry functional history layout; do
  node "$SRC/tests/v873/$suite.mjs" "$SRC/releases/web/v8.7.3/SalaryMate.html" web "results/web"
  node "$SRC/tests/v873/$suite.mjs" "$SRC/releases/web/v8.7.3/SalaryMate_v8.7.3_offline.html" file "results/file"
  for os in win32 darwin; do
    node "$SRC/tests/v873/$suite.mjs" "$SRC/native-desktop/www" "$os" "results/$os"
  done
  node "$SRC/tests/v873/$suite.mjs" "$APK_PUBLIC" android "results/android"
done
for suite in bonus annual history all; do
  node "$SRC/tests/v871/browser.mjs" "$SRC/releases/web/v8.7.3/SalaryMate.html" "$suite" "results/baseline"
  node "$SRC/tests/v871/browser.mjs" "$APK_PUBLIC" "$suite" "results/mobile"
done
```

`APK_PUBLIC` 為已簽署 APK 解出的 `assets/public` 絕對路徑。瀏覽器中的 Windows 和 macOS 代表該平台的介面與橋接測試，另以實際作業系統測試原生功能。

- `indicators.test.mjs` 用 100 組固定序列獨立比對 1,500 個指標數值，另測 2026 至 2027、夏令時間、提早收市、相同價格與斷點。
- `loader.test.mjs` 驗證取消、重試、時間邊界、離線、跨頁清除與快取上限。`market.test.mjs` 驗證歷史行情 API 與資料來源。`quote-guard.test.mjs` 驗證報價更新只套用到指定資產的行情欄位。
- `signals.mjs` 操作比較、回落、跨帳戶情境、鍵盤、指標、失敗及遮蔽狀態。`quotes.mjs` 用固定最新報價驗證原始薪資與交易不變，獨立檢查持股當日估值。`geometry.mjs` 涵蓋 11,040 組分析頁配置。
- `node "$SRC/tests/v873/benchmark.mjs" results/benchmark.json` 使用 Node 和同一批 90 筆合成收盤價交替測量兩版，各 7 輪。請分開記錄冷、熱讀取中位數。這裡的耗時不含網路與繪圖。
- `functional.mjs` 檢查四種表單、草稿保護、介面不跳轉、備份還原與更新查詢。年度報表驗證 2026 計薪實領 179,175 元，按給付年拆為 2026 年 41,600 元和 2027 年 137,575 元。
- `history.mjs` 檢查備份計時、相同資料不重複存、保留上限、損壞與取消寫入、刪除確認、帳本已變更和清除資料。
- `layout.mjs` 以三套介面、五個工具、10 種風格、16 種配色及不同視窗檢查尺寸與遮擋。全組合涵蓋 55,200 個面板狀態。
- 舊版驗收另涵蓋多公司薪資、年終、2026 至 2027 給付年度、投資交易、一般與加密備份，以及還原後原始資料的逐欄比對。
- Android 裝置測試應在隔離的測試機先裝 v8.7.1 或 v8.7.2，匯入測試帳本並重啟，再使用 `adb install -r` 更新，核對應用程式識別、首次安裝時間以及重新匯出的帳本。從系統列印儲存 PDF，檢查只有指定範圍的資料，並確認重新啟動後仍可讀取歷史版本。
