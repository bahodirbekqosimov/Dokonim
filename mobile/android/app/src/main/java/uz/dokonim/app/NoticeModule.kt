package uz.dokonim.app

import android.Manifest
import android.content.Context
import android.os.Build
import androidx.core.app.NotificationManagerCompat
import com.lynx.jsbridge.LynxMethod
import com.lynx.jsbridge.LynxModule
import com.lynx.react.bridge.Callback

/** Notifications for the pages. In JavaScript it is NativeModules.Notices. */
class NoticeModule(context: Context, activity: Any) : LynxModule(context, activity) {
    private val window = activity as MainActivity

    /** Remembers what to show later, instead of the old plan. An empty list "[]" cancels everything. */
    @LynxMethod
    fun plan(notices: String, names: String) = Notices.plan(window.applicationContext, notices, names)

    /** Shows a notification now. `kind` is "debts" or "goods". */
    @LynxMethod
    fun show(kind: String, title: String, text: String) = Notices.show(window.applicationContext, kind, title, text)

    @LynxMethod
    fun isAllowed(): Boolean = NotificationManagerCompat.from(window).areNotificationsEnabled()

    /** Asks the person for the permission (Android 13 and newer). The callback gets true if notifications are allowed. */
    @LynxMethod
    fun allow(callback: Callback) = window.runOnUiThread {
        if (isAllowed() || Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) callback.invoke(isAllowed())
        else window.requests.withPermission(Manifest.permission.POST_NOTIFICATIONS, refused = { callback.invoke(false) }) {
            callback.invoke(isAllowed())
        }
    }
}
