package uz.dokonim.app

import android.text.InputType
import android.text.method.PasswordTransformationMethod
import com.lynx.tasm.behavior.LynxContext
import com.lynx.xelement.input.LynxUIInput

/** A field for a PIN: hidden digits and the number keyboard. Lynx has only one of them at a time. In JSX it is <pin-input>. */
class PinInput(context: LynxContext) : LynxUIInput(context) {
    override fun onPropsUpdated() {
        super.onPropsUpdated()
        mView.inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD
        mView.transformationMethod = PasswordTransformationMethod.getInstance()
    }
}
