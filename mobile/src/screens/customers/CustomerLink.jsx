// The customer's own page: a QR code and a link where they see only their debt.
import qrcode from 'qrcode-generator';
import { useEffect, useState } from '@lynx-js/react';
import { errorText } from 'core/texts/errors.js';
import { useShop } from '../../ui/context.jsx';
import { SendButtons } from '../../ui/SendButtons.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';
import { Tap } from '../../ui/Tap.jsx';

/** Picture of a QR code as SVG. */
function QrCode({ text }) {
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  return <view className="qr"><svg className="qr-picture" content={code.createSvgTag({ scalable: true, margin: 2 })} /></view>;
}

/** The window. The page exists only after the shop turns it on. */
export function CustomerLink({ id }) {
  const { app, t, tables, show } = useShop();
  const customer = tables.customers.get(id);
  const [code, setCode] = useState(customer.share_code);
  const [error, setError] = useState('');
  useEffect(() => setCode(customer.share_code), [customer.share_code]);
  const link = `${lynx.__globalProps.siteUrl}/q/${code}`;

  /** Turns the page on or off. The old link never works again. */
  const change = async (isOn) => {
    try {
      const answer = isOn ? await app.api.post(`/customers/${id}/share`) : await app.api.remove(`/customers/${id}/share`);
      setCode(answer.share_code);
      app.syncNow();
      show(isOn ? t('Sahifa ochildi') : t('Sahifa yopildi'));
    } catch (failure) {
      if (!failure.code) throw failure;
      setError(errorText(failure, t));
    }
  };
  return (
    <Sheet title={t('Mijoz sahifasi (QR)')}>
      <text className="p mut sm">{t("Mijoz shu havola orqali faqat o'z qarzi va to'lovlarini ko'radi. Unda baho va izohlaringiz ko'rinmaydi.")}</text>
      {code ? (
        <>
          <QrCode text={link} />
          <text className="p center sm link">{link}</text>
          <SendButtons name={customer.name} phone={customer.phone} text={`${customer.name}, ${t("qarzingizni shu yerda ko'ring")}: ${link}`} />
          <Tap className="btn danger" onTap={() => change(false)}><text>{t('Sahifani yopish')}</text></Tap>
        </>
      ) : (
        <Tap className="btn" onTap={() => change(true)}><text>{t('Sahifani ochish')}</text></Tap>
      )}
      <ErrorText>{error}</ErrorText>
    </Sheet>
  );
}
