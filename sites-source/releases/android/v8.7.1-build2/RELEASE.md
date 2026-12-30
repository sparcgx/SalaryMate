# 薪伴 SalaryMate v8.7.1 Android 封裝 2

[簽署 APK](https://salarymate.sparcgx2420.chatgpt.site/downloads/SalaryMate_v8.7.1_Android_build2.apk) · [官方搬移說明](https://salarymate.sparcgx2420.chatgpt.site/downloads/android/) · [GitHub 下載頁](https://sparcgx.github.io/SalaryMate/apk/) · [舊版 v7.7.8 封裝 2](https://salarymate.sparcgx2420.chatgpt.site/downloads/SalaryMate_v7.7.8_Android_build2.apk) · [桌面版與離線 HTML](https://github.com/sparcgx/SalaryMate/releases/latest)

## 從薪伴封裝 1 更新

已安裝 [v8.7.1 封裝 1](https://salarymate.sparcgx2420.chatgpt.site/downloads/SalaryMate_v8.7.1_Android.apk) 的使用者，先備份再直接安裝封裝 2。兩個封裝使用相同套件、簽章與儲存來源。已更新的帳本無須再次匯入。封裝 2 修正背景投資快照寫入時，6.0 和 7.0 會把月薪制零工時改成 174 小時的問題。既有紀錄不會被回推改寫。

## 從 v7.7.8 或更早版本搬移

舊簽章已遺失。新版改用新套件與簽章，兩個 App 可並存，資料各自儲存。安裝前請保留舊 App，匯出完整 JSON 或加密備份，並確認檔案可讀。請勿先移除舊版或清除資料。

進入有青綠薪資單與金幣圖示的「薪伴 SalaryMate」，按「從舊版匯入備份」或到 5.0「設定 → 備份」。手機可左右滑動分類列。在空白新帳本檢查預覽及差異，依提示確認還原。若已有資料，請將兩邊分別備份，再決定是否合併。完整還原會取代新 App 的本機帳本及偏好。

核對公司、薪資、加班、請假、歷史年終和投資交易。5.0 預覽列出經典設定，快速試算需在 6.0 或 7.0 核對。後續版本若延續新版套件及簽章，即可直接更新。[建置、匯入及安全設定說明](../../../native-android/README.md)

## 變更與驗收

- 三套介面使用相同的 v8.7.1 年終試算。新設定預設使用公司本薪加伙食津貼。保留經常性全薪、本薪及 5.0 的自訂功能。既存紀錄優先，各公司分別記憶。
- 以 34,000 元本薪加 3,000 元伙食津貼驗收，0.5 至 3 個月每半個月的稅前獎金依序為 18,500、37,000、55,500、74,000、92,500、111,000 元。
- 以合成帳本驗證 2026 年 12 月計薪、2027 年 1 月 5 日入帳。已付獎金歸入給付年，未入帳試算不計入所得。
- Android 9 模擬器實測 8070101 原地更新至 8070102。冷啟動後以系統文件選擇器匯出合成帳本，舊版 356 個原欄位與封裝 1 的 364 個欄位均相符，排除版本、時間和匯出資訊。舊版 7070802 仍可單獨開啟。
- 通過 44 項 Android 整合檢查、11 項單元測試、10 項原生模擬器測試和 18 項年終及年度引擎測試。以 Chromium 驗證與簽署 APK 位元相同的網頁資源，執行三介面驗收、舊版回歸、10 款風格和 16 款配色。Android Lint 為 0 錯誤、19 項提示。未實測實體手機、平板、雲端帳號或生物辨識硬體。

## 檔案識別

- Android 7.0 以上，套件 `com.sparcgx.salarymate`，版本碼 `8070102`。
- APK 共 31,753,869 位元組。[SHA-256](SHA256SUMS.txt) 可用來核對完整下載。
- 公開簽署憑證 SHA-256 為 `258b708bf3925bd85757e675e5dfdb5991533ec6019ff12b172650c11b77cb3a`。簽署私鑰沒有放入版本庫或建置服務。
