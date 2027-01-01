package com.salarymate.personal

import android.content.Context
import android.content.ContextWrapper
import android.content.pm.ApplicationInfo
import android.database.sqlite.SQLiteDatabase
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.salarymate.personal.data.NativeSalaryMateRepository
import com.salarymate.personal.data.NativeSaveResult
import java.io.File
import java.util.UUID
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith

/**
 * The old 4.3.2 test waited for a JavaScript QA-only page that the current
 * package does not ship. Exercise the retained SQLite repository directly.
 * Each test runs inside a unique debug cache directory, never the user's DB.
 */
@RunWith(AndroidJUnit4::class)
class NativeDataSafetyInstrumentedTest {
    private val sample = """{"schemaVersion":13,"companies":[{"id":"qa","name":"測試公司","baseSalary":34000,"mealAllowance":3000}],"records":[{"id":"pay","companyId":"qa","year":2026,"month":12,"payDate":"2027-01-05","bonus":92500}],"yearEndEstimates":[{"id":"old","year":2025,"companyId":"qa","baseMode":"custom","customBase":47600}],"overtimeLogs":[],"stockPortfolio":{"assets":[{"id":"a"}],"transactions":[{"id":"tx","assetId":"a","price":101}]},"unknown":{"retain":true}}"""

    private fun withTestStore(test: suspend (NativeSalaryMateRepository, File) -> Unit) {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        assertEquals("com.sparcgx.salarymate.debug", context.packageName)
        assertTrue(context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
        val dir = File(context.cacheDir, "salarymate-qa-" + UUID.randomUUID())
        assertTrue(dir.mkdir())
        val file = File(dir, "salarymateSQLite.db")
        val isolated = object : ContextWrapper(context) {
            override fun getApplicationContext(): Context = this
            override fun getDatabasePath(name: String): File {
                require(name == file.name)
                return file
            }
        }
        try {
            val repo = NativeSalaryMateRepository(isolated)
            runBlocking {
                assertTrue(repo.restoreSnapshotPayload(sample) is NativeSaveResult.Saved)
                assertTrue(file.isFile)
                test(repo, file)
            }
        } finally {
            SQLiteDatabase.deleteDatabase(file)
            dir.delete()
        }
    }

    private suspend fun stored(repo: NativeSalaryMateRepository): String {
        val data = JSONObject(repo.exportSnapshotPayload())
        data.remove("exportInfo")
        assertEquals("8.7.2", data.getString("appVersion"))
        assertEquals(92500, data.getJSONArray("records").getJSONObject(0).getInt("bonus"))
        assertEquals(47600, data.getJSONArray("yearEndEstimates").getJSONObject(0).getInt("customBase"))
        assertEquals(101, data.getJSONObject("stockPortfolio").getJSONArray("transactions").getJSONObject(0).getInt("price"))
        assertTrue(data.getJSONObject("unknown").getBoolean("retain"))
        return data.toString()
    }

    @Test
    fun isolatedNativeSqliteFaultInjection() = withTestStore { repo, _ ->
        val before = stored(repo)
        val invalid = listOf(
            "{", "[]", "{}", JSONObject(sample).put("schemaVersion", 15).toString(),
            JSONObject(sample).put("schemaVersion", 12).toString(),
            JSONObject(sample).put("schemaVersion", "13").toString()
        ) + listOf("companies", "records", "overtimeLogs", "leaveRecords", "salaryAdjustments", "yearEndEstimates")
            .map { JSONObject(sample).put(it, false).toString() }
        for ((i, payload) in invalid.withIndex()) {
            assertTrue("Invalid import $i", repo.restoreSnapshotPayload(payload) is NativeSaveResult.Rejected)
            assertEquals("SQLite snapshot changed after invalid import $i", before, stored(repo))
        }
    }

    @Test
    fun failedTransactionPreservesLatestSnapshot() = withTestStore { repo, file ->
        val before = stored(repo)
        // Force the cleanup statement after INSERT to fail on a scratch database.
        // The insert and cleanup must be rolled back as one transaction.
        SQLiteDatabase.openDatabase(file.path, null, SQLiteDatabase.OPEN_READWRITE).use { db ->
            db.execSQL("INSERT INTO snapshots(payload, created_at) SELECT payload, created_at FROM snapshots LIMIT 1")
            db.execSQL("INSERT INTO snapshots(payload, created_at) SELECT payload, created_at FROM snapshots LIMIT 1")
            db.execSQL("CREATE TRIGGER fail_qa BEFORE DELETE ON snapshots BEGIN SELECT RAISE(ABORT, 'test rollback'); END;")
        }
        val attempt = runCatching { repo.restoreSnapshotPayload(sample.replace("92500", "99999")) }
        assertTrue("Failed restore must not report success", attempt.isFailure || attempt.getOrNull() is NativeSaveResult.Rejected)
        assertEquals(before, stored(repo))
    }
}
