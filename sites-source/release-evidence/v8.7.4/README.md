# 薪伴 SalaryMate v8.7.4 封裝 2 行情驗收

[開啟正式站](https://salarymate.sparcgx2420.chatgpt.site/) · [九頁 PDF 測試報告](SalaryMate_v8.7.4_Test_Report.pdf) · [自動化測試與原始數據](results.json) · [建置紀錄](https://github.com/sparcgx/SalaryMate/actions/runs/53232520048) · [網站重建與複測](HOSTED.md)

2027 年 1 月 2 日完成正式站第 208 版、Windows x64、Mac ARM64、Android、單一網頁及桌面內容包驗證。5.0、6.0、7.0 均已更新。兩個發行標籤均指向 [`3c0b028c60518f001dd5622ac4d6263458761981`](https://github.com/sparcgx/SalaryMate/commit/3c0b028c60518f001dd5622ac4d6263458761981)。

## 上櫃主服務驗收

舊版在智慧分析查詢 6488、5274、8069 的歷史走勢時，五輪共 15 次 HTTP 503。最新報價在同一組測試仍可回應。新版先用核對過的櫃買收盤日報，再依日期回補，保留官方月報與 FinMind 備援。五輪 15 次都透過主服務取得 180 筆，成功回應中位數為 83 毫秒，逐日核對收盤價和事件欄位。

| 成功回應的中位數 | v8.7.3 | v8.7.4 封裝 2 |
| --- | ---: | ---: |
| 台股 3 檔報價 | 1286 ms | 342 ms |
| 美股 2 檔報價 | 393 ms | 193 ms |
| 台美股混合 7 檔報價 | 957 ms | 353 ms |
| 上市股歷史 | 115.5 ms | 196 ms |
| 美股歷史 | 109 ms | 123.5 ms |

以上是非交易時段的配對抽樣，兩版在不同時間執行。不同連線、快取或上游回應都會改變延遲。上市股與美股歷史中位數在該五輪較高。另交錯複測 0050、2330、AAPL、QQQ 各 12 次，共用與重建連線兩種模式均取得相同資料。逐次時間見 [results.json](results.json) 的 `measurements`、`twseSerial`、`twseFresh`、`usSerial` 及 `usFresh`。

## 資料正確性、相容性及限制

- 180 份日報涵蓋 1,043 個代號。對照來源檔 177,314 筆有效收盤價。另用上櫃個股月資料比對四檔共 720 筆，全部相符。8 檔各 180 筆日線，獨立重算每檔 15 項數值。價格未還原。
- 固定延遲的模擬測試各九輪，20 檔美股中位數縮短 55.0%，90 檔批次縮短 41.5%，40 檔部分缺價時請求從 22 次減至 3 次。數據與網路實測分開。
- 使用隔離帳本驗證 10 種風格、16 種漸層，共 11,040 組圖表、55,200 組工具面板。含 270 項智慧分析檢查、舊備份、手動報價、匯率、斷線重連、年終試算及 2026 → 2027 給付年度。
- 封裝 2 只在 5.0 合併時排除已有且完全相同的無識別碼年終設定。已存在的重複項與不同設定均保留。五平台三套介面共 15 組重複合併驗證通過。舊版與封裝 1 的重現紀錄見 `mergeProof`。
- Windows 和 Mac 分別通過 185 項發行測試，更新包 75 個檔案在兩端完全一致。驗證兩平台從 v8.7.3 或封裝 1 更新再回復。舊版測試在 Windows 因權限略過的符號連結案例已在 Mac 另跑的 19 項中通過。Windows 無發行者簽章，Mac 使用臨時簽章並未經 Apple 公證。
- Android 版本碼 8070402。44 項建置檢查、偵錯與正式版各 11 項單元測試、14 項裝置測試通過。靜態檢查 0 個錯誤、19 個既有警告。實際覆蓋安裝使用 Android 9 模擬器與合成帳本，未在實體手機上驗證。
- 站台切換時短暫回傳舊版快取，新 APK 一度為 404。核對封裝 2 的版本、快取與 11 個代管資源後才開始上述測量。完整下載及重新安裝均成功。公開站台 20 個項目、GitHub Pages 與版本資訊 10 個項目、兩條各八段的 APK 備援和 GitHub 14 個資產均通過。
- 本報告是發行當日快照。市場開盤、供應商異動、離線或所有來源不可用時，仍可能無法更新。請核對畫面標示的最後交易日。

## 檔案與舊版

[桌面、更新包與 HTML](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.4-desktop.2) · [Android](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.4-android.2) · [APK 與搬移說明](https://salarymate.sparcgx2420.chatgpt.site/downloads/android/) · [封裝 1 桌面與 HTML](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.4-desktop.1) · [封裝 1 APK](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.4-android.1)

| 發行檔 | SHA-256 |
| --- | --- |
| [SalaryMate_v8.7.4_win_x64.exe](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.4-desktop.2/SalaryMate_v8.7.4_win_x64.exe) | `6c6b1fa10946fd3f7e6cfd1b82c4adb6e6e49ae5891dd7bff77348f3fba3573d` |
| [SalaryMate_v8.7.4_mac_arm64.dmg](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.4-desktop.2/SalaryMate_v8.7.4_mac_arm64.dmg) | `2aa3c7344ebaf43fd48929782231213502e2f34a44942ecd1f49c60d3be0ffd8` |
| [SalaryMate_v8.7.4_Android_build2.apk](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.4-android.2/SalaryMate_v8.7.4_Android_build2.apk) | `fa47bb10a9b37f255f392c60fc6a60d6cb805d4d7113dd23307291a66305f172` |
| [SalaryMate_v8.7.4_offline.html](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.4-desktop.2/SalaryMate_v8.7.4_offline.html) | `b3dcfeffd9ac714d653c654005c95627ebdee0ba21a886677dee5f02b8f866d1` |
| [SalaryMate_v8.7.4_content.smupdate](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.4-desktop.2/SalaryMate_v8.7.4_content.smupdate) | `67415cba99c06a66740b41e45cca6c16191827463bd32a0815adaa3b9eda1a52` |
| [SalaryMate_v8.7.4_content.json](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.4-desktop.2/SalaryMate_v8.7.4_content.json) | `81dc5db7eaf095d0ad951f532a9832c19a1bfe8217716a8e3ce1edf7c5aa5d64` |

報告 PDF 的 SHA-256 為 `dfebcc53c3e940cbb492f383c987134ec253cf6c5c8b71d63d6d7eac9d91b5bf`。重建方式見[測試說明](../../tests/v874/README.md)。正式工作流程已核對封裝 2 的雜湊，發行之後的文件提交同步更正 Android 與測試說明的封裝 1 校驗碼。

資料來源為金融監督管理委員會證券期貨局／證券櫃檯買賣中心 2026 年「[上櫃股票收盤行情](https://data.gov.tw/dataset/11371)」。此開放資料依[政府資料開放授權條款](https://data.gov.tw/license)（Open Government Data License）進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。
