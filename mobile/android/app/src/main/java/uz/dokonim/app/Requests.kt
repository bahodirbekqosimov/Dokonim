package uz.dokonim.app

import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions

/**
 * What the app asks from the person: a permission, a barcode in front of the camera or a file.
 * Android wants it to be created together with the window.
 */
class Requests(private val window: ComponentActivity) {
    private var onPermission: (Boolean) -> Unit = {}
    private var onCode: (String) -> Unit = {}
    private var onFile: (Uri?) -> Unit = {}

    private val permissions = window.registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        onPermission(it.values.any { isAllowed -> isAllowed })
    }
    private val scanner = window.registerForActivityResult(ScanContract()) { onCode(it.contents ?: "") }
    private val files = window.registerForActivityResult(ActivityResultContracts.OpenDocument()) { onFile(it) }

    /** Runs the work if the person allows it now or has allowed it before. One of the names is enough. */
    fun withPermission(vararg names: String, refused: () -> Unit, work: () -> Unit) {
        val isAllowed = names.any { ContextCompat.checkSelfPermission(window, it) == PackageManager.PERMISSION_GRANTED }
        if (isAllowed) return work()
        onPermission = { if (it) work() else refused() }
        permissions.launch(arrayOf(*names))
    }

    /** Opens the camera. The answer is the code, or an empty text if the person went back. */
    fun scanCode(title: String, answer: (String) -> Unit) {
        onCode = answer
        scanner.launch(ScanOptions().setPrompt(title).setBeepEnabled(false).setOrientationLocked(true))
    }

    /** Opens the phone's files. The answer is null if nothing was chosen. */
    fun pickFile(types: Array<String>, answer: (Uri?) -> Unit) {
        onFile = answer
        files.launch(types)
    }
}
