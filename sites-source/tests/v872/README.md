# SalaryMate v8.7.2 驗收與重建

## 適用範圍

5.0、6.0 和 7.0 共用目前帳本及既有編輯表單。工具本身不變更薪資、年終試算、加班費或投資演算法。自動備份預設關閉，支援 5、15、60 分鐘和 10、30、60 份上限。瀏覽器、單檔 HTML 與 Android 的歷史版本存放於當前使用環境，請在換裝置之前另存 JSON。桌面版可選資料夾與全域快捷鍵。

## 在獨立目錄重建

在此分支的乾淨工作副本，從 `sites-source/native-desktop` 執行。建置程式會更新該副本裡的舊版桌面設定與入口。

```sh
node ../scripts/desktop-872.mjs
npm ci --ignore-scripts --no-audit --no-fund
npm run assets
node --test ../tests/v871/desktop-backup.test.mjs ../tests/v5-formal-download.test.mjs ../tests/v872/release.test.mjs
node --test ../tests/v5-content-updates.test.mjs
```

此流程由既有版本產生 v8.7.1 基準，核對雜湊後建立 v8.7.2。單檔的 SHA-256 為 `374855f064d6494754c4292eee758104141ea9a8e3ae943d1107705036086d58`。Windows、Apple Silicon 及舊版回歸的完整命令在 [發行流程](../../../.github/workflows/release-872.yml)。原生選單驗收使用 `electron.cjs` 讀取打包完成的 `app.asar`，測試資料儲存在臨時目錄，系統對話框會自動選取測試用路徑。

[Android 建置與簽章驗證](../../native-android/README.md)保留舊版入口。公開發行流程會核對預先簽署的 APK 與來源，倉庫中不含私人簽章材料。

## 瀏覽器與資料回歸

在另一個已安裝 `playwright-core` 與 Chrome 的空白目錄執行，`SRC` 指向上一步的 `sites-source`。測試使用合成帳本和獨立瀏覽器，更新服務與原生對話框由測試程式提供回應。

```sh
export SM_TEST_VERSION=8.7.2
export SM_ALL_COLORS=1
for suite in functional history layout; do
  node "$SRC/tests/v872/$suite.mjs" "$SRC/releases/web/v8.7.2/SalaryMate.html" web "results/web"
  node "$SRC/tests/v872/$suite.mjs" "$SRC/releases/web/v8.7.2/SalaryMate_v8.7.2_offline.html" file "results/file"
  for os in win32 darwin; do
    node "$SRC/tests/v872/$suite.mjs" "$SRC/native-desktop/www" "$os" "results/$os"
  done
  node "$SRC/tests/v872/$suite.mjs" "$APK_PUBLIC" android "results/android"
done
for suite in bonus annual history all; do
  node "$SRC/tests/v871/browser.mjs" "$SRC/releases/web/v8.7.2/SalaryMate.html" "$suite" "results/baseline"
  node "$SRC/tests/v871/browser.mjs" "$APK_PUBLIC" "$suite" "results/mobile"
done
```

`APK_PUBLIC` 為已簽署 APK 解出的 `assets/public` 絕對路徑。瀏覽器中的 Windows 和 macOS 代表該平台的介面與橋接測試，另以實際作業系統測試原生功能。

- `functional.mjs` 檢查四種表單、草稿保護、介面不跳轉、備份還原與更新查詢。年度報表驗證 2026 計薪實領 179,175 元，按給付年拆為 2026 年 41,600 元和 2027 年 137,575 元。
- `history.mjs` 檢查備份計時、相同資料不重複存、保留上限、損壞與取消寫入、刪除確認、帳本已變更和清除資料。
- `layout.mjs` 以三套介面、五個工具、10 種風格、16 種配色及不同視窗檢查尺寸與遮擋。全組合涵蓋 55,200 個面板狀態。
- 舊版驗收另涵蓋多公司薪資、年終、2026 至 2027 給付年度、投資交易、一般與加密備份，以及還原後原始資料的逐欄比對。
- Android 裝置測試應在隔離的測試機先裝 v8.7.1，匯入測試帳本並重啟，再使用 `adb install -r` 更新，核對應用程式識別、首次安裝時間以及重新匯出的帳本。從系統列印儲存 PDF，檢查只有指定範圍的資料，並確認重新啟動後仍可讀取歷史版本。
