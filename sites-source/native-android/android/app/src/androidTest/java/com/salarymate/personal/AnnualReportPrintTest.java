package com.salarymate.personal;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PrintAttributes;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.FileOutputStream;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class AnnualReportPrintTest {
    private final Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();

    private JSONObject fixture() throws Exception {
        JSONArray rows = new JSONArray();
        rows.put(new JSONArray(new String[]{"月份","應發薪資","代扣與自提","薪資實領","兼職收入","合計入帳","應稅試算"}));
        for (int month=1; month<=13; month++) {
            rows.put(new JSONArray(new String[]{month==13?"合計":month+" 月","1,234,567,890.45",
                    "3,000","1,234,564,890.45","-123.45","1,234,564,767","1,234,567,890.45"}));
        }
        return new JSONObject().put("title","2027 年薪資報表")
                .put("scope","測試公司（北區）第一分公司與第二分公司聯合辦公室 · 測試較長的公司名稱和給付日期 · 1 至 12 月 · 依給付日統計 · 12 筆紀錄")
                .put("unit","金額單位為新臺幣元").put("note","測試資料，僅計入已登記的薪資。未填有效給付日的紀錄按計薪月統計。")
                .put("rows",rows);
    }

    @Test public void paidYearFitsOnePageWhenChangingPaperAndOrientation() throws Exception {
        JSONObject data = fixture();
        AnnualReportPrintAdapter adapter = new AnnualReportPrintAdapter(app,data,Runnable::run);
        data.remove("rows"); // WebView navigation can no longer affect the print job.
        for (PrintAttributes.MediaSize size : new PrintAttributes.MediaSize[]{
                PrintAttributes.MediaSize.ISO_A4.asLandscape(), PrintAttributes.MediaSize.NA_LETTER.asPortrait()}) {
            PrintAttributes attrs = new PrintAttributes.Builder().setMediaSize(size)
                    .setMinMargins(new PrintAttributes.Margins(300,300,300,300))
                    .setResolution(new PrintAttributes.Resolution("QA","QA",300,300))
                    .setColorMode(PrintAttributes.COLOR_MODE_COLOR).build();
            File file = new File(app.getCacheDir(), size.isPortrait()?"annual-portrait.pdf":"annual-landscape.pdf");
            try (FileOutputStream stream = new FileOutputStream(file)) {
                adapter.writePdf(attrs,stream,new CancellationSignal());
            }
            try (PdfRenderer pdf = new PdfRenderer(ParcelFileDescriptor.open(file,ParcelFileDescriptor.MODE_READ_ONLY))) {
                assertEquals(1,pdf.getPageCount());
                try (PdfRenderer.Page p = pdf.openPage(0)) {
                    Bitmap b = Bitmap.createBitmap(p.getWidth(),p.getHeight(),Bitmap.Config.ARGB_8888);
                    b.eraseColor(Color.WHITE);
                    p.render(b,null,null,PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                    int dark=0,lines=0;
                    for (int y=0;y<b.getHeight();y++) {
                        int pixels=0;
                        for (int x=0;x<b.getWidth();x++) if(Color.red(b.getPixel(x,y))<120)pixels++;
                        if (pixels>25)lines++;
                        dark+=pixels;
                    }
                    assertTrue("Nonempty text in the exported document",dark>1500 && lines>50);
                    b.recycle();
                }
            }
        }
    }

    @Test public void rejectsExtraMonthsOrPartialTotals() throws Exception {
        for (int i=0;i<2;i++) {
            JSONObject data = fixture();
            if (i==0) data.getJSONArray("rows").put(new JSONArray());
            else data.getJSONArray("rows").getJSONArray(13).remove(1);
            try {
                new AnnualReportPrintAdapter(app,data,Runnable::run);
                fail("Malformed table accepted");
            } catch (IllegalArgumentException expected) { /* rejected */ }
        }
    }
}
