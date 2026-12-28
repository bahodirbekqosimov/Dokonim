package uz.dokonim.app

import android.Manifest
import android.content.Context
import android.location.LocationManager
import android.provider.ContactsContract.CommonDataKinds.Phone
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import com.lynx.jsbridge.LynxMethod
import com.lynx.jsbridge.LynxModule
import com.lynx.react.bridge.Callback
import java.util.Locale
import org.json.JSONArray
import org.json.JSONObject

// Excel, CSV, and the names some phones give to CSV files.
private val TABLE_FILES = arrayOf("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/csv", "text/comma-separated-values", "text/plain", "application/vnd.ms-excel")

/** The camera, files, contacts and place of the phone. In JavaScript it is NativeModules.Device. */
class DeviceModule(context: Context, activity: Any) : LynxModule(context, activity) {
    private val window = activity as MainActivity

    /** Reads a barcode. The callback gets the code, or an empty text if the camera was closed. */
    @LynxMethod
    fun scanCode(title: String, callback: Callback) = window.runOnUiThread {
        window.requests.scanCode(title) { callback.invoke(it) }
    }

    /** Lets the person choose a table with customers. The callback gets {isExcel, bytes}, or null. */
    @LynxMethod
    fun pickTable(callback: Callback) = window.runOnUiThread {
        window.requests.pickFile(TABLE_FILES) { address ->
            val bytes = address?.let { window.contentResolver.openInputStream(it)?.use { file -> file.readBytes() } }
            if (bytes == null) callback.invoke(false, null)
            // An Excel file is a ZIP archive, and every archive starts with the letters "PK".
            else callback.invoke(bytes.size > 1 && bytes[0] == 'P'.code.toByte() && bytes[1] == 'K'.code.toByte(), bytes)
        }
    }

    /** Names and numbers from the phone book as JSON: [{name, phone}]. An empty text means "not allowed". */
    @LynxMethod
    fun readContacts(callback: Callback) = window.runOnUiThread {
        window.requests.withPermission(Manifest.permission.READ_CONTACTS, refused = { callback.invoke("") }) {
            val people = JSONArray()
            val columns = arrayOf(Phone.DISPLAY_NAME, Phone.NUMBER)
            window.contentResolver.query(Phone.CONTENT_URI, columns, null, null, Phone.DISPLAY_NAME)?.use {
                while (it.moveToNext()) people.put(JSONObject().put("name", it.getString(0)).put("phone", it.getString(1)))
            }
            callback.invoke(people.toString())
        }
    }

    /** Where the phone is now: "40.383100, 71.783200". An empty text if it is not known or not allowed. */
    @LynxMethod
    fun findPlace(callback: Callback) = window.runOnUiThread {
        val exact = Manifest.permission.ACCESS_FINE_LOCATION
        window.requests.withPermission(exact, Manifest.permission.ACCESS_COARSE_LOCATION, refused = { callback.invoke("") }) {
            val manager = window.getSystemService(LocationManager::class.java)
            val source = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
                .firstOrNull { it in manager.allProviders && manager.isProviderEnabled(it) }
            if (source == null) callback.invoke("")
            else LocationManagerCompat.getCurrentLocation(manager, source, null as android.os.CancellationSignal?, ContextCompat.getMainExecutor(window)) { place ->
                callback.invoke(place?.let { "%.6f, %.6f".format(Locale.US, it.latitude, it.longitude) } ?: "")
            }
        }
    }
}
