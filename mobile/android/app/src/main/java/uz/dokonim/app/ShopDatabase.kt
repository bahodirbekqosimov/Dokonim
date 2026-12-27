package uz.dokonim.app

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject

/**
 * The shop's data on this phone: downloaded rows, records that wait for the internet and small values.
 * Every record is kept as a JSON text, because only the JavaScript part understands its fields.
 */
class ShopDatabase(context: Context) : SQLiteOpenHelper(context, "dokonim.db", null, 1) {
    override fun onCreate(database: SQLiteDatabase) {
        database.execSQL("CREATE TABLE rows (kind TEXT, id TEXT, json TEXT NOT NULL, PRIMARY KEY (kind, id)) WITHOUT ROWID")
        database.execSQL("CREATE TABLE queue (op TEXT PRIMARY KEY, json TEXT NOT NULL)")
        database.execSQL("CREATE TABLE small_values (name TEXT PRIMARY KEY, json TEXT NOT NULL)")
    }

    override fun onUpgrade(database: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

    /** Everything as one JSON text: {"rows": {kind: [...]}, "queue": [...], "values": {name: ...}}. */
    fun loadAll(): String {
        val rows = readPairs("SELECT kind, json FROM rows").groupBy({ it.first }, { it.second })
            .map { (kind, list) -> "${JSONObject.quote(kind)}:[${list.joinToString(",")}]" }
        val queue = readPairs("SELECT op, json FROM queue").map { it.second }
        val values = readPairs("SELECT name, json FROM small_values").map { (name, json) -> "${JSONObject.quote(name)}:$json" }
        return "{\"rows\":{${rows.joinToString(",")}},\"queue\":[${queue.joinToString(",")}],\"values\":{${values.joinToString(",")}}}"
    }

    /**
     * Saves changes in one step: all of them, or none if something fails.
     * `clearRows` empties the downloaded rows first; the lists are [kind, id, json], [name, json], [op, json] and [op].
     */
    fun change(changes: JSONObject) {
        val database = writableDatabase
        database.beginTransaction()
        try {
            if (changes.optBoolean("clearRows")) database.execSQL("DELETE FROM rows")
            changes.each("rows") { database.execSQL("INSERT OR REPLACE INTO rows VALUES (?, ?, ?)", it) }
            changes.each("values") { database.execSQL("INSERT OR REPLACE INTO small_values VALUES (?, ?)", it) }
            changes.each("putActions") { database.execSQL("INSERT OR REPLACE INTO queue VALUES (?, ?)", it) }
            changes.each("removeActions") { database.execSQL("DELETE FROM queue WHERE op = ?", it) }
            database.setTransactionSuccessful()
        } finally {
            database.endTransaction()
        }
    }

    /** The two columns of every found record. */
    private fun readPairs(query: String): List<Pair<String, String>> =
        readableDatabase.rawQuery(query, null).use { cursor ->
            buildList { while (cursor.moveToNext()) add(cursor.getString(0) to cursor.getString(1)) }
        }

    /** Runs the work for every record of a list. A missing list is empty. */
    private fun JSONObject.each(name: String, work: (Array<String>) -> Unit) {
        val list = optJSONArray(name) ?: JSONArray()
        for (index in 0 until list.length()) {
            val record = list.getJSONArray(index)
            work(Array(record.length()) { record.getString(it) })
        }
    }
}
