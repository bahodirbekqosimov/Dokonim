// The switch for notifications. It belongs to this phone only.
import { useEffect, useState } from '@lynx-js/react';
import { allowNotices, areNoticesAllowed, openAppSettings } from '../../platform/device.js';
import { onPhone } from '../../platform/phone.js';
import { useShop } from '../../ui/context.jsx';
import { Toggle } from '../../ui/fields.jsx';
import { Tap } from '../../ui/Tap.jsx';

/** On or off, and a way to the phone's settings if the phone does not allow them. */
export function NoticeSettings() {
  const { app, t, state } = useShop();
  const { notices } = state;
  const [isAllowed, setAllowed] = useState(true);
  useEffect(() => {
    const check = () => setAllowed(areNoticesAllowed());
    check();
    return onPhone('wake', check); // the person comes back from the phone's settings
  }, []);
  const turn = async (isOn) => {
    app.choose('notices', { ...notices, isOn, wasAsked: true });
    if (isOn) setAllowed(await allowNotices());
  };
  return (
    <>
      <Toggle label={t('Bildirishnomalar')} value={notices.isOn} onChange={turn} />
      <text className="mut sm">{t("Qarz muddati kelgan kuni ertalab soat 9 larda xabar beradi. Mol tugayotganini ilova ochiq turganda darhol aytadi.")}</text>
      {notices.isOn && !isAllowed && (
        <>
          <text className="err sm">{t('Telefon bu ilovaga bildirishnoma chiqarishga ruxsat bermagan.')}</text>
          <view className="mt">
            <Tap className="btn sm ghost" onTap={openAppSettings}><text>{t('Telefon sozlamasini ochish')}</text></Tap>
          </view>
        </>
      )}
    </>
  );
}
