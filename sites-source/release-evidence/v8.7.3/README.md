# 薪伴 SalaryMate v8.7.3 智慧分析發行驗收

[正式站](https://salarymate.sparcgx2420.chatgpt.site/)　·　[桌面及單檔](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.3-desktop.1)　·　[Android](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.3-android.1)　·　[版本提交](https://github.com/sparcgx/SalaryMate/commit/a5346874212bb575e607d2ab471cc22a0f587f36)　·　[發行工作流程](https://github.com/sparcgx/SalaryMate/actions/runs/53188910123)

[下載完整九頁驗收報告 PDF](https://github.com/sparcgx/SalaryMate/raw/refs/heads/dev/v5.0.0-dev.2/sites-source/release-evidence/v8.7.3/SalaryMate_v8.7.3_Test_Report.pdf)

## 使用方式

從「股票投資 → 智慧分析」查看 20、60 或 120 日走勢與回落，點選或以方向鍵逐日查價。時間軸可切換均線，選擇第二檔才查詢比較行情。持股風險按同市場和代號合計，沿用自訂集中度門檻，提供 5%、10%、20% 跌幅試算。情境維持其他條件固定，不更動帳本。

- 台股與美股收盤以交易所所在地時間核對。缺價、過期、來源不完整、重大跳動或尚未累積足夠資料時會說明原因並暫停方向判讀。
- 正式站歷史查詢只送市場和代號，備援另需公開資料集和起始日。行情的裝置保存預設關閉，啟用後保存最近 8 檔、最長 30 天，可取消及清除。共用設備建議保持關閉。
- 薪伴 Android v8.7.1 及 v8.7.2 可直接更新。v7.7.8 等不同套件需匯出後再匯入。請先保留完整 JSON 備份。Windows 未使用發行者憑證，Mac 為 ARM64 臨時簽章，未經 Apple 公證。

## 計算與資料來源

[簡單均線](https://www.fidelity.com/learning-center/trading-investing/technical-analysis/technical-indicator-guide/sma)依 20 與 60 筆計算。N 日漲跌需要 N＋1 筆。[RSI 14](https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-indicators/relative-strength-index-rsi)採 Wilder 平滑。[年化歷史波動](https://www.macroption.com/historical-volatility-calculation/)採 20 個對數報酬樣本標準差乘 √252。[最大回落](https://admainnew.morningstar.com/directhelp/Glossary/Custom_Statistics/Maximum_Drawdown.htm)在近 60 筆追蹤先高後低的跌幅。圖表回落從所選區間重新計算，遇到斷點重設高點。

以收盤計價，價格未還原，不包含股息再投資及手續費。請併看[除權息](https://investoredu.twse.com.tw/FileSystem/eBook/%E9%99%A4%E6%AC%8A%E9%99%A4%E6%81%AF%E6%89%8B%E5%86%8A.pdf)、[台灣市場日曆](https://www.twse.com.tw/holidaySchedule/holidaySchedule?queryYear=116&response=html)與[美國市場日曆](https://www.nyse.com/trade/hours-calendars)。趨勢及波動提醒僅供研究，無法預測買賣結果。

100 組固定序列核對 1,500 個指標值。正式版另取四檔，以顯式平滑權重、線上樣本變異數及枚舉高低點交叉比對 60 個數值，容許絕對誤差小於 10⁻⁸。

| 代號 | 幣別 | 收盤日 | 筆數 | 核算項目 | 狀態 |
| --- | --- | --- | ---: | ---: | --- |
| [0050](https://www.twse.com.tw/zh/trading/historical/stock-day.html) | TWD | 2026-12-31 | 180 | 15 | ready |
| [2330](https://www.twse.com.tw/zh/trading/historical/stock-day.html) | TWD | 2026-12-31 | 180 | 15 | ready |
| [6488](https://finmind.github.io/tutor/TaiwanMarket/Technical/) | TWD | 2026-12-31 | 180 | 15 | ready |
| [AAPL](https://www.nasdaq.com/market-activity/stocks/aapl/historical) | USD | 2026-12-31 | 180 | 15 | ready |

### 行情交叉檢查

- 0050 與 2330 各 180 筆日期與收盤價均符合臺灣證券交易所資料。另比對公開桌面更新包的 9 個 API 檔案，以 Node.js 執行相同的桌面行情模組，直接取得 6488、2330、0050 的 540 筆完整收盤，交叉驗證 45 個指標值。
- 6488 的正式站上櫃歷史查詢回傳 503。網頁和離線單檔各自以 5.0、6.0、7.0 連網驗證，六次均自動使用 [FinMind](https://finmind.github.io/tutor/TaiwanMarket/Technical/) 並標示備援。每次都和直接取得的 [櫃買中心](https://www.tpex.org.tw/zh-tw/mainboard/trading/info/stock-pricing.html) 180 筆日期與收盤逐筆相符，另比對 15 項指標、120 筆回落圖及帳本。主來源當時未恢復，切換備援可能增加等待時間。
- AAPL 的 180 筆 Nasdaq 收盤與 [FinMind 美股](https://finmind.github.io/tutor/UnitedStatesMarket/Technical/) `Close` 逐日比較，179 筆完全一致。2026 年 10 月 23 日分別為 347.725、347.73 美元。程式以 Nasdaq 資料原始精度計算。共 720 筆中 719 筆原值相同，全部以小數點兩位比較時相符。

## 測試紀錄

上櫃月查詢部分失敗時，原主服務仍可能回傳片段，介面停判但無法切換備援。網站專用的[處理程式](../../server/hosted-history-873.mjs)現會在缺月時結束本次查詢，讓 App 從另一個來源取得獨立序列。驗證 20、63、84、106 筆缺漏、完整 180 筆及兩個來源均不可用等六種情境。網頁與單檔各三種介面共 36 組重播通過，另含[上櫃查詢測試 10 項](../../tests/hosted-history-873.test.mjs)。網站修正不影響已發布安裝檔的雜湊、簽章及桌面本機查價路徑。

5.0、6.0、7.0 沿用 10 種風格及 16 種配色。網頁、單檔、Android 驗收寬度為 320、390、768、1024、1440 px，桌面為 480、768、1024、1440 px。

| 瀏覽器環境 | 分析操作 | 報價保護 | 工具操作 | 備份 | 分析版面 | 工具版面 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 網頁 | 54 | 3 | 36 | 24 | 2,400 | 12,000 |
| 離線 HTML | 54 | 3 | 36 | 24 | 2,400 | 12,000 |
| Android | 54 | 3 | 36 | 24 | 2,400 | 12,000 |
| Windows | 54 | 3 | 39 | 15 | 1,920 | 9,600 |
| macOS | 54 | 3 | 39 | 15 | 1,920 | 9,600 |

- 桌面核心與舊版共 25 組。瀏覽器網頁及 Android 各執行完整舊版、年終、跨年和紀錄保留。年終預設本薪＋伙食津貼。測例 37,000 元乘 0.5～3 個月依序為 18,500、37,000、55,500、74,000、92,500、111,000 元。2026 年 12 月計薪且 2027 年 1 月 5 日給付時，依給付日列入 2027 年。
- 已限制每日快照、切換外觀及自動報價對儲存欄位的影響，並保留應更新的當日快照。併行期間曾發生載入和重整逾時，受影響測項依原門檻重跑通過。另測 45 次首次開啟或重新載入，載入事件最慢 1,308 毫秒。
- 固定 90 筆資料交替量測 7 輪，首次運算中位數由 6.093 降為 1.042 毫秒，重讀由 6.403 降為 0.0024 毫秒。Windows 本機 Node.js 的指標運算時間不包含網路或實體手機執行速度。
- 網站及單檔各完成三介面線上操作。PWA 離線重開本機 36 次、線上快取 18 次。Windows 符號連結測試因主機建檔權限略過，另由 macOS 零略過執行。
- Android Debug 與 Release 各 11 項單元測試，13 項裝置測試，44 項套件及橋接檢查，6 組移轉與相容性回歸。Lint 0 錯誤及 19 警告。Android 9 模擬器安裝 v8.7.1 兩個封裝、v8.7.2、v8.7.3。核對 364 個原有值無非預期差異，另存年報實測 5 個金額。未使用使用者資料或實體手機。
- GitHub 第一次分配 Mac 主機時遇到 ARM64 容量不足，該次取消且未發布。重試後完成 Windows x64 安裝及啟動，Apple Silicon 驗證並掛載 DMG。兩個原生版核對 5 項選單、備份、PDF 及 120 點回落圖。更新模組完成 v8.7.2 → v8.7.3 → v8.7.2，每條路徑都留下兩份備份，帳本相同。

## 成品

| 下載 | 位元組 | SHA-256 |
| --- | ---: | --- |
| [單檔 HTML](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.3-desktop.1/SalaryMate_v8.7.3_offline.html) | 11,525,917 | `0851bbb84eb9eb1e85e5c19a0a6d59850263164079db78f00255f5dee646b47a` |
| [Windows x64](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.3-desktop.1/SalaryMate_v8.7.3_win_x64.exe) | 148,267,532 | `ace46ec5b8417f1b17a81a98cc0a2f96130d4b93bebf1751ea421a4ef606eb33` |
| [Mac M 系列](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.3-desktop.1/SalaryMate_v8.7.3_mac_arm64.dmg) | 165,816,005 | `059c839a84b798243ce0af5cd8055e347f4771fd11b3a4126b1444b52cd07829` |
| [Android](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.3-android.1/SalaryMate_v8.7.3_Android.apk) | 31,811,449 | `86848720a53c382a03b97fec46f63c20c45922429e537aacdda024f4cea2bc8f` |
| [桌面更新包](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.3-desktop.1/SalaryMate_v8.7.3_content.smupdate) | 39,809,764 | `f17bf26aac0ff80e08a9dadbe4a68a89a76ba75f6b4e53183ac22354fc0e29d8` |
| [更新資訊](https://github.com/sparcgx/SalaryMate/releases/download/v8.7.3-desktop.1/SalaryMate_v8.7.3_content.json) | 489 | `b010752eb72645990f5bde5e2ee85f551305f2c6a84335e7660d6e293d3a8004` |

正式站、兩個 GitHub Release 的 14 個資產、Pages 與固定版本的分段檔皆逐一回讀核對。保留 [v8.7.2 桌面及單檔](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.2-desktop.1)、[v8.7.2 APK](https://github.com/sparcgx/SalaryMate/releases/tag/v8.7.2-android.1) 及 [Android 安裝指南](https://salarymate.sparcgx2420.chatgpt.site/downloads/android/)。

[測試與重建](../../tests/v873/README.md)　·　[網站封裝差異](HOSTED.md)　·　[正式站操作驗收](check-live.mjs)
