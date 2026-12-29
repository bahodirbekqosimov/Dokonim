package uz.dokonim.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject

// A notification older than this is not news any more, for example when the phone was off for a day.
private const val FRESH = 12 * 60 * 60 * 1000L
// The phone may show it so much later. Android does not accept a shorter time without one more permission.
private const val LATEST = 10 * 60 * 1000L

/**
 * Shows notifications: at once, or at a planned time, when the app may be closed.
 * The pages plan them beforehand (core/data/notices.js); here they wait in the phone's memory with one alarm for the next.
 */
object Notices {
    /** Name of the value that tells MainActivity which notification was pressed. */
    const val PRESSED = "notice"

    private fun memory(context: Context) = context.getSharedPreferences("notices", Context.MODE_PRIVATE)

    /** Puts a new plan in the place of the old one: a list of {at, kind, title, text}. `names` are the kinds for the phone's settings. */
    fun plan(context: Context, notices: String, names: String) {
        memory(context).edit().putString("names", names).apply()
        keep(context, JSONArray(notices).objects().filter { it.getLong("at") > System.currentTimeMillis() })
    }

    /** Shows what has come by now and sets the alarm for the next one. */
    fun showDue(context: Context) {
        val now = System.currentTimeMillis()
        val planned = JSONArray(memory(context).getString("plan", "[]")).objects()
        val (due, later) = planned.partition { it.getLong("at") <= now }
        due.filter { it.getLong("at") > now - FRESH }
            .forEach { show(context, it.getString("kind"), it.getString("title"), it.getString("text")) }
        keep(context, later)
    }

    /** Shows one now. A new one of the same kind takes the place of the old one. */
    fun show(context: Context, kind: String, title: String, text: String) {
        val names = JSONObject(memory(context).getString("names", "{}")!!)
        val channel = NotificationChannelCompat.Builder(kind, NotificationManagerCompat.IMPORTANCE_DEFAULT)
            .setName(names.optString(kind, context.getString(R.string.app_name))).build()
        val open = Intent(context, MainActivity::class.java).putExtra(PRESSED, kind).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val notification = NotificationCompat.Builder(context, kind)
            .setSmallIcon(R.drawable.ic_notice).setColor(context.getColor(R.color.green))
            .setContentTitle(title).setContentText(text).setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setContentIntent(PendingIntent.getActivity(context, kind.hashCode(), open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            .setAutoCancel(true).build()
        val manager = NotificationManagerCompat.from(context)
        manager.createNotificationChannel(channel)
        try {
            manager.notify(kind.hashCode(), notification)
        } catch (_: SecurityException) {
            // The person has not allowed notifications.
        }
    }

    /** Remembers the plan and sets the alarm. If the phone sleeps deeply at that time, it comes when the phone is taken in hand. */
    private fun keep(context: Context, planned: List<JSONObject>) {
        memory(context).edit().putString("plan", JSONArray(planned).toString()).apply()
        val alarms = context.getSystemService(AlarmManager::class.java)
        val alarm = PendingIntent.getBroadcast(context, 0, Intent(context, NoticeReceiver::class.java), PendingIntent.FLAG_IMMUTABLE)
        val next = planned.minOfOrNull { it.getLong("at") }
        if (next == null) alarms.cancel(alarm)
        else alarms.setWindow(AlarmManager.RTC_WAKEUP, next, LATEST, alarm)
    }

    private fun JSONArray.objects() = List(length()) { getJSONObject(it) }
}

/** Wakes up at the alarm. Also after the phone was turned on and after an update of the app: then the alarm is lost. */
class NoticeReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = Notices.showDue(context)
}
