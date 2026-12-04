# SalaryMate v7.6.1 網站版

7.0、6.0、5.0 介面共用 Schema 15 及 `salarymate_v5_full_state`。既有 Sites 與 GitHub Pages 各自使用原網域的瀏覽器儲存空間。網站入口沿用 `dev/v5.0.0-dev.2/`。

年終頁加入按級距比較的固定／績效獎金與預扣總表。調薪頁加入可自行命名的七級跨年度總表。編輯總表不會登記實際調薪。舊帳本在首次儲存表格時，才在該公司新增 `annualPayTables`。

從 `sites-source/`（Sites 原始碼儲存庫則從根目錄）執行以下指令。

```sh
python releases/web/v7.6.1/build.py /tmp/SalaryMate_v7.6.1.html
node scripts/build-web-v76.mjs /tmp/salarymate-pages
node scripts/build-stock-worker.mjs --use-built-assets
node --test tests/web-v76.test.mjs tests/web-v76-fx.test.mjs
node tests/web-v76-browser.mjs
```

完整 HTML 建置會驗證 21 個既有素材及輸出雜湊。`manifest.json` 記錄使用者提供的原始檔與交付版兩組 SHA-256。6.0、7.0 已移除依公司 ID 自動清除帳本的舊邏輯。

網站在建置時依各介面的實際腳本產生 CSP 雜湊。版本化資源、PWA manifest 和 Service Worker 由同一個建置函式產生。Worker 沿用既有行情、歷史匯率及下載路由。`--use-built-assets` 使用儲存庫已提交的舊版啟動資源，可獨立建置 Web 更新。

歷史匯率使用 Frankfurter v2 公開日資料。單位是每一美元可兌換的報價幣數量。`server/fx-observations.json` 的資料取自 `https://api.frankfurter.dev/v2/rates`，逐年以 `from`、`to`、`base=USD` 和 `quotes=TWD,EUR,JPY,GBP,CNY,HKD,AUD,CAD,CHF,SGD,KRW` 查詢，截止於 2026-12-01。交叉匯率使用同一觀測日的兩項數值。缺值保留為 null。回應分別提供請求日期、觀測日期及來源。超出快照範圍時查詢外部歷史來源。

回到本次更新前的正式網站，可在同一 Sites 專案重新部署版本 172。GitHub Pages 可對 v7.6 發布提交做 git revert，經 Pages 部署完成後核對入口與 API。GitHub 開發分支保留歷史提交，可依相反順序 revert 本次各提交。回滾部署時應保留使用者的 localStorage。
