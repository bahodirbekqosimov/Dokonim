// All subscription payments of one month.
import { addMonths, today } from '../core/dates.js';
import { MONTHS, money } from '../core/texts/format.js';
import { useKept, useLoad } from './panel.jsx';
import { Head, Wait } from './parts.jsx';
import { PaymentList } from './PaymentList.jsx';
import { t } from './texts.js';

/** "2026-12" -> "dekabr 2026". */
const monthName = (month) => `${t(MONTHS[Number(month.slice(5)) - 1])} ${month.slice(0, 4)}`;

/** The page. Two arrows change the month. */
export function PaymentsPage() {
  const thisMonth = today().slice(0, 7);
  const [month, setMonth] = useKept('payments.month', thisMonth);
  const load = useLoad(`/admin/payments?month=${month}`);
  const move = (by) => setMonth(addMonths(`${month}-01`, by).slice(0, 7));
  const taken = (load.data ?? []).filter((payment) => !payment.cancelled_at);
  const total = taken.reduce((sum, payment) => sum + payment.amount, 0);
  return (
    <>
      <Head title={t("To'lovlar")}>
        <div className="a-month">
          <button onClick={() => move(-1)} aria-label={t('Oldingi oy')}>‹</button>
          <b aria-live="polite">{monthName(month)}</b>
          <button onClick={() => move(1)} disabled={month >= thisMonth} aria-label={t('Keyingi oy')}>›</button>
        </div>
      </Head>
      {!load.data && <Wait load={load} />}
      {load.data && (
        <>
          <p className="a-total"><span>{t("{count} ta to'lov", { count: taken.length })}</span><b>{money(total, t)}</b></p>
          {load.data.length > 0 ? <PaymentList payments={load.data} hasShop onChanged={load.reload} />
            : <p className="a-empty">{t("Bu oyda to'lov yozilmagan. To'lov do'konning o'z sahifasida yoziladi.")}</p>}
        </>
      )}
    </>
  );
}
