# SalaryMate

## v8.7.4 封裝 2 · 台美股查價與上櫃歷史行情

[開啟正式網站](https://salarymate.sparcgx2420.chatgpt.site/) · [桌面與離線版發行頁](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.4-desktop.2) · [Android 發行頁](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.4-android.2) · [完整測試報告](sites-source/release-evidence/v8.7.4/) · [PDF](sites-source/release-evidence/v8.7.4/SalaryMate_v8.7.4_Test_Report.pdf) · [測試與建置說明](sites-source/tests/v874/README.md)

| 平台 | 下載 |
| --- | --- |
| Windows x64 | [EXE 安裝包](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.4-desktop.2/SalaryMate_v8.7.4_win_x64.exe) |
| Mac M 系列 | [ARM64 DMG](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.4-desktop.2/SalaryMate_v8.7.4_mac_arm64.dmg) |
| 薪伴 Android | [APK](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.4-android.2/SalaryMate_v8.7.4_Android_build2.apk) · [更新與搬移帳本](https://salarymate.sparcgx2420.chatgpt.site/downloads/android/) |
| 單一離線網頁 | [HTML](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.4-desktop.2/SalaryMate_v8.7.4_offline.html) |
| 桌面內容更新 | [在桌面更新中心匯入 .smupdate](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.4-desktop.2/SalaryMate_v8.7.4_content.smupdate) |

- **上櫃歷史收盤**　在 5.0、6.0、7.0 開啟「股票投資 → 智慧分析」。先以櫃買中心日報建立走勢，後續按交易日補入。仍可使用交易所月報與 FinMind 備援，缺價不補零。圖表使用未還原收盤價。
- **台美股更新**　分批取得報價，相同查詢可共用資料。單一來源逾時保留其餘已完成的報價，只對缺少的項目補查。手動維護的價格、薪資和交易紀錄維持原樣。
- **合併備份**　5.0 再次匯入同一份備份時，不再重複加入缺少識別碼、內容相同的年終設定。已有紀錄和不同內容均會保留。
- **更新與備份**　安裝前建議匯出 JSON。薪伴 v8.7.1～v8.7.3 及 v8.7.4 封裝 1 可直接安裝新版 APK。v7.7.8 及更早版本使用不同套件，請留著舊版，匯出後再於薪伴匯入。Windows 安裝包未經發行者簽章，Mac 採臨時簽章，未經 Apple 公證。

更新即時行情需要網路。遇休市或來源暫未發布時，請核對畫面標示的交易日期。[上櫃資料來源與授權](sites-source/tests/v874/README.md#上櫃資料來源與授權) · [桌面檔案校驗碼](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.4-desktop.2/SHA256SUMS.txt) · [Android 校驗碼](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.4-android.2/SHA256SUMS.txt)

保留封裝 1 的[桌面與離線版](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.4-desktop.1)及 [Android APK](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.4-android.1)。

## v8.7.3 智慧分析與持股風險

[開啟正式網站](https://salarymate.sparcgx2420.chatgpt.site/) · [桌面與離線版發行頁](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.3-desktop.1) · [Android 發行頁](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.3-android.1) · [測試與建置說明](sites-source/tests/v873/README.md)

| 平台 | 下載 |
| --- | --- |
| Windows x64 | [EXE 安裝包](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.3-desktop.1/SalaryMate_v8.7.3_win_x64.exe) |
| Mac M 系列 | [ARM64 DMG](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.3-desktop.1/SalaryMate_v8.7.3_mac_arm64.dmg) |
| 薪伴 Android | [APK](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.3-android.1/SalaryMate_v8.7.3_Android.apk) · [更新與搬移帳本](https://salarymate.sparcgx2420.chatgpt.site/downloads/android/) |
| 單一離線網頁 | [HTML](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.3-desktop.1/SalaryMate_v8.7.3_offline.html) |
| 桌面內容更新 | [在桌面更新中心匯入 .smupdate](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.3-desktop.1/SalaryMate_v8.7.3_content.smupdate) |

在 5.0、6.0、7.0 開啟「股票投資 → 智慧分析」，選擇股票或 ETF。手機 5.0 可左右滑動「投資功能」頁籤列找到「智慧分析」。

- **逐日看走勢。** 切換 20、60 或 120 個交易日，查看收盤價、均線和回落圖。用觸控、滑鼠或左右鍵選取日期，亦可加入第二檔標的比較。
- **核對風險。** 同一檔持股會跨帳戶合計，依既有集中度門檻提示。可分別試算下跌 5%、10% 和 20% 時，這個部位對持股總市值的影響。
- **看懂資料限制。** 過期報價、近期缺價、同日價格衝突或疑似價格斷點會顯示原因並暫停方向判讀。走勢使用未還原收盤價，未包含配息。自動報價只寫入相關行情欄位，保留舊薪資與交易紀錄。
- **減少重複等待。** 切換期間直接重繪。可選擇在裝置保存最近 8 檔的公開收盤資料，保存期限 30 天。預設關閉，取消勾選即可清除。離線仍可查看已保存的歷史走勢。

更新前建議匯出完整備份。薪伴 Android v8.7.1 與 v8.7.2 可直接更新，v7.7.8 及更早的不同套件請先匯出再匯入。Windows 未經發行者簽章，Mac 採臨時簽章且未經 Apple 公證。

## v8.7.2 跨平台常用工具

[開啟正式網站](https://salarymate.sparcgx2420.chatgpt.site/) · [桌面與離線版發行頁](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.2-desktop.1) · [Android 發行頁](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.2-android.1) · [測試與建置說明](sites-source/tests/v872/README.md)

| 平台 | 下載 |
| --- | --- |
| Windows x64 | [EXE 安裝包](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-desktop.1/SalaryMate_v8.7.2_win_x64.exe) |
| Mac M 系列 | [ARM64 DMG](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-desktop.1/SalaryMate_v8.7.2_mac_arm64.dmg) |
| 薪伴 Android | [APK](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-android.1/SalaryMate_v8.7.2_Android.apk) · [更新與搬移帳本](https://salarymate.sparcgx2420.chatgpt.site/downloads/android/) |
| 單一離線網頁 | [HTML](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-desktop.1/SalaryMate_v8.7.2_offline.html) |
| 桌面內容更新 | [在桌面更新中心匯入 .smupdate](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.2-desktop.1/SalaryMate_v8.7.2_content.smupdate) |

在 5.0、6.0、7.0 的「設定 → 系統與下載」開啟工具，或從首頁快速登記。桌面版也可用上方選單。開啟或關閉工具都會保留目前介面。

- 快捷登記沿用原本的薪資、加班、請假及股票交易表單。
- 備份與歷史版本可以預覽還原、比對合併，或另存 JSON。桌面版沿用指定的資料夾。網頁、離線 HTML 與 Android 可選擇開啟前景自動備份，歷史版本保留在目前裝置。
- 年度 PDF 可選公司、年度、截止月份，按計薪月或給付日統計已登記的薪資。桌面版直接存檔，其他平台使用系統列印。
- 各平台提供適合該裝置的設定和更新。檢查公開版本不會上傳帳本。

**更新前請先另外匯出完整備份。** 清除網站資料、換瀏覽器、移動離線檔或移除 App，都可能使原本的本機歷史版本無法存取。Windows 安裝包未經發行者簽章，Mac 版為臨時簽章且未經公證。

薪伴 v8.7.1 封裝 1、2 可直接覆蓋更新。v7.7.8 及更早 Android 版本仍可並存，請保留舊 App，先匯出再匯入新版。[v8.7.1 桌面與離線檔](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.1-desktop.2)及 [Android 舊檔](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.1-android.2)仍可下載。

## v8.7.1 年終獎金試算修正

[開啟正式網站](https://salarymate.sparcgx2420.chatgpt.site) · [下載桌面安裝包、內容更新與離線 HTML](https://github.com/sparcgx/SalaryMate/releases/latest) · [瀏覽器驗收](sites-source/tests/v871/README.md)

### 薪伴 SalaryMate Android v8.7.1 封裝 2

[下載簽署 APK](https://salarymate.sparcgx2420.chatgpt.site/downloads/SalaryMate_v8.7.1_Android_build2.apk) · [官方搬移說明](https://salarymate.sparcgx2420.chatgpt.site/downloads/android/) · [GitHub 下載頁](https://sparcgx.github.io/SalaryMate/apk/) · [SHA-256](sites-source/releases/android/v8.7.1-build2/SHA256SUMS.txt) · [舊版 v7.7.8 封裝 2](https://salarymate.sparcgx2420.chatgpt.site/downloads/SalaryMate_v7.7.8_Android_build2.apk)

已安裝 [薪伴封裝 1](https://salarymate.sparcgx2420.chatgpt.site/downloads/SalaryMate_v8.7.1_Android.apk) 可直接更新，使用原本的帳本。封裝 2 保留月薪制原有的零工時，避免儲存投資快照時誤填 174 小時。

Android 7.0 以上，請認明青綠底的薪資單與金幣。新版使用新簽章與套件 `com.sparcgx.salarymate`，能與舊版並存。**請保留舊 App，先匯出完整 JSON 或加密備份。** 帳本不會自動轉移。在新版選「從舊版匯入備份」，依預覽確認還原，再核對公司、出勤、薪資、年終和投資。若兩邊都有紀錄，請先分別備份，完整還原會取代新版帳本。[詳細步驟與建置方式](sites-source/native-android/README.md)

### 共同試算規則

先匯出完整備份。三套介面共用帳本，新試算預設依公司本薪加伙食津貼計算。可改用經常性全薪或本薪，5.0 另保留自訂金額。5.0 按「儲存本年度試算」記住設定，6.0 與 7.0 自動儲存。已存年度優先採用原設定。

預計給付日預設為所選年度的 12 月 31 日。若隔年才領取，請改為實際日期，核對當月健保投保額及同一投保單位當年先前已發的獎勵性獎金。估算不會自動入帳。報稅統計採薪資單入帳日，空白時採計薪年月。原月薪分析仍以計薪月為準。

在乾淨的 `sites-source/native-desktop` 目錄用 Node 24 執行 `node ../scripts/desktop-871.mjs`，即可從已校驗的舊版素材重建離線網頁。桌面建置、測試及套件驗證見 [發版流程](.github/workflows/release-871.yml)。此分支的原始碼以 `sites-source` 內的分版建置腳本為準。

## 歷史版本 v4.3.2 Web Stable（2026-09-30）

- [GPT 工作站／正式網站](https://salarymate.sparcgx2420.chatgpt.site)
- [GitHub Pages](https://sparcgx.github.io/SalaryMate/)
- [發布紀錄與驗證範圍](RELEASE_GATE_v4.3.2-web_STABLE.md)

由使用者驗收 PASS 的 RC.3 晉升，保留月結核對、複製上月預覽、補休管理、年度同期比較與報表，以及手機搜尋列和橫向操作按鈕修正。正式晉升僅變更版本識別。

自動驗證：61 項測試與 6 項來源檢查 PASS。薪資資料保存在目前瀏覽器／裝置；Schema 13，儲存鍵 `salarymate_v310_state`。

Stable／Freeze：`stable/v4.3.2-web`、`freeze/v4.3.2-web`。歷史版本與驗證資料保留於 release-evidence。

本次僅為 Web／PWA Stable。Android／iOS 原生 Gate 與原生故障注入仍為 UNVERIFIED；原生資料安全 BLOCKER 仍為 OPEN。
