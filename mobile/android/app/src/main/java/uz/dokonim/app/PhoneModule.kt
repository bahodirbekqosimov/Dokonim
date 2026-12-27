package uz.dokonim.app

import android.app.DatePickerDialog
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.webkit.MimeTypeMap
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import com.lynx.jsbridge.LynxMethod
import com.lynx.jsbridge.LynxModule
import com.lynx.react.bridge.Callback
import java.io.File
import java.security.MessageDigest
import java.security.SecureRandom
import java.text.SimpleDateFormat
import java.util.Locale

/** What JavaScript cannot do itself: calls, messages, copying, real random numbers. There it is NativeModules.Phone. */
class PhoneModule(context: Context, activity: Any) : LynxModule(context, activity) {
    private val window = activity as MainActivity

    /** Random bytes as a hex text, for example "0fa3". They are good enough for ids and secrets. */
    @LynxMethod
    fun randomHex(count: Double): String =
        ByteArray(count.toInt()).also { SecureRandom().nextBytes(it) }.toHex()

    /** The same as hashPin() in core/hash.js, but much faster on a slow phone. */
    @LynxMethod
    fun hashPin(pin: String, salt: String): String {
        val sha256 = MessageDigest.getInstance("SHA-256")
        var hash = "$salt:$pin"
        repeat(1000) { hash = sha256.digest((hash + salt).toByteArray()).toHex() }
        return hash
    }

    /** Opens a call, an SMS, Telegram or a page. Returns false if the phone has no app for it. */
    @LynxMethod
    fun openLink(link: String): Boolean = try {
        val uri = Uri.parse(link)
        val action = if (uri.scheme == "tel") Intent.ACTION_DIAL else Intent.ACTION_VIEW
        // A new task: the shop's icon must open the shop again, and not the messages.
        window.startActivity(Intent(action, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
    } catch (_: ActivityNotFoundException) {
        false
    }

    /** Copies a text, so it can be pasted in another app. */
    @LynxMethod
    fun copyText(text: String) {
        val clipboard = window.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        clipboard.setPrimaryClip(ClipData.newPlainText("Dökonim", text))
    }

    /** Gives a file (for example an Excel report) to another app: Telegram, mail or the phone's files. */
    @LynxMethod
    fun shareFile(bytes: ByteArray, name: String) {
        val folder = File(window.cacheDir, "shared").apply { mkdirs() }
        val file = File(folder, name).apply { writeBytes(bytes) }
        val address = FileProvider.getUriForFile(window, "${window.packageName}.files", file)
        val type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(file.extension) ?: "application/octet-stream"
        val send = Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, address)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        window.startActivity(Intent.createChooser(send, name))
    }

    /** Opens the calendar on a day. Days are texts such as "2026-12-28"; `earliest` may be empty. */
    @LynxMethod
    fun pickDay(chosen: String, earliest: String, callback: Callback) = window.runOnUiThread {
        val (year, month, day) = chosen.split("-").map { it.toInt() }
        val calendar = DatePickerDialog(window, { _, newYear, newMonth, newDay ->
            callback.invoke("%d-%02d-%02d".format(Locale.US, newYear, newMonth + 1, newDay))
        }, year, month - 1, day)
        if (earliest.isNotEmpty()) {
            calendar.datePicker.minDate = SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(earliest)!!.time
        }
        calendar.show()
    }

    /** Makes the clock and the battery signs dark for a white page, or white for a green one. */
    @LynxMethod
    fun useDarkSigns(isDark: Boolean) = window.runOnUiThread {
        WindowCompat.getInsetsController(window.window, window.window.decorView).isAppearanceLightStatusBars = isDark
    }

    /** Large text for people who see badly. */
    @LynxMethod
    fun useBigText(isBig: Boolean) = window.runOnUiThread { window.useBigText(isBig) }

    /** Hides the app, as the phone's Home button does. */
    @LynxMethod
    fun leave() {
        window.runOnUiThread { window.moveTaskToBack(true) }
    }

    private fun ByteArray.toHex() = joinToString("") { "%02x".format(it) }
}
