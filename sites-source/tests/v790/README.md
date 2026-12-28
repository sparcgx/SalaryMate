# SalaryMate v7.9.0 測試

請用乾淨的工作副本並在 sites-source 下執行。建置會改寫這個副本內的桌面封裝設定，請勿在有未儲存修改的專案內執行。

```bash
node scripts/desktop-790.mjs
for suite in core shifts forecast merge; do
  node "tests/v790/test-$suite.mjs" releases/web/v7.9.0/SalaryMate_v7.9.0_offline.html || exit 1
done
```

自動檢查涵蓋三種計薪區間、跨年與補休、月結鎖與失敗回滾、批次資料的正規化與復原、薪資預估及匯入差異。測試從專案還原 v7.7.8 原始碼，比對既有匯入與計算行為。

## 本機瀏覽器

請用全新瀏覽器設定檔及空白 localhost 來源。下列測試會寫入合成資料，請勿接入個人帳本或部署到正式站。

```bash
cp releases/web/v7.9.0/SalaryMate.html tests/v790/
python3 -m http.server 4279 --bind 127.0.0.1 --directory tests/v790
```

開啟 http://127.0.0.1:4279/ 後，依序執行「跨介面驗收」、「新版驗收」、「全面檢查」及「漸層檢查」。每輪完成後，確認所有介面皆有 PASS 或異常為零，並另檢查頁面是否有錯誤堆疊。新版視窗會測試 1440、768、390 和 360 像素寬。全頁檢查使用 1440、1024、390 像素寬。漸層檢查會依序切換三套介面、十種風格和十六種配色。
