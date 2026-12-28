// Subscription payments in rows. A wrong one is cancelled here.
import { useState } from 'react';
import { dayName } from '../core/texts/format.js';
import { usePanel } from './panel.jsx';
import { Confirm, Link } from './parts.jsx';
import { dayOf, sumText, t } from './texts.js';

/** One payment. A cancelled one stays in the list, crossed out. */
function PaymentRow({ payment, hasShop, onCancel }) {
  const { months, taken_at: takenAt, taken_by: person } = payment;
  const details = [hasShop && dayOf(takenAt), t('{months} oy', { months }), person].filter(Boolean).join(' · ');
  return (
    <div className={payment.cancelled_at ? 'a-row pay off' : 'a-row pay'}>
      <span>
        <b>{hasShop ? <Link to={`/admin/shops/${payment.shop_id}`}>{payment.shop_name}</Link> : dayOf(takenAt)}</b>
        <small>{details}</small>
      </span>
      <span className="sum">{sumText(payment)}</span>
      {payment.cancelled_at
        ? <small className="why">{t('Bekor qildi')}: {payment.cancelled_by}, {dayOf(payment.cancelled_at)}</small>
        : <button className="a-small" onClick={onCancel}>{t('Bekor qilish')}</button>}
    </div>
  );
}

/** `hasShop` shows the name of the shop in every row. `onChanged` loads the page again. */
export function PaymentList({ payments, hasShop = false, onChanged }) {
  const { api, show } = usePanel();
  const [chosen, setChosen] = useState(null);
  const cancel = async () => {
    const { paid_until: until } = await api.remove(`/admin/payments/${chosen.id}`);
    show(until ? t("To'lov bekor qilindi. Endi muddat: {day}", { day: dayName(until, t) })
      : t("To'lov bekor qilindi. Do'kon yana muddatsiz."));
    onChanged();
  };
  return (
    <div className="a-list">
      {payments.map((payment) => (
        <PaymentRow key={payment.id} payment={payment} hasShop={hasShop} onCancel={() => setChosen(payment)} />
      ))}
      {chosen && (
        <Confirm title={t("To'lov bekor qilinsinmi?")} button={t('Bekor qilish')} isDanger work={cancel} onClose={() => setChosen(null)}
          note={t("{shop}: {months} oylik to'lov, {sum}. Obuna muddati shu to'lovsiz qayta hisoblanadi.",
            { shop: chosen.shop_name, months: chosen.months, sum: sumText(chosen) })} />
      )}
    </div>
  );
}
