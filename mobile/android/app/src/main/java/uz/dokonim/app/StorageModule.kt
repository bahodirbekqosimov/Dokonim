package uz.dokonim.app

import android.content.Context
import com.lynx.jsbridge.LynxMethod
import com.lynx.jsbridge.LynxModule
import com.lynx.react.bridge.Callback
import org.json.JSONObject

/** Lets the JavaScript part read and change the phone's memory. There it is NativeModules.Storage. */
class StorageModule(context: Context) : LynxModule(context) {
    private val database = (context.applicationContext as DokonimApplication).database

    /** Returns everything that is saved, as one JSON text. */
    @LynxMethod
    fun load(): String = database.loadAll()

    /** Saves changes in one step. The callback gets the text of the problem, or an empty text. */
    @LynxMethod
    fun change(changes: String, callback: Callback) {
        val problem = runCatching { database.change(JSONObject(changes)) }.exceptionOrNull()
        callback.invoke(problem?.let { it.message ?: it.javaClass.simpleName } ?: "")
    }
}
