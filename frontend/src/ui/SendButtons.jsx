// Buttons that send a ready text: SMS, Telegram, copy.
import { copyText, smsLink, telegramShare } from '../platform/share.js';
import { useShop } from './context.jsx';
import { Icon } from './icons.jsx';

/** Without a phone number the SMS button is hidden. */
export function SendButtons({ phone, text, children }) {
  const { t, show } = useShop();
  const copy = async () => show(await copyText(text) ? t('Nusxalandi') : t("Nusxalab bo'lmadi"));
  return (
    <div className="cbtns">
      {phone && (
        <a className="cb" href={smsLink(phone, text)}><Icon name="sms" /><span>SMS</span></a>
      )}
      <a className="cb" href={telegramShare(text)} target="_blank" rel="noopener noreferrer">
        <Icon name="telegram" /><span>Telegram</span>
      </a>
      <button className="cb" onClick={copy}><Icon name="book" /><span>{t('Nusxa olish')}</span></button>
      {children}
    </div>
  );
}
