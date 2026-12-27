// Buttons that send a ready text: SMS, Telegram, copy.
import { copyText, openLink, smsLink, telegramShare } from '../platform/links.js';
import { useShop } from './context.jsx';
import { Icon } from './icons.jsx';
import { Tap } from './Tap.jsx';

/** Without a phone number the SMS button is hidden. */
export function SendButtons({ phone, text, children }) {
  const { t, show } = useShop();
  const copy = async () => show(await copyText(text) ? t('Nusxalandi') : t("Nusxalab bo'lmadi"));
  return (
    <view className="cbtns">
      {phone && (
        <Tap className="cb" onTap={() => openLink(smsLink(phone, text))}><Icon name="sms" /><text>SMS</text></Tap>
      )}
      <Tap className="cb" onTap={() => openLink(telegramShare(text))}>
        <Icon name="telegram" /><text>Telegram</text>
      </Tap>
      <Tap className="cb" onTap={copy}><Icon name="book" /><text>{t('Nusxa olish')}</text></Tap>
      {children}
    </view>
  );
}
