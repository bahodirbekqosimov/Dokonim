package uz.dokonim.app

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothManager
import android.content.Context
import android.os.Build
import android.print.PrintAttributes
import android.print.PrintManager
import android.text.TextUtils
import android.webkit.WebView
import android.webkit.WebViewClient
import com.lynx.jsbridge.LynxMethod
import com.lynx.jsbridge.LynxModule
import com.lynx.react.bridge.Callback
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

// The usual "serial port" service of cheap receipt printers.
private val SERIAL_PORT = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
private val RESET = byteArrayOf(0x1b, 0x40)

/** Prints a receipt: on a small Bluetooth printer, or through the print window of the phone (also as a PDF). */
@SuppressLint("MissingPermission") // withPermission() asks for it
class PrintModule(context: Context, activity: Any) : LynxModule(context, activity) {
    private val window = activity as MainActivity
    private val bluetooth get() = window.getSystemService(BluetoothManager::class.java)?.adapter
    private var openPage: WebView? = null

    /** Bluetooth devices this phone already knows, as JSON: [{name, address}]. */
    @LynxMethod
    fun listPrinters(callback: Callback) = window.runOnUiThread {
        val work = {
            val devices = bluetooth?.takeIf { it.isEnabled }?.bondedDevices.orEmpty()
            callback.invoke(JSONArray(devices.map { JSONObject().put("name", it.name).put("address", it.address) }).toString())
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) work()
        else window.requests.withPermission(Manifest.permission.BLUETOOTH_CONNECT, refused = { callback.invoke("[]") }, work = work)
    }

    /** Sends plain Latin text to a printer. The callback gets true if it was sent. */
    @LynxMethod
    fun printTo(address: String, text: String, callback: Callback) {
        Thread {
            val result = runCatching {
                bluetooth!!.getRemoteDevice(address).createRfcommSocketToServiceRecord(SERIAL_PORT).use { printer ->
                    printer.connect()
                    printer.outputStream.write(RESET + "$text\n\n\n\n".toByteArray(Charsets.US_ASCII))
                    printer.outputStream.flush()
                    Thread.sleep(500) // some printers lose the end if the connection closes at once
                }
            }
            callback.invoke(result.isSuccess)
        }.start()
    }

    /** Opens the print window of the phone. There the text can also be saved as a PDF. */
    @LynxMethod
    fun printPage(text: String, name: String) = window.runOnUiThread {
        val page = WebView(window)
        page.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String?) {
                window.getSystemService(PrintManager::class.java)
                    .print(name, view.createPrintDocumentAdapter(name), PrintAttributes.Builder().build())
            }
        }
        page.loadDataWithBaseURL(null, "<pre style='font:14px/1.5 monospace;white-space:pre-wrap'>${TextUtils.htmlEncode(text)}</pre>", "text/html", "UTF-8", null)
        openPage = page // the page must live while the print window is open
    }
}
