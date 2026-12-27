package uz.dokonim.app

import android.app.Application
import com.lynx.service.http.LynxHttpService
import com.lynx.service.log.LynxLogService
import com.lynx.tasm.LynxEnv
import com.lynx.tasm.service.LynxServiceCenter

/** Prepares the Lynx engine once, before the first screen opens. */
class DokonimApplication : Application() {
    /** The phone's memory. It is opened when somebody needs it for the first time. */
    val database by lazy { ShopDatabase(this) }

    override fun onCreate() {
        super.onCreate()
        LynxServiceCenter.inst().registerService(LynxLogService)
        LynxServiceCenter.inst().registerService(LynxHttpService)
        LynxEnv.inst().init(this, null, null, null)
        LynxEnv.inst().registerModule("Storage", StorageModule::class.java)
    }
}
