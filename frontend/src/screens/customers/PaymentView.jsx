// One payment: send the receipt again or cancel it.
import { debtOf } from '../../core/data/ledger.js';
import { money, momentLabel } from '../../core/texts/format.js';
import { paymentReceipt, shopTitle } from '../../core/texts/messages.js';
import { useShop } from '../../ui/context.jsx';
import { SendButtons } from '../../ui/SendButtons.jsx';
import { Sheet } from '../../ui/Sheet.jsx';
import { canUndo } from '../../core/data/rights.js';

/** The window. */
export function PaymentView({ id }) {
  const { t, nav, tables, debts, state, branch, branches, user, personName } = useShop();
  const payment = tables.payments.get(id);
  const customer = tables.customers.get(payment.customer_id);
  const text = paymentReceipt({ amount: payment.amount, time: payment.happened_at,
    debt: debtOf(debts, customer.id).debt,
    shop: shopTitle(state.session.account, branch, branches) }, t);
  return (
    <Sheet title={t("To'lov")}>
      <div className="bigsum green">{money(payment.amount, t)}</div>
      <p>{customer.name} · {payment.method === 'card' ? t('Karta') : t('Naqd')}</p>
      <p className="mut sm">{momentLabel(payment.happened_at, t)} · {personName(payment.created_by)}</p>
      <SendButtons phone={customer.phone} text={text} />
      {canUndo(payment, user) && (
        <button className="btn danger" onClick={() => nav.replace('confirm', {
          question: t("To'lov bekor qilinsinmi?"), note: t("Qarz yana ko'payadi."),
          action: 'payment.cancel', data: { id } })}>{t('Bekor qilish')}</button>
      )}
    </Sheet>
  );
}
