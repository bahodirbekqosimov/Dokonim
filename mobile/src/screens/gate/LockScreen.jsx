// The PIN lock. It opens without internet.
import { useState } from '@lynx-js/react';
import { useShop } from '../../ui/context.jsx';
import { Logo } from '../../ui/icons.jsx';
import { PinPad } from '../../ui/PinPad.jsx';
import { Tap } from '../../ui/Tap.jsx';

/** Asks for the PIN of the person who is logged in on this phone. */
export function LockScreen() {
  const { app, t, user, show, state } = useShop();
  const [isLeaving, setLeaving] = useState(false);

  /** Checks the PIN. Returns the text of the problem. */
  async function check(pin) {
    const result = await app.session.unlock(pin);
    if (result.ok) {
      show(`${t('Xush kelibsiz')}, ${user.name}`);
      return '';
    }
    return result.waitSeconds > 0
      ? t("Juda ko'p xato urinish. {seconds} soniya kuting.", { seconds: result.waitSeconds })
      : t("PIN noto'g'ri.");
  }

  return (
    <view className="lock">
      <view className="lk">
        <Logo className="big-logo" />
        <text className="h1">{state.session.account.name}</text>
        <text className="p mt">{user.name}</text>
        {isLeaving ? (
          <>
            <text className="p">{t("Bu telefondan chiqasiz. Yuborilmagan yozuvlar saqlanib qoladi va shu odam qayta kirganda yuboriladi.")}</text>
            <Tap className="btn" onTap={() => app.session.logout()}><text>{t('Chiqish')}</text></Tap>
            <Tap className="lnk" onTap={() => setLeaving(false)}><text>{t('Qolish')}</text></Tap>
          </>
        ) : (
          <>
            <PinPad title={t('PIN kodni kiriting')} onDone={check} />
            <Tap className="lnk mt" onTap={() => setLeaving(true)}>
              <text>{t('PIN esdan chiqdi yoki boshqa odam kiradi')}</text>
            </Tap>
          </>
        )}
      </view>
    </view>
  );
}
