// Short guide with the main steps. It opens by itself for a new owner.
import { useState } from 'react';
import { mark } from '../../core/texts/translate.js';
import { useShop } from '../../ui/context.jsx';
import { Sheet } from '../../ui/Sheet.jsx';

const STEPS = [
  [mark('Nasiya yozish'), mark("Bosh sahifadagi qizil tugmani bosing: summani va mijozni yozing. Qarz mijoz sahifasiga tushadi.")],
  [mark("To'lov olish"), mark("Yashil tugmani bosib mijozni tanlang. Yozilgach, kvitansiyani SMS yoki Telegram orqali yuborasiz.")],
  [mark('Savdo'), mark("Mol tugmasini bosing yoki «shakar 2, non 2» deb yozing. Keyin «Naqd», «Karta» yoki «Nasiya»ni bosing.")],
  [mark('Eslatma'), mark("Bosh sahifada bugun kimga eslatish kerakligi chiqadi. Matn tayyor: faqat yuborasiz.")],
  [mark("Internet bo'lmasa ham"), mark("Yozaverasiz: hammasi telefonda saqlanadi va internet kelganda o'zi yuboriladi.")],
];

/** The window with steps. */
export function Guide() {
  const { t, nav } = useShop();
  const [step, setStep] = useState(0);
  const isLast = step === STEPS.length - 1;
  const [title, text] = STEPS[step];
  return (
    <Sheet>
      <div className="guide">
        <p className="mut sm">{step + 1} / {STEPS.length}</p>
        <h2>{t(title)}</h2>
        <p>{t(text)}</p>
        <div className="gdots">{STEPS.map(([name], index) => <i key={name} className={index === step ? 'on' : ''} />)}</div>
        <div className="twobtn">
          <button className="btn ghost" onClick={() => nav.back()}>{t("O'tkazib yuborish")}</button>
          <button className="btn" onClick={() => (isLast ? nav.back() : setStep(step + 1))}>
            {isLast ? t('Boshlash') : t('Keyingisi')}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
