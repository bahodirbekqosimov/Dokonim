// Writing a subscription payment. The new end of the subscription is shown before saving.
import { useState } from 'react';
import { today } from '../core/dates.js';
import { endAfterPayment } from '../core/rules/subscription.js';
import { dayName } from '../core/texts/format.js';
import { Choice, MoneyField } from '../ui/fields.jsx';
import { newId, usePanel } from './panel.jsx';
import { Confirm } from './parts.jsx';
import { endText, METHODS, sumText, t } from './texts.js';

const MONTHS = [1, 3, 6, 12];
/** The price of one month in the last payment of any shop. */
const PRICE = 'dokonim_month_price';

/** What one month cost this shop the last time, or another shop. 0 if nobody has paid yet. */
function monthPrice(shop) {
  const last = shop.payments.find((one) => one.amount > 0 && !one.cancelled_at);
  return last ? Math.round(last.amount / last.months) : Number(localStorage.getItem(PRICE)) || 0;
}

/** `onSaved` loads the shop again. */
export function PaymentForm({ shop, onSaved }) {
  const { api, show } = usePanel();
  const [months, setMonths] = useState(1);
  const [method, setMethod] = useState('cash');
  const [typed, setTyped] = useState(null); // null: the sum is counted from the price of a month
  const [error, setError] = useState('');
  const [isAsking, setAsking] = useState(false);
  // The server writes a payment with the same id only once, even if the internet breaks and it is sent again.
  const [id, setId] = useState(newId);

  const isGift = method === 'gift';
  const amount = isGift ? 0 : typed ?? (monthPrice(shop) * months || '');
  const { paid_until: until } = shop.subscription;
  const newEnd = endAfterPayment(until, today(), months);

  /** Empties the form for the next payment. */
  const clear = () => {
    setId(newId());
    setTyped(null);
    setMonths(1);
    setMethod('cash');
  };

  /** The button of the form only asks: a payment is money, so it is never written by one click. */
  const ask = (event) => {
    event.preventDefault();
    if (!isGift && !amount) setError(t('Summani yozing.'));
    else setAsking(true);
  };

  const save = async () => {
    try {
      const answer = await api.post(`/admin/shops/${shop.id}/payments`, { id, months, amount, method });
      if (!isGift) localStorage.setItem(PRICE, Math.round(amount / months));
      show(t("{shop}: {months} oy yozildi, {day} gacha", { shop: shop.name, months, day: dayName(answer.paid_until, t) }));
      clear();
    } catch (failure) {
      if (failure.code === 'payment_exists') clear();
      throw failure;
    } finally {
      onSaved(); // after a broken connection the list shows whether the payment was written
    }
  };

  return (
    <form className="a-card" onSubmit={ask}>
      <h2>{t("To'lov yozish")}</h2>
      <Choice label={t('Necha oyga')} value={months} onChange={setMonths}
        options={MONTHS.map((count) => ({ value: count, label: t('{count} oy', { count }) }))} />
      <Choice label={t("Qanday to'ladi")} value={method} onChange={setMethod}
        options={Object.entries(METHODS).map(([value, label]) => ({ value, label: t(label) }))} />
      {isGift ? <p className="mut sm">{t("Pul olinmaydi, muddat bepul uzaytiriladi.")}</p>
        : <MoneyField label={t("Summa, so'm")} value={amount} onChange={(sum) => { setTyped(sum); setError(''); }} />}
      <p className="a-preview">
        <span>{endText(shop.subscription)}</span> → <b>{t('{day} gacha', { day: dayName(newEnd, t) })}</b>
      </p>
      {!until && <p className="a-warn">{t("Bu do'kon hozir muddatsiz bepul. To'lovdan keyin unda muddat paydo bo'ladi.")}</p>}
      {shop.is_blocked && <p className="a-warn">{t("Do'kon bloklangan. To'lov uni ochmaydi, blokdan alohida chiqariladi.")}</p>}
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn">{t("To'lovni yozish")}</button>
      {isAsking && (
        <Confirm title={t("To'lov yozilsinmi?")} button={t('Ha, yozish')} work={save} onClose={() => setAsking(false)}
          note={t("{shop}: {months} oyga, {sum}. Obuna {day} gacha bo'ladi.",
            { shop: shop.name, months, sum: sumText({ amount, method }), day: dayName(newEnd, t) })} />
      )}
    </form>
  );
}
