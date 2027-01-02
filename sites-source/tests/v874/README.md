# SalaryMate v8.7.4 行情驗收與重建

## 操作與限制

本頁對應 v8.7.4 封裝 2。[發布驗收](../../release-evidence/v8.7.4/)含封裝 1 和封裝 2 的差異。封裝 2 另修正 5.0 再次合併相同備份時，重複加入沒有識別碼的年終設定。

- 在「股票投資 → 智慧分析」選取上櫃持股。圖表顯示來源和最後收盤日。缺交易日、有價格斷點或日期不符時，保留原本的判讀限制。收盤價未還原，不代表含息總報酬。
- 5.0 優先向行情服務查價，服務缺漏時再查其他來源。6.0、7.0 優先分批查詢鉅亨網，其次用行情服務補查缺項。保留 FinMind、交易所與匯率備援，依市場和當次可用性而定。手動維護的價格與歷史交易不參與自動改價。
- 更新行情需要網路。三套介面可選擇保存最近 8 檔、30 天的公開歷史收盤資料，預設關閉。離線可看已保存的走勢，暫停方向判讀。桌面版的本機行情服務另含已核對過的櫃買日報。
- 查價僅使用公開代號、市場和必要的查詢參數。報價服務的短期快取與日報共用儲存不含帳本、持股數量、薪資、帳戶名稱或交易紀錄。

## 上櫃資料來源與授權

金融監督管理委員會證券期貨局／證券櫃檯買賣中心 2026 年「[上櫃股票收盤行情](https://data.gov.tw/dataset/11371)」。此開放資料依[政府資料開放授權條款](https://data.gov.tw/license)（Open Government Data License）進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。

本版依 2026-04-13 至 2026-12-31 的 180 份日報整理代號、未還原收盤價與除權息標記。最後交易日另保留名稱、漲跌和成交量。空欄代表當天沒有該代號，`-` 是當日無收盤價。原始檔日期和 SHA-256 見 [tpex-days.json](../../scripts/v874/tpex-days.json)。可用 [櫃買中心個股日成交資訊](https://www.tpex.org.tw/zh-tw/mainboard/trading/info/stock-pricing.html) 比對。

服務只在預期收盤日吻合時直接使用已驗證的當日價格。後續交易日先查[櫃買中心 OpenAPI](https://www.tpex.org.tw/openapi/)，另可查日期指定的政府資料檔。網站可用 12 個按月輪替的位置保存全市場公開收盤資料。未提供物件儲存的桌面版可在程序內共用。依需求取用，不用定時背景工作。

日期或內容錯誤的檔案不納入日報。一次最多並行讀取兩天，缺 14 日以內會嘗試一次補齊，超過時先取最近 6 日，保留查詢月報的時間。日報不足時改用交易所月報，再由用戶端嘗試 FinMind。各來源以整段時間序列核對，不拼接不同供應商的價格。完全離線或全部來源不可用時，仍可能無法取得最新價格。

## 建置與測試

請使用乾淨工作副本。從 `sites-source/native-desktop` 執行下列命令。建置程式會在該副本修改桌面封裝設定，逐版重建並核對舊版 HTML。

```sh
export SM_TEST_VERSION=8.7.4
export SM_OFFLINE_SHA256=b3dcfeffd9ac714d653c654005c95627ebdee0ba21a886677dee5f02b8f866d1
node ../scripts/desktop-874.mjs
npm ci --ignore-scripts --no-audit --no-fund
npm run assets
node ../scripts/v874/suite.mjs
node --test ../tests/v874/*.test.mjs ../tests/.qa-v874/*.test.mjs ../tests/hosted-history-873.test.mjs ../tests/v5-formal-download.test.mjs
```

`suite.mjs` 將智慧分析既有驗收案例依新版版本號產生至忽略追蹤的 `tests/.qa-v874`。另有 [Windows、Mac、APK 發布流程](../../../.github/workflows/release-874.yml) 和 [Android 建置與測試](../../native-android/README.md)。Android 正式簽章材料須另行保管。

在 `sites-source` 目錄可使用先前下載的原始日報重建，`CSV_DIR` 內檔名為 `YYYY-MM-DD.csv`。第一次需要下載時才加入 `--download`。若主管機關事後修訂某日檔案，請先核對異動，避免修改既有的下載校驗碼。

```sh
python scripts/v874/tpex-pack.py "$CSV_DIR" --out "$CSV_DIR/rebuilt.mjs"
cmp "$CSV_DIR/rebuilt.mjs" server/tpex-archive-874.mjs
node tests/v874/benchmark.mjs "$PREVIOUS_API/stock-market.mjs" "$CSV_DIR/benchmark.json"
```

`PREVIOUS_API` 指向可獨立載入的 v8.7.3 桌面 API 資料夾。效能測試採固定延遲及模擬報價，兩個版本交替順序執行 9 輪，先核對成功筆數，再比較中位數和請求數。實際查價還會受網路、交易時段、快取和供應商反應影響。

在另一個已安裝 Chrome 與 `playwright-core` 的測試目錄，設定 `SRC` 為重建後的 `sites-source` 絕對路徑，`APK_PUBLIC` 為簽署版 APK 解出的 `assets/public` 絕對路徑。測試使用合成帳本。

```sh
export SM_ALL_COLORS=1
export SM_TEST_VERSION=8.7.4
for suite in signals quotes geometry functional history layout failover; do
  dir="$SRC/tests/.qa-v874"
  if [ "$suite" = failover ]; then dir="$SRC/tests/v874"; fi
  node "$dir/$suite.mjs" "$SRC/releases/web/v8.7.4/SalaryMate.html" web results/web
  node "$dir/$suite.mjs" "$SRC/releases/web/v8.7.4/SalaryMate_v8.7.4_offline.html" file results/file
  for os in win32 darwin; do
    node "$dir/$suite.mjs" "$SRC/native-desktop/www" "$os" "results/$os"
  done
  node "$dir/$suite.mjs" "$APK_PUBLIC" android results/android
done
```

瀏覽器測試涵蓋使用者介面與橋接。實際 Windows 安裝、Apple Silicon 磁碟映像、Android 裝置簽章及覆蓋安裝另外驗證。
