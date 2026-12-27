// The PIN lock. It opens without internet.
import { useState } from 'react';
import { useShop } from '../../ui/context.jsx';
import { Logo } from '../../ui/icons.jsx';
import { PinPad } from '../../ui/PinPad.jsx';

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
    <div id="lock">
      <div className="lk">
        <div className="mk"><Logo /></div>
        <h1>{state.session.account.name}</h1>
        <p className="mt">{user.name}</p>
        {isLeaving ? (
          <>
            <p>{t("Bu telefondan chiqasiz. Yuborilmagan yozuvlar saqlanib qoladi va shu odam qayta kirganda yuboriladi.")}</p>
            <button className="btn" onClick={() => app.session.logout()}>{t('Chiqish')}</button>
            <button className="lnk" onClick={() => setLeaving(false)}>{t('Qolish')}</button>
          </>
        ) : (
          <>
            <PinPad title={t('PIN kodni kiriting')} onDone={check} />
            <button className="lnk mt" onClick={() => setLeaving(true)}>
              {t('PIN esdan chiqdi yoki boshqa odam kiradi')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
