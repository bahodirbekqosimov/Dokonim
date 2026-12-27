// List of sales by day. Days that the phone no longer keeps are asked from the server.
import { useEffect, useState } from 'react';
import { activeRows } from '../../core/data/tables.js';
import { addDays, localDay } from '../../core/dates.js';
import { dayLabel, localTimeOf, money, number } from '../../core/texts/format.js';
import { paymentOfSale } from '../../core/texts/messages.js';
import { useShop } from '../../ui/context.jsx';
import { BackLink, Empty } from '../../ui/rows.jsx';

const KEPT_DAYS = 90;

/** Buttons "‹ Bugun ›". */
export function DayChooser({ value, onChange }) {
  const { t, day } = useShop();
  return (
    <div className="dnav">
      <button aria-label={t('Oldingi kun')} onClick={() => onChange(addDays(value, -1))}>‹</button>
      <b>{dayLabel(value, t)}</b>
      <button aria-label={t('Keyingi kun')} disabled={value >= day}
        onClick={() => onChange(addDays(value, 1))}>›</button>
    </div>
  );
}

/** Sales of an old day from the server, or null while they are loading. */
function useOldSales(day, isOld) {
  const { app, branch } = useShop();
  const [answer, setAnswer] = useState(null);
  useEffect(() => {
    if (!isOld) return undefined;
    let isActual = true;
    setAnswer(null);
    app.api.get('/sales', { first: day, last: day, branch_id: branch.id })
      .then((sales) => isActual && setAnswer({ sales }))
      .catch((error) => isActual && setAnswer({ sales: [], error }));
    return () => { isActual = false; };
  }, [day, isOld, app, branch.id]);
  return answer;
}

/** The page. */
export function SalesPage() {
  const { t, nav, tables, day, branch, personName } = useShop();
  const [chosen, setChosen] = useState(day);
  const isOld = chosen < addDays(day, -KEPT_DAYS);
  const old = useOldSales(chosen, isOld);
  const ofDay = (rows) => rows.filter((row) => localDay(row.happened_at) === chosen && row.branch_id === branch.id);
  const sales = (isOld ? old?.sales ?? [] : ofDay(activeRows(tables, 'sales')))
    .sort((one, two) => Date.parse(two.happened_at) - Date.parse(one.happened_at));
  const returns = isOld ? [] : ofDay(activeRows(tables, 'returns'));
  const total = sales.reduce((sum, sale) => sum + sale.total, 0);
  const back = returns.reduce((sum, row) => sum + row.total, 0);
  return (
    <>
      <BackLink label={t('Savdo')} />
      <div className="head"><h1>{t('Savdolar')}</h1><DayChooser value={chosen} onChange={setChosen} /></div>
      <div className="kpis">
        <div className="kpi gr"><span>{t('Savdo')}</span><b>{money(total, t)}</b></div>
        <div className="kpi"><span>{t('Soni')}</span><b>{sales.length}</b></div>
        <div className="kpi"><span>{t('Qaytarildi')}</span><b>{money(back, t)}</b></div>
      </div>
      {isOld && !old && <p className="mut">{t('Yuklanmoqda…')}</p>}
      {isOld && old?.error && <p className="err">{t('Eski kunlarni ko\'rish uchun internet kerak.')}</p>}
      {sales.length === 0 && (!isOld || old) && <Empty title={t("Bu kunda savdo yo'q")} />}
      {sales.length > 0 && (
        <div className="box2">
          {sales.map((sale) => (
            <button key={sale.id} className="irow" disabled={isOld}
              onClick={() => nav.open('saleView', { id: sale.id })}>
              <span>
                <b>{sale.lines.map((line) => line.name).join(', ')}</b>
                <small>
                  {sale.number ? `№ ${sale.number}` : t('yuborilmagan')} · {localTimeOf(sale.happened_at)} ·{' '}
                  {paymentOfSale(sale, t)}
                  {sale.customer_id && ` · ${tables.customers.get(sale.customer_id)?.name ?? ''}`}
                  {personName(sale.created_by) && ` · ${personName(sale.created_by)}`}
                </small>
              </span>
              <b className={sale.credit > 0 ? 'coral' : ''}>{number(sale.total)}</b>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
