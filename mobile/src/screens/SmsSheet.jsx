// Sending an SMS from the SIM card of this phone: the person reads the text and confirms it.
import { useEffect, useRef, useState } from '@lynx-js/react';
import { phoneText } from 'core/texts/format.js';
import { smsText } from 'core/texts/receipt.js';
import { mark } from 'core/texts/translate.js';
import { countSms, openAppSettings, sendSms } from '../platform/device.js';
import { openLink, smsLink } from '../platform/links.js';
import { useShop } from '../ui/context.jsx';
import { TextField } from '../ui/fields.jsx';
import { ErrorText, Sheet } from '../ui/Sheet.jsx';
import { Tap } from '../ui/Tap.jsx';

/** Why the SMS did not go. The names come from SmsModule.kt. */
const PROBLEMS = {
  no_text: mark('Xabar matnini yozing.'),
  no_sim: mark("Bu telefonda SIM karta yo'q."),
  not_allowed: mark('Telefon bu ilovaga SMS yuborishga ruxsat bermadi. Sozlamada ruxsat bering yoki xabarni SMS ilovasida oching.'),
  no_network: mark("Mobil tarmoq yo'q. Birozdan keyin qayta urining."),
  failed: mark('SMS ketmadi. Balans va tarmoqni tekshiring.'),
  waiting: mark('Telefon hali javob bermadi. Qayta yuborishdan oldin SMS ilovasida tekshiring.'),
};

/** The window. `onSent` runs when the SMS has gone or was given to the SMS app of the phone. */
export function SmsSheet({ name, phone, text = '', onSent }) {
  const { t, nav, show } = useShop();
  const [message, setMessage] = useState(() => smsText(text));
  const [count, setCount] = useState(0);
  const [problem, setProblem] = useState('');
  const [isBusy, setBusy] = useState(false);
  const isOpen = useRef(true);
  useEffect(() => () => { isOpen.current = false; }, []);
  useEffect(() => { setCount(countSms(message)); }, [message]);

  const change = (typed) => {
    setMessage(typed);
    setProblem('');
  };
  const send = async () => {
    if (!message.trim()) return setProblem('no_text');
    setProblem('');
    setBusy(true);
    const answer = await sendSms(phone, message.trim());
    if (answer === 'sent') {
      // The person may have closed the window while the SMS was on its way.
      if (isOpen.current) nav.back();
      show(t('SMS yuborildi'));
      return onSent?.();
    }
    if (!isOpen.current) return show(t(PROBLEMS[answer]));
    setBusy(false);
    return setProblem(answer);
  };
  const openSmsApp = () => {
    openLink(smsLink(phone, message));
    nav.back();
    onSent?.();
  };
  return (
    <Sheet title={t('SMS yuborish')}>
      <text className="p">{name && <text className="b">{name} · </text>}{phoneText(phone)}</text>
      <TextField className="fld long tall" label={t('Xabar matni')} value={message} onChange={change} />
      <text className="p mut sm">{t("{count} ta SMS bo'ladi. Shu telefonning SIM kartasidan ketadi, haqini operator oladi.", { count })}</text>
      <ErrorText>{problem && t(PROBLEMS[problem])}</ErrorText>
      {problem === 'not_allowed' && (
        <>
          <text className="p mut sm">{t("Telefon so'ramasdan rad etsa: sozlamani oching, yuqoridagi ⋮ ni bosib «Cheklangan sozlamalarga ruxsat berish»ni tanlang (Android 15 va yangisi), keyin Ruxsatlar bo'limida SMSni yoqing.")}</text>
          <Tap className="btn ghost" onTap={openAppSettings}><text>{t('Telefon sozlamasini ochish')}</text></Tap>
        </>
      )}
      <view className="twobtn">
        <Tap className="btn ghost" onTap={() => nav.back()}><text>{t('Bekor qilish')}</text></Tap>
        <Tap className="btn" isOff={isBusy} onTap={send}><text>{isBusy ? t('Yuborilmoqda…') : t('Yuborish')}</text></Tap>
      </view>
      <Tap className="lnk" onTap={openSmsApp}><text>{t('SMS ilovasida ochish')}</text></Tap>
    </Sheet>
  );
}
