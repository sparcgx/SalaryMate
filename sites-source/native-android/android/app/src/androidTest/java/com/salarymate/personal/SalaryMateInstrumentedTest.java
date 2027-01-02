package com.salarymate.personal;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ProviderInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import java.io.File;
import java.io.FileOutputStream;
import androidx.core.content.pm.PackageInfoCompat;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class SalaryMateInstrumentedTest {

    @Test
    public void appUsesExpectedApplicationId() {
        Context appContext = InstrumentationRegistry.getInstrumentation().getTargetContext();
        String applicationId = appContext.getPackageName();
        assertTrue(
            applicationId.equals("com.sparcgx.salarymate")
                || applicationId.equals("com.sparcgx.salarymate.debug")
        );
        assertEquals(applicationId, appContext.getString(R.string.package_name));
    }

    @Test
    public void formalIdentityMatchesCandidate() throws PackageManager.NameNotFoundException {
        Context appContext = InstrumentationRegistry.getInstrumentation().getTargetContext();
        PackageInfo packageInfo = appContext.getPackageManager().getPackageInfo(appContext.getPackageName(), 0);

        assertEquals(8070402L, PackageInfoCompat.getLongVersionCode(packageInfo));
        boolean debug = (appContext.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        assertEquals(debug ? "8.7.4-debug" : "8.7.4", packageInfo.versionName);
        assertEquals(debug ? "薪伴 SalaryMate 測試" : "薪伴 SalaryMate", appContext.getString(R.string.app_name));
    }

    @Test
    public void launcherRendersReceiptCoinAndTealBackground() throws Exception {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals("com.sparcgx.salarymate.debug", context.getPackageName());
        Drawable icon = context.getDrawable(R.mipmap.sm_launcher);
        assertNotNull(icon);
        final int size = 432;
        Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        icon.setBounds(0, 0, size, size);
        icon.draw(new Canvas(bitmap));
        int teal = 0, paper = 0, gold = 0;
        for (int y = 0; y < size; y++) {
            for (int x = 0; x < size; x++) {
                int c = bitmap.getPixel(x, y);
                if (Color.alpha(c) < 200) continue;
                int r = Color.red(c), g = Color.green(c), b = Color.blue(c);
                if (r < 60 && g > 70 && b > 65) teal++;
                if (r > 202 && g > 212 && b > 209) paper++;
                if (r > 220 && g > 110 && g < 246 && b < 95) gold++;
            }
        }
        assertTrue("Expected teal background", teal > size * size / 7);
        assertTrue("Expected pay slip", paper > size * size / 9);
        assertTrue("Expected coin", gold > size * size / 40);
        try (FileOutputStream out = new FileOutputStream(new File(context.getCacheDir(), "launcher-check.png"))) {
            assertTrue(bitmap.compress(Bitmap.CompressFormat.PNG, 100, out));
        } finally {
            bitmap.recycle();
        }
    }

    @Test
    public void fileProviderMatchesRuntimePackageAndIsPrivate() {
        Context appContext = InstrumentationRegistry.getInstrumentation().getTargetContext();
        String authority = appContext.getPackageName() + ".fileprovider";
        ProviderInfo provider = appContext.getPackageManager().resolveContentProvider(authority, 0);

        assertNotNull(provider);
        assertFalse(provider.exported);
        assertTrue(provider.grantUriPermissions);
    }

    @Test
    public void backupAndDatabaseIdentityRemainStable() throws PackageManager.NameNotFoundException {
        Context appContext = InstrumentationRegistry.getInstrumentation().getTargetContext();
        ApplicationInfo applicationInfo = appContext.getPackageManager().getApplicationInfo(appContext.getPackageName(), 0);

        assertEquals(0, applicationInfo.flags & ApplicationInfo.FLAG_ALLOW_BACKUP);
        assertEquals("salarymateSQLite.db", appContext.getDatabasePath("salarymateSQLite.db").getName());
    }
}
