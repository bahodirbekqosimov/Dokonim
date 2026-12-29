package uz.dokonim.app

import android.content.Intent
import android.content.res.Configuration
import android.net.ConnectivityManager
import android.net.Network
import android.os.Build
import android.os.Bundle
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.lynx.react.bridge.JavaOnlyArray
import com.lynx.tasm.LynxView
import com.lynx.tasm.LynxViewBuilder
import com.lynx.tasm.behavior.Behavior
import com.lynx.tasm.behavior.LynxContext
import com.lynx.xelement.input.LynxUIInput
import com.lynx.xelement.input.LynxUIInputShadowNode
import com.lynx.xelement.input.LynxUITextArea
import com.lynx.xelement.input.LynxUITextAreaShadowNode
import com.lynx.xelement.svg.BehaviorGenerator

private const val BIG_TEXT = "big_text"

/** The only window of the app. It shows the pages written in JavaScript and tells them what happens to the phone. */
class MainActivity : ComponentActivity() {
    private lateinit var page: LynxView

    /** Permissions, the camera and files. */
    val requests = Requests(this)

    /** What the pages must know about the phone. In JavaScript it is lynx.__globalProps. */
    private val facts = mutableMapOf<String, Any>()

    private val internet = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) = tell("wake")
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        page = createPage()
        val frame = FrameLayout(this)
        frame.addView(page)
        setContentView(frame)
        facts += mapOf("apiUrl" to BuildConfig.API_URL, "siteUrl" to BuildConfig.SITE_URL,
            "deviceName" to "${Build.MANUFACTURER} ${Build.MODEL}",
            "isDark" to isDark(resources.configuration), "top" to 0, "bottom" to 0, "hasKeyboard" to false,
            "notice" to pressedNotice(intent))
        page.setGlobalProps(facts)
        followBars(frame)
        page.renderTemplateUrl("main.lynx.bundle", "")
        // The page decides what "Back" means: close a window, go to the previous page or leave.
        onBackPressedDispatcher.addCallback(this) { tell("back") }
        getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(internet)
    }

    /** A notification was pressed while the app was in the background or in the list of the last apps. */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val kind = pressedNotice(intent)
        if (kind.isEmpty()) return
        update("notice" to kind) // for pages that are only starting: they read it as a fact
        tell("notice", kind)
    }

    /** The kind of the pressed notification, or an empty text. It is taken out, so it opens its page only once. */
    private fun pressedNotice(intent: Intent): String =
        (intent.getStringExtra(Notices.PRESSED) ?: "").also { intent.removeExtra(Notices.PRESSED) }

    override fun onStart() {
        super.onStart()
        page.onEnterForeground()
        tell("wake")
    }

    override fun onStop() {
        tell("sleep")
        page.onEnterBackground()
        super.onStop()
    }

    override fun onDestroy() {
        getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(internet)
        page.destroy()
        super.onDestroy()
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        update("isDark" to isDark(newConfig))
    }

    /** Creates the view that runs the JavaScript pages. */
    private fun createPage(): LynxView {
        val builder = LynxViewBuilder()
        builder.setTemplateProvider(BundleLoader(this))
        builder.setDensity(pageDensity())
        builder.registerModule("Phone", PhoneModule::class.java, this)
        builder.registerModule("Device", DeviceModule::class.java, this)
        builder.registerModule("Printer", PrintModule::class.java, this)
        builder.registerModule("Sms", SmsModule::class.java, this)
        builder.registerModule("Notices", NoticeModule::class.java, this)
        builder.addBehaviors(BehaviorGenerator.getBehaviors()) // <svg>
        builder.addBehavior(object : Behavior("input") {
            override fun createUI(context: LynxContext) = LynxUIInput(context)
            override fun createShadowNode() = LynxUIInputShadowNode()
        })
        builder.addBehavior(object : Behavior("pin-input") {
            override fun createUI(context: LynxContext) = PinInput(context)
            override fun createShadowNode() = LynxUIInputShadowNode()
        })
        builder.addBehavior(object : Behavior("textarea") {
            override fun createUI(context: LynxContext) = LynxUITextArea(context)
            override fun createShadowNode() = LynxUITextAreaShadowNode()
        })
        val page = builder.build(this)
        // With a real keyboard Android makes the chosen view darker. Here that is the whole page.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) page.defaultFocusHighlightEnabled = false
        return page
    }

    /** Tells the page how high the phone's own bars are, and lifts the page above the keyboard. */
    private fun followBars(frame: FrameLayout) {
        ViewCompat.setOnApplyWindowInsetsListener(frame) { _, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val keyboard = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
            val density = pageDensity()
            frame.setPadding(bars.left, 0, bars.right, keyboard)
            update("top" to bars.top / density, "bottom" to bars.bottom / density, "hasKeyboard" to (keyboard > 0))
            WindowInsetsCompat.CONSUMED
        }
    }

    /** Real pixels in one point of the page. With large text everything on the page is 15% bigger. */
    private fun pageDensity() = resources.displayMetrics.density * if (hasBigText()) 1.15f else 1f

    private fun hasBigText() = getPreferences(MODE_PRIVATE).getBoolean(BIG_TEXT, false)

    /** Turns the large text on or off. The page is opened again if the choice has changed. */
    fun useBigText(isBig: Boolean) {
        if (isBig == hasBigText()) return
        getPreferences(MODE_PRIVATE).edit().putBoolean(BIG_TEXT, isBig).commit()
        recreate()
    }

    /** Changes some facts and draws the page again with them. */
    private fun update(vararg changes: Pair<String, Any>) {
        if (changes.all { (name, value) -> facts[name] == value }) return
        facts += changes
        page.updateGlobalProps(facts)
    }

    /** Sends an event to the page: "back", "wake", "sleep" or "notice" with its kind. */
    private fun tell(event: String, vararg details: String) = page.sendGlobalEvent(event, JavaOnlyArray.of(*details))

    private fun isDark(configuration: Configuration) =
        configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
}
