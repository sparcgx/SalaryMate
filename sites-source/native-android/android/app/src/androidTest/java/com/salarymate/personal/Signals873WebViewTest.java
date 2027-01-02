package com.salarymate.personal;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.os.SystemClock;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Exercise the packaged JavaScript in the app's own WebView without importing a ledger. */
@RunWith(AndroidJUnit4.class)
public class Signals873WebViewTest {
    private String js(ActivityScenario<MainActivity> activity, String expression) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> value = new AtomicReference<>();
        activity.onActivity(a -> a.getBridge().getWebView().evaluateJavascript(expression, result -> {
            value.set(result);
            done.countDown();
        }));
        assertTrue("WebView response", done.await(20, TimeUnit.SECONDS));
        return value.get();
    }

    private void waitFor(ActivityScenario<MainActivity> activity, String expression) throws Exception {
        for (int i = 0; i < 100; i++) {
            if ("true".equals(js(activity, expression))) return;
            SystemClock.sleep(170);
        }
        throw new AssertionError("Did not satisfy " + expression);
    }

    @Test public void batchFallbackAndManualPriceIsolation() throws Exception {
        try (ActivityScenario<MainActivity> a = ActivityScenario.launch(MainActivity.class)) {
            waitFor(a,"!!(window.SalaryMateMarket && document.body)");
            assertEquals("\"8.7.4\"",js(a,"SalaryMateMarket.version"));
            js(a,"""
                (async()=>{
                  const old=window.fetch,now=Date.parse('2027-01-02T01:00Z');
                  const before=localStorage.getItem('salarymate_v5_full_state');
                  const calls=[],tw={id:'t',market:'TW',symbol:'6488',currency:'TWD',account:'local-private',quotePrice:123};
                  const assets=[tw,{...tw,id:'x'}, {...tw,id:'y',priceUpdateMode:'manual',symbol:'0999'},
                    {id:'a',market:'US',symbol:'AAPL',currency:'USD',quoteFx:32}];
                  window.batchQA=null;
                  try{
                    window.fetch=async (url,options)=>{
                      calls.push(url+' '+(options.body||''));
                      const content=url.includes('cnyes')?{data:[
                        {0:'USS:AAPL:STOCK',6:137,200007:1798750801},
                        {0:'FX:USDTWD:FOREX',6:33,200007:1798704041}
                      ]}:{quotes:[{market:'TW',symbol:'6488',currency:'TWD',price:604,
                      date:'2026-12-31',priceKind:'close',source:'TPEx 上櫃收盤'}],errors:[]};
                      return new Response(JSON.stringify(content));
                    };
                    const result=await SalaryMateMarket.fetchQuotes(assets,{now});
                    const changed=SalaryMateMarket.applyQuotes(assets,result,{now,auto:true});
                    window.batchQA=calls.length===2&&calls[1].includes('6488')&&!calls[1].includes('AAPL')&&
                      !/local-private|0999|quotePrice/.test(calls.join(' '))&&changed.updated.length===3&&
                      assets[0].quotePrice===604&&assets[1].quotePrice===604&&assets[2].quotePrice===123&&
                      assets[3].quotePrice===137&&assets[3].quoteFx===33&&
                      localStorage.getItem('salarymate_v5_full_state')===before;
                  }catch(e){window.batchQA=String(e)}
                  finally{window.fetch=old}
                })();true
                """);
            waitFor(a,"window.batchQA!=null");
            assertEquals("true",js(a,"window.batchQA"));
        }
    }

    @Test public void activeChartAndDegradedState() throws Exception {
        try (ActivityScenario<MainActivity> a = ActivityScenario.launch(MainActivity.class)) {
            waitFor(a, "!!(window.SMSignals873 && window.SalaryMateInsights && document.body)");
            assertEquals("\"8.7.4\"", js(a, "SalaryMateInsights.version"));
            assertEquals("true", js(a, """
                (() => {
                  const si=SalaryMateInsights;
                  const instrument={market:'TW',symbol:'2330',currency:'TWD',name:'測試',id:'device'};
                  const bars=[], now=Date.parse('2027-01-02T01:00:00Z');
                  const closed=si._test.BASE_CALENDARS.TW['2026'].closed;
                  for(let t=Date.UTC(2026,11,31);bars.length<180;t-=86400000){
                    const d=new Date(t), date=d.toISOString().slice(0,10);
                    if(d.getUTCDay()%6 && !closed.includes(date.slice(5)))
                      bars.unshift({date,close:100+Math.sin(bars.length/4)*2});
                  }
                  const h={...instrument,bars,source:'測試',adjustment:'unadjusted'};
                  const before=localStorage.getItem('salarymate_v5_full_state');
                  const normal=si.analyze(h,{now});
                  if(normal.status!=='ready'||normal.bars.length!==180||!Number.isFinite(normal.metrics.volatility))return false;
                  const missing=si.analyze({...h,bars:bars.filter((_,i)=>i!==170)},{now});
                  if(missing.metrics||missing.gaps.length!==1||!missing.bars[170].breakBefore)return false;
                  const host=document.createElement('div');
                  host.style.cssText='position:fixed;top:0;left:0;width:100%;height:100%;overflow:auto;z-index:2147483647;background:white';
                  document.body.append(host);
                  const real=Date.now;
                  const key=si.keyOf(instrument);
                  // Seed only the in-memory response, with no network or device storage.
                  if(si.optIn()||si._test.memo.has(key))return false;
                  Date.now=()=>now;
                  si._test.memo.set(key,{data:h,loaded:now,expected:'2026-12-31'});
                  window.cleanup873=()=>{
                    SMSignals873.pause();host.remove();Date.now=real;si._test.memo.delete(key);
                    return before===localStorage.getItem('salarymate_v5_full_state');
                  };
                  host.innerHTML=SMSignals873.render(7,{assets:[instrument],transactions:[]});
                  return true;
                })()
                """));
            waitFor(a, "document.querySelectorAll('.sm873-curve').length===3");
            assertEquals("true", js(a, """
                (() => {
                  const b=document.querySelector('[data-sm873=range][data-val="120"]');
                  b.click();
                  const plot=document.querySelector('[data-plot873]');
                  if(plot.getAttribute('aria-valuemax')!=='120'||plot.scrollWidth>plot.clientWidth+2)return false;
                  plot.dispatchEvent(new KeyboardEvent('keydown',{key:'Home'}));
                  if(plot.getAttribute('aria-valuenow')!=='1')return false;
                  document.querySelector('[data-sm873=mode][data-val=drawdown]').click();
                  if(document.querySelectorAll('.sm873-curve').length!==1)return false;
                  if(!document.querySelector('[data-dd]')||!document.querySelector('.sm873-dd'))return false;
                  return cleanup873();
                })()
                """));
        }
    }
}
