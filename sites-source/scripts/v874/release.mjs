export const release={
  version:'8.7.4',date:'2027-01-02',
  title:['上櫃行情修復與台美股查價 · 封裝 2','TPEx history and faster quote refreshes · Build 2'],
  items:[
    ['上櫃歷史行情改用核對過的櫃買日報。新交易日按需補入，保留月報與 FinMind 備援。','TPEx history uses checked daily reports. New sessions are fetched on demand, with monthly reports and FinMind as backups.'],
    ['台股與美股批次查價共用重複請求，只補查缺價的標的。保留手動價格及已取得的有效報價。','Concurrent requests share public data and retry only missing symbols. Manual and successful quotes are preserved.'],
    ['核對交易所當地日期、報價時間與幣別。來源延遲、斷線或資料過舊時保留原價格。','Exchange dates, timestamps and currency are checked before updating. Invalid or older quotes cannot overwrite saved prices.'],
    ['5.0 合併舊備份時，不再重複加入完全相同且沒有識別碼的年終設定。既有紀錄和不同的設定均保留。','Merging a legacy backup in 5.0 no longer appends identical year-end estimates without IDs. Existing and differing records are preserved.']
  ]
};
