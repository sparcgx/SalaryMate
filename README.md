# SalaryMate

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
