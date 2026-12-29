// Buttons that send a ready text: SMS, Telegram, copy.
import { copyText, openLink, telegramShare } from '../platform/links.js';
import { useShop } from './context.jsx';
import { Icon } from './icons.jsx';
import { Tap } from './Tap.jsx';

/** Without a phone number the SMS button is hidden. `onSent` runs after an SMS has gone. */
export function SendButtons({ name, phone, text, onSent, children }) {
  const { t, nav, show } = useShop();
  const copy = async () => show(await copyText(text) ? t('Nusxalandi') : t("Nusxalab bo'lmadi"));
  return (
    <view className="cbtns">
      {phone && (
        <Tap className="cb" onTap={() => nav.open('sms', { name, phone, text, onSent })}><Icon name="sms" /><text>SMS</text></Tap>
      )}
      <Tap className="cb" onTap={() => openLink(telegramShare(text))}>
        <Icon name="telegram" /><text>Telegram</text>
      </Tap>
      <Tap className="cb" onTap={copy}><Icon name="book" /><text>{t('Nusxa olish')}</text></Tap>
      {children}
    </view>
  );
}
