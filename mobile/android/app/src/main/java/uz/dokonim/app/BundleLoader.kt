package uz.dokonim.app

import android.content.Context
import com.lynx.tasm.provider.AbsTemplateProvider
import java.io.IOException

/** Gives the Lynx engine the pages of the app. They are inside the APK, so no internet is needed. */
class BundleLoader(context: Context) : AbsTemplateProvider() {
    private val assets = context.applicationContext.assets

    override fun loadTemplate(name: String, callback: Callback) {
        Thread {
            try {
                callback.onSuccess(assets.open(name).use { it.readBytes() })
            } catch (error: IOException) {
                callback.onFailed(error.message)
            }
        }.start()
    }
}
