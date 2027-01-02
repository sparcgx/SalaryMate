# 薪伴 SalaryMate Android v8.7.4 封裝 2

此專案使用 v8.7.4 的離線網頁與三套既有介面。Android 7.0（API 24）以上可安裝，請保持 Android System WebView 為新版。

## 從舊版搬移帳本

- 薪伴 v8.7.1 封裝 1（8070101）、封裝 2（8070102）、v8.7.2（8070201）、v8.7.3（8070301）與 v8.7.4 封裝 1（8070401）都能直接安裝 v8.7.4 封裝 2（8070402）。本次沿用同一套件與簽章，無須重複匯入。下面的搬移方式適用於 v7.7.8 及更早版本。

- Android v8.7.4 的版本碼為 `8070402`。沿用 v8.7.1～v8.7.3 的應用程式識別碼 `com.sparcgx.salarymate` 和簽章。原 `com.salarymate.personal.dev`（含 v7.7.8 封裝 2）可留在手機。兩個 App 各自儲存，手機不會自動搬移帳本。
- 先在舊版匯出完整 JSON 或加密備份，確認檔案可讀。保留舊 App 和資料，勿先解除安裝或清除儲存空間。請妥善保護備份及加密密碼。
- 下載 [Android v8.7.4](https://salarymate.sparcgx2420.chatgpt.site/downloads/SalaryMate_v8.7.4_Android_build2.apk) 後，開啟「薪伴 SalaryMate」（青綠底、白色薪資單和金幣）。在首次選擇介面時按「從舊版匯入備份」，選檔後會進入 5.0 預覽。若為加密檔請先解鎖。檢查內容與筆數，確認在新版的空白帳本完整還原，再核對差異及確認套用。兩次確認均需手動進行。
- 若已選好介面，改在 5.0 的「設定 → 備份」匯入。窄螢幕可左右滑動分類列。若新版已有資料，請先匯出兩邊的完整備份，再依預覽決定如何合併。完整還原會取代新版目前的帳本。請勿將同一份帳本重複新增為副本。
- 核對薪資單、年終、出勤和投資交易後再決定使用哪一版。若有啟用裝置鎖、同步或生物辨識，請於新 App 重新設定。之後相同套件和簽章可直接更新。[舊版 v7.7.8 封裝 2](https://salarymate.sparcgx2420.chatgpt.site/downloads/SalaryMate_v7.7.8_Android_build2.apk) 仍保留。
- 保留 `https://salarymate.sparcgx2420.chatgpt.site` 來源、`salarymate_v5_full_state` 儲存鍵、Schema 15，以及早期 JSON 和加密備份的相容處理。瀏覽器、桌面 App 和手機 App 各自儲存。跨裝置同步需自行啟用。
- 「設定 → 外觀 → 介面版本」可切換 5.0、6.0、7.0。每個介面會記住外觀，共用帳本。新試算預設本薪加伙食津貼，可改成經常性全薪或本薪，5.0 也保留自訂。各公司分開記憶，舊年終規則不會隨預設值改變。
- 切換公司與年度、寫入試算和自動新增投資快照時，按用途保留原始帳本。已發獎金以給付日歸屬年度，未入帳的試算不併入年度所得。
- 三個介面透過系統文件選擇器匯入 JSON。5.0 也可預覽加密備份。JSON、CSV、HTML 儲存後都會讀回比對。匯出的離線 HTML 只有程式，備份帳本請選 JSON。Android 可從系統文件選擇器指定已登入的雲端硬碟。匯入前會在裝置保留未加密快照，可從備份頁移除。
- 此版本只載入當前介面，21 張內建圖按需解碼。行情與匯率需連網。原生端允許指定行情與匯率路徑，另允許使用者啟用的加密同步透過 `/api/v8/vault` 傳送帶授權標頭的請求。外部行情查詢可能附帶股票代號。
- 三套介面的「常用工具」提供原地登記、歷史版本、年度 PDF、設定與更新。自動備份需自行開啟，在 App 停留前景時執行。歷史版本存在本機，請另存 JSON 並妥善保管。
- 年度 PDF 透過 Android 系統列印。只將已選報表的文字交給原生端，預覽與儲存不會擷取目前開啟的背景畫面。按「檢查更新」才會向 GitHub 查詢版本，不會附上帳本。

## 重新建置

使用 Node 22.13 以上、Python 3.10 以上、JDK 21、SDK API 36 和 Build Tools 36.0.0。設定 `JAVA_HOME` 和 `ANDROID_HOME`。以下指令從 `sites-source` 開始。Windows 使用 `gradlew.bat`。

1. 準備 [正式版離線檔](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.4-desktop.2/SalaryMate_v8.7.4_offline.html)，執行 `node scripts/prepare-android-874.mjs /path/to/SalaryMate_v8.7.4_offline.html`。若已附上 `releases/web/v8.7.4/SalaryMate.html`，省略路徑即可核對。正式離線檔 SHA-256 必須為 `b3dcfeffd9ac714d653c654005c95627ebdee0ba21a886677dee5f02b8f866d1`。
2. 在 `native-android` 執行 `npm ci --ignore-scripts`、`npm run android:sync`、`npm run android:check`。建置程式會核對離線版雜湊、介面結構和程式安全政策，並產生 Android 資源清單。
3. 在 `native-android/android` 執行 `./gradlew :app:assembleDebug :app:testReleaseUnitTest :app:lintRelease`。測試版僅供獨立測試，禁止作為正式更新發布。
4. 正式簽章透過本機安全環境提供 `SALARYMATE_KEYSTORE_FILE`、`SALARYMATE_KEY_ALIAS`、`SALARYMATE_STORE_PASSWORD` 和 `SALARYMATE_KEY_PASSWORD`。密碼和簽章備份不得放進 Git、報告、APK 或網站。Gradle 會核對新版憑證指紋 `258b708bf3925bd85757e675e5dfdb5991533ec6019ff12b172650c11b77cb3a`。
5. 在同一目錄執行 `./gradlew :app:assembleRelease :app:testReleaseUnitTest :app:lintRelease --no-daemon`。輸出檔在 `app/build/outputs/apk/release/app-release.apk`。
6. 回到 `sites-source`，以 `python scripts/verify-android-apk.py /path/to/app-release.apk /path/to/report.json --legacy-apk /path/to/SalaryMate_v7.7.8_Android_build2.apk` 核對簽章、來源、資源雜湊、版本碼及 ZIP 對齊。
7. 先在隔離裝置確認新舊套件能同時保留。在舊版匯出測試帳本、匯入新版、再次匯出，核對原資料及重啟結果。以同一新套件的較低版本碼 APK 作為 `--baseline-apk` 另驗證同簽章更新，不能將舊套件當成可直接更新的來源。最後比對實際下載的 SHA-256。

## 瀏覽器回歸

使用獨立測試目錄安裝 `playwright-core` 和 Chrome，將 APK 中的 `assets/public` 解到獨立資料夾。以下以 `<src>` 代表本專案 `sites-source` 的絕對路徑，以 `<new>`、`<old>` 代表各版本的解包目錄。

- `node <src>/tests/v871/browser.mjs <new> bonus results`，先設定環境變數 `SM_TEST_VERSION=8.7.4`，另測 `annual`、`history` 與 `all`。
- `node <src>/tests/android871/migrate.cjs <new> <src>/tests/android871/legacy-export.json results`，用舊版 App 實際匯出的合成帳本驗證首次搬移、各介面還原、加密、取消與損毀檔案。
- `node <src>/tests/android871/upgrade.cjs <old> <new>`，驗證儲存格式相容性及重啟，這項測試模擬相同 WebView 儲存空間，手機的兩個套件仍然分開。若來源為薪伴 v8.7.1～v8.7.3，請在命令末尾附加對應版本 `8.7.1`、`8.7.2` 或 `8.7.3`。
- `node <src>/tests/android871/bridge.cjs <new> <old> results`，分別使用 R101、v5.0.0 及 v5.3.2，測試舊資料、檔案選擇、加密備份與返回鍵。將 `<old>` 設為 `-` 可改測新建帳本與全勤、夜班津貼。
- 執行 `:app:assembleDebugAndroidTest` 產生 Android 測試套件。只在指定的隔離測試機安裝偵錯版與測試套件，使用 `adb -s <serial> shell am instrument -w com.sparcgx.salarymate.debug.test/androidx.test.runner.AndroidJUnitRunner` 測試套件識別、檔案分享、加密備份與舊版 SQLite。

瀏覽器測試會攔截外部要求，使用合成資料和模擬文件服務。Android 端須另外測試系統文件選擇器及實際安裝流程。
