# 薪伴 SalaryMate v8.7.2

跨平台工具更新與驗收報告　·　2027 年 1 月 1 日

5.0、6.0、7.0 都能在目前介面操作五項工具。開啟工具、取消編輯或完成備份，不必切回 5.0。三套介面共用目前裝置與儲存位置的帳本。

## 如何開始

6.0 選「年度設定」，7.0 選「年度與設定」（手機顯示「設定」），進入「系統與下載」即可找到「常用工具」或「桌面工具」。窄螢幕可橫向滑動分類。5.0 從設定頁開啟，桌面版也保留原生選單。

| 工具 | 這次可以直接做的事 |
| --- | --- |
| 快捷登記 | 沿用薪資、加班、請假與股票交易表單。離開前會提醒尚未儲存的編輯。 |
| 自動備份與歷史版本 | 立即備份、查看舊版本、還原或合併。自動備份需自行啟用。 |
| 年度 PDF | 選公司、年度、截止月份，指定依計薪月或給付日統計。 |
| 設定 | 自訂備份間隔、保留份數和快捷鍵。行動與網頁版可設定首頁入口。 |
| 更新中心 | 查看版本、檢查更新、開啟下載頁。桌面版還可安裝及回復內容包。 |

## 正式下載

[開啟正式站](https://salarymate.sparcgx2420.chatgpt.site)　·　[Windows x64](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-desktop.1/SalaryMate_v8.7.2_win_x64.exe)　·　[Mac Apple Silicon](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-desktop.1/SalaryMate_v8.7.2_mac_arm64.dmg)　·　[Android APK](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-android.1/SalaryMate_v8.7.2_Android.apk)

[單一離線 HTML](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-desktop.1/SalaryMate_v8.7.2_offline.html)　·　[桌面內容更新包](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-desktop.1/SalaryMate_v8.7.2_content.smupdate)　·　[更新資訊 JSON](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-desktop.1/SalaryMate_v8.7.2_content.json)　·　[Android 安裝說明](https://salarymate.sparcgx2420.chatgpt.site/downloads/android/)

## 更新前請留一份 JSON

請先將帳本匯出到獨立位置，更新後核對公司、薪資與投資筆數。切換瀏覽器、HTML 檔案路徑、裝置或 Android 套件，可能使用不同的儲存空間。本機歷史版本無法替代跨裝置備份。

[保留的 v8.7.1 桌面與 HTML](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.1-desktop.2)　·　[保留的 v8.7.1 APK](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.1-android.2)

---

# 五個環境的測試結果

使用合成帳本與隔離的測試設定，涵蓋三套介面和各平台支援的操作。下表每列都已通過。各欄是不同檢查單位，沒有合併為單一測試總數。

| 環境 | 功能 | 歷史版本 | 排版組合 | 測試寬度（像素） |
| --- | --- | --- | --- | --- |
| 正式網頁環境 | 36 | 24 | 12,000 | 320、390、768、1024、1440 |
| 單一離線 HTML | 36 | 24 | 12,000 | 320、390、768、1024、1440 |
| Android 內容 | 36 | 24 | 12,000 | 320、390、768、1024、1440 |
| Windows 內容 | 39 | 15 | 9,600 | 480、768、1024、1440 |
| Mac 內容 | 39 | 15 | 9,600 | 480、768、1024、1440 |
| 合計 | 186 | 102 | 55,200 | 全部通過 |

## 排版與操作

Chrome 159 模擬桌機、平板、手機尺寸，逐一切換 10 種風格與 16 種漸層。每個尺寸檢查 3 套介面 × 5 個工具 × 160 組外觀，共 2,400 組。桌面版另測 480 像素窄視窗。

檢查頁面和面板是否橫向溢出、按鈕文字是否裁切、控制項是否重疊。這是瀏覽器版面量測，另有原生啟動與 Android 模擬器操作。實體手機、所有字型及各廠牌縮放設定仍有差異。

## 備份、權限與失敗處理

- Windows、Mac 使用指定資料夾。變更資料夾後需重新開啟自動備份，可設定全域快捷鍵。
- 網頁、離線 HTML、Android 在前景執行排程，歷史版本存在目前瀏覽器或 App。清除本機資料也會清掉歷史。頁面快捷鍵需要鍵盤。
- 間隔可選 5、15、60 分鐘，保留 10、30、60 份。測試無變更時略過、變動後新增及連續 12 次寫入只留最新 10 份。
- 測試損壞備份、中止寫入、儲存空間不可用、其他視窗已修改、取消合併及確認還原。桌面另驗證清除帳本後仍保留外部備份。

## 既有模組

22 組既有測試腳本全部正常結束。包含薪資、排班、加班、試算、股息、投資與配置、現金流、OCR、同步、還原、提醒、跨介面選擇、年終及年度所得。另有 6 項備份、11 項下載路由、2 項整合測試及 1 項正式站連線政策測試。

---

# 年終獎金與跨年度所得

本版沿用 v8.7.1 的計算。以月薪制測試公司為例，本薪 34,000 元加伙食津貼 3,000 元，預設基準為 37,000 元。經常性全薪 43,000 元、本薪 34,000 元與自訂金額仍可選擇，切換公司會各自記住設定。

## 六組試算均符合預期

以下為境內居住者非每月給付薪資的測試，假設當月投保金額 43,900 元、同年度同投保單位先前獎金為 0。金額單位為新臺幣元，未扣其他個別款項。

| 月數 | 稅前獎金 | 預扣所得稅 | 補充保費 | 實領試算 |
| --- | --- | --- | --- | --- |
| 0.5 | 18,500 | 0 | 0 | 18,500 |
| 1 | 37,000 | 0 | 0 | 37,000 |
| 1.5 | 55,500 | 0 | 0 | 55,500 |
| 2 | 74,000 | 0 | 0 | 74,000 |
| 2.5 | 92,500 | 4,625 | 0 | 87,875 |
| 3 | 111,000 | 5,550 | 0 | 105,450 |

## 預扣與補充保費

2026、2027 年測試採單次給付 90,501 元起按全額預扣 5%。測試邊界為 90,500 元扣 0 元、90,501 元扣 4,525 元、90,520 元扣 4,526 元。預扣金額與最終結算稅額可能不同。[財政部扣繳說明](https://www.etax.nat.gov.tw/etwmain/tax-info/understanding/tax-q-and-a/national/individual-income-tax/withheld-rule/rule/n3x6znM)、[116 年度扣繳表第 1 頁](https://www.dot.gov.tw/singlehtml/ch_313?cntId=e0b58bf8365b46069b38672f16e99d41)

在本例，補充保費門檻為 43,900 × 4 ＝ 175,600 元。另測先前獎金 106,600 元、本次 74,000 元，超過門檻 5,000 元，按 2.11% 四捨五入為 106 元。計費基礎以當次獎金及單次 1,000 萬元為限。[健保署公式](https://www.nhi.gov.tw/ch/cp-4516-74b0f-2613-1.html)、[獎金案例](https://www.nhi.gov.tw/ch/cp-2489-1e757-3151-1.html)

## 2026 年 12 月計薪，2027 年 1 月 5 日給付

單一薪資紀錄應發 144,300 元，已含獎金 92,500 元。按給付日統計，2026 年計入 0 元，2027 年計入 144,300 元。應稅試算 141,100 元，薪資實領 137,575 元。按計薪月查看仍列入 2026 年 12 月，未入帳試算不重複列計。[財政部發放年度說明](https://www.mof.gov.tw/singlehtml/384fb3077bb349ea973e7fc6f13b6974?cntId=2bf58144ed86420baeb67a3ec69cbadc)

---

# Windows 與 Apple Silicon

## 原生應用程式

| 平台 | 安裝與啟動 | 三套介面原生功能 |
| --- | --- | --- |
| Windows x64 | Windows Server 2022 執行安裝包，啟動程式並確認 8 秒後仍在執行。 | 15 次工具選單操作、3 份 PDF、3 次備份紀錄均成功。 |
| macOS ARM64 | macOS 15 驗證並掛載 DMG，檢查程式簽章與 app.asar 一致性，在 ARM64 主機啟動並確認運行 10 秒。 | 15 次工具選單操作、3 份 PDF、3 次備份紀錄均成功。 |

實際安裝包測試與下方的服務測試分開執行。Windows EXE 未使用發行者程式碼簽章。Mac 版採臨時簽章，未經 Apple 公證。系統開啟前可能顯示警示，請先核對來源與檔案雜湊。

## 正式內容包升級及回復

使用兩版 GitHub 正式內容包、公開發行清單及更新服務，在隔離的 Windows 測試目錄中執行兩種平台設定。對話框由測試程式回應，重啟採重新建立服務的方式驗證。

- Windows x64 設定從 GitHub 下載更新。Mac ARM64 設定選取已下載的完整更新包。兩者都找到正確的安裝檔及相容內容包。
- v8.7.1-desktop.2 → v8.7.2-desktop.1 → v8.7.1-desktop.2。每次安裝及回復前均先儲存並核對備份。啟動確認、再次檢查版本和回復均通過。
- 兩條路徑均保留原始執行環境，合成帳本逐位元組一致。更新包為 39,779,089 位元組，資料格式版本維持 15。

## 更新失敗保護

內容更新測試涵蓋損壞檔案、錯誤版本、檔案路徑越界、寫入中斷、異常關閉與回復。Windows 本機通過 18 項，另 1 項因沒有建立符號連結的權限而略過。macOS 執行同一套 19 項，全部通過且無略過。

[跨平台建置與發行紀錄](https://github.com/sparcgx/SalaryMate/actions/runs/53153935161)　·　[桌面正式發行頁](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.2-desktop.1)

---

# Android 覆蓋安裝與列印

## 哪些舊版可以直接更新

| 既有版本 | 建議做法 |
| --- | --- |
| 薪伴 v8.7.1，含 build 2 | 使用同一套件、同一把正式簽章。先匯出 JSON，再開啟新 APK 覆蓋安裝，不需解除安裝。 |
| v7.7.8 build 2 等舊套件 | 套件與簽章不同，可並存。先用舊版匯出 JSON，再到薪伴匯入，核對資料完整後再決定是否移除舊版。 |

## 正式 APK

薪伴 SalaryMate 延用青綠薪資單與金幣圖示。套件為 com.sparcgx.salarymate，版本代碼 8070201，最低 Android 7.0，目標 API 36。

核對 APK v2 簽章、16 KB 對齊、31 個內含資源與離線網頁來源。GitHub 直接下載、正式站下載及分段重組的雜湊一致。公開發行工作只重組並驗證已簽署的 APK，未再簽署。

簽署憑證 SHA-256

`258b708bf3925bd85757e675e5dfdb5991533ec6019ff12b172650c11b77cb3a`

## 覆蓋安裝與舊資料

LDPlayer 9 專用測試環境使用 Android 9（API 28），由 8070102 覆蓋至 8070201，應用程式使用者識別及首次安裝時間不變。重新匯出後核對 356 個合成資料值，差異 0 項。比較排除版本號、更新時間和匯出資訊。6.0 更新中心也實際查到 v8.7.2。

44 項 Android 整合腳本檢查、11 項 Release 單元測試、12 項裝置測試及 Release Lint 通過。另測加密匯入、取消、損壞檔、舊版選單與跨年資料。未在實體手機進行覆蓋安裝。

## 年度報表

修正 Android 原生列印誤帶設定頁的情況，改以報表資料建立 PDF。保存的 2026 年合成報表共 1 頁，1 月 41,600 元及 12 月 137,575 元，合計 179,175 元。另檢查橫直向、長文字、大額數字及全年 12 個月份。[Android 列印文件](https://developer.android.com/training/printing/custom-docs)

---

# 網頁、離線與歷史資料

## 已發布版本的查驗

在正式站與從 GitHub 下載的單一 HTML，各從 5.0、6.0、7.0 開啟五項工具。每種組合都能在原頁面完成操作、查到公開版本 8.7.2、重新載入並讀回帳本。檢查更新需連線，網頁與離線版僅在按下查詢後向公開版本檔發出一次 GET，沒有附帶帳本、Cookie 或來源頁網址。

正式站透過兩組帳本各做 9 次離線啟動與切換，共 18 次。另以本機重現舊快取升級，v8.7.1 到新版本兩組共 18 次，初版 v8.7.2 到修正快取政策再 9 次。所有結果都保留原始帳本，未出現連線政策錯誤。

## 資料保留的比對方式

先保留瀏覽器原生讀取方法，避免把不同介面的顯示格式當成儲存內容。使用兩家公司的測試資料，涵蓋 4 筆歷史薪資、2 筆年終試算及 5 筆股票交易。六種環境與介面組合在每日快照建立後均另做測試，逐一核對 11 組欄位及重新載入前後的原始帳本。

v8.7.1 和 v8.7.2 的 6.0、7.0 都會在舊帳本第一次寫入每日快照時補齊缺少的來源、行情欄位。月薪公司未用的時薪 0 會補為 220，按日請假未用的自訂時數 0 會補為 8。原本已填的時薪 317 元、派遣時薪 275 元及請假 2.5 小時均保留。兩版相同介面載入的資料一致，沒有改算歷史薪資或已存年終。

## 發布過程及修正

首次發行作業遇到 GitHub 草稿尚未可用，重試發布工作後成功，安裝檔未重建。正式網址複驗另發現伺服器連線政策擋住版本查詢。修正後僅將公開版本檔加入可連線清單，並更新快取程式，沒有授權該來源載入腳本。

若先前已開過 v8.7.2 而仍看到查詢失敗，請先儲存編輯，再關閉其餘分頁並重新開啟。請保留網站資料。離線 HTML 在換檔前先另存 JSON，避免因檔案路徑不同找不到原帳本。

[正式網站](https://salarymate.sparcgx2420.chatgpt.site)　·　[Android 下載備援頁](https://sparcgx.github.io/SalaryMate/apk/)　·　[公開版本檔](https://raw.githubusercontent.com/sparcgx/SalaryMate/stable/v4.2.0-web/versions.json)

---

# 正式檔案與校驗碼

下載後可用 SHA-256 比對下列數值。檔案大小以位元組計算，完整檔名與雜湊均可複製。Android 使用獨立校驗清單。

[SalaryMate_v8.7.2_win_x64.exe](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-desktop.1/SalaryMate_v8.7.2_win_x64.exe)　·　148,242,426 位元組

`98481f251dca3052c5eb2e564004530c873935d648ce14c642cdd278dc7e6db0`

[SalaryMate_v8.7.2_mac_arm64.dmg](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-desktop.1/SalaryMate_v8.7.2_mac_arm64.dmg)　·　165,788,433 位元組

`25532ac8450797790d35adbf9a051206d599719c6055f712b452e29da1d9b286`

[SalaryMate_v8.7.2_content.smupdate](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-desktop.1/SalaryMate_v8.7.2_content.smupdate)　·　39,779,089 位元組

`b1216209e764eed7e3d323a58d8e0dfc9c37f0ab9772e302944df84d2f37106b`

[SalaryMate_v8.7.2_content.json](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-desktop.1/SalaryMate_v8.7.2_content.json)　·　489 位元組

`905d14c2d1e7c8d96e19269fbc40b85d2d66a2c758195542935a1d86c87eb9cf`

[SalaryMate_v8.7.2_offline.html](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-desktop.1/SalaryMate_v8.7.2_offline.html)　·　11,495,945 位元組

`374855f064d6494754c4292eee758104141ea9a8e3ae943d1107705036086d58`

[SalaryMate_v8.7.2_Android.apk](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-android.1/SalaryMate_v8.7.2_Android.apk)　·　31,786,749 位元組

`0a06c1cb27f4a4e9ac4932a8813438a7a3c7a86852c4fb0df619c7b3813cd37f`

## 公開來源

[桌面與 HTML 校驗清單](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-desktop.1/SHA256SUMS.txt)　·　[Android 校驗清單](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-android.1/SHA256SUMS.txt)　·　[應用程式建置原始碼](https://github.com/sparcgx/SalaryMate/commit/a8ed7a0deb688e5dd64b77a92ca9d485978b6b58)　·　[GitHub 分支](https://github.com/sparcgx/SalaryMate/tree/dev/v5.0.0-dev.2)

正式站重新讀回 14 個項目，包含 v5.3.2、v7.7.8 build 2、兩個 v8.7.1 APK、當前 APK、兩版 HTML、安裝頁資源、首頁、快取及健康檢查。GitHub 的 v8.7.1 build 2 五份桌面與 HTML 檔案也逐一比對原檔，完全相符。

網站最後修正僅調整正式站的版本查詢與快取。EXE、DMG、APK、離線 HTML 和內容更新包保持本頁所列原檔。
