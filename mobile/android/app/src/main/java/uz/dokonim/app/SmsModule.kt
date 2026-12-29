package uz.dokonim.app

import android.Manifest
import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.telephony.SmsManager
import android.telephony.SmsMessage
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import androidx.core.content.ContextCompat
import com.lynx.jsbridge.LynxMethod
import com.lynx.jsbridge.LynxModule
import com.lynx.react.bridge.Callback

// The network usually answers in some seconds. Nobody should look at "sending" longer than this.
private const val LONGEST_WAIT = 60_000L

/** Sends an SMS from the SIM card of this phone, without another app. In JavaScript it is NativeModules.Sms. */
class SmsModule(context: Context, activity: Any) : LynxModule(context, activity) {
    private val window = activity as MainActivity

    /** How many SMS the operator counts for this text. */
    @LynxMethod
    fun countParts(text: String): Double = SmsMessage.calculateLength(text, false)[0].toDouble()

    /**
     * Sends a text to a number. The callback gets "sent" or the reason why the SMS did not go:
     * "no_sim", "not_allowed", "no_network", "failed", or "waiting" if the phone has not answered yet.
     */
    @LynxMethod
    fun send(phone: String, text: String, callback: Callback) = window.runOnUiThread {
        if (!hasSim()) callback.invoke("no_sim")
        else window.requests.withPermission(Manifest.permission.SEND_SMS, refused = { callback.invoke("not_allowed") }) {
            sendNow(phone, text) { callback.invoke(it) }
        }
    }

    /** Opens the page of this app in the phone's settings, where the person can allow SMS. */
    @LynxMethod
    fun openSettings() {
        val page = Uri.fromParts("package", window.packageName, null)
        window.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, page))
    }

    /** False on a tablet, on a computer (Waydroid) and on a phone without a SIM card. */
    private fun hasSim(): Boolean {
        if (!window.packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY)) return false
        val phone = window.getSystemService(TelephonyManager::class.java) ?: return false
        return phone.phoneType != TelephonyManager.PHONE_TYPE_NONE && phone.simState != TelephonyManager.SIM_STATE_ABSENT
    }

    /** The SIM card that is chosen for SMS in the phone's settings. Without a choice the phone decides itself. */
    private fun chosenSim(): SmsManager {
        val sim = SmsManager.getDefaultSmsSubscriptionId()
        val isChosen = sim != SubscriptionManager.INVALID_SUBSCRIPTION_ID
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val manager = window.getSystemService(SmsManager::class.java)
            return if (isChosen) manager.createForSubscriptionId(sim) else manager
        }
        @Suppress("DEPRECATION")
        return if (isChosen) SmsManager.getSmsManagerForSubscriptionId(sim) else SmsManager.getDefault()
    }

    /** A long text goes in parts. The answer comes when the phone has told about every part. */
    private fun sendNow(phone: String, text: String, answer: (String) -> Unit) {
        val app = window.applicationContext
        val manager = chosenSim()
        val parts = manager.divideMessage(text)
        // Every sending has its own name, so a late answer about an old SMS is not taken for the new one.
        val name = "${app.packageName}.SMS_SENT.${System.nanoTime()}"
        val clock = Handler(Looper.getMainLooper())
        var left = parts.size
        var result = "sent"
        lateinit var listener: BroadcastReceiver
        fun finish(value: String) {
            clock.removeCallbacksAndMessages(null)
            app.unregisterReceiver(listener)
            answer(value)
        }
        listener = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                if (resultCode != Activity.RESULT_OK) result = reasonOf(resultCode)
                left -= 1
                if (left == 0) finish(result)
            }
        }
        ContextCompat.registerReceiver(app, listener, IntentFilter(name), ContextCompat.RECEIVER_NOT_EXPORTED)
        clock.postDelayed({ finish("waiting") }, LONGEST_WAIT)
        val sent = parts.indices.map {
            PendingIntent.getBroadcast(app, it, Intent(name).setPackage(app.packageName), PendingIntent.FLAG_IMMUTABLE)
        }
        try {
            manager.sendMultipartTextMessage(phone, null, parts, ArrayList(sent), null)
        } catch (_: SecurityException) {
            finish("not_allowed")
        } catch (_: RuntimeException) { // a wrong number, or a phone that cannot send SMS at all
            finish("failed")
        }
    }

    private fun reasonOf(code: Int) = when (code) {
        SmsManager.RESULT_ERROR_NO_SERVICE, SmsManager.RESULT_ERROR_RADIO_OFF -> "no_network"
        else -> "failed"
    }
}
