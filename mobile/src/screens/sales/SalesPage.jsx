// List of sales by day. Days that the phone no longer keeps are asked from the server.
import { useEffect, useState } from '@lynx-js/react';
import { activeRows } from 'core/data/tables.js';
import { addDays, localDay } from 'core/dates.js';
import { dayLabel, localTimeOf, money, number } from 'core/texts/format.js';
import { paymentOfSale } from 'core/texts/messages.js';
import { useShop } from '../../ui/context.jsx';
import { LongList } from '../../ui/LongList.jsx';
import { BackLink, Empty } from '../../ui/rows.jsx';
import { Tap } from '../../ui/Tap.jsx';

const KEPT_DAYS = 90;

/** Buttons "‹ Bugun ›". */
export function DayChooser({ value, onChange }) {
  const { t, day } = useShop();
  return (
    <view className="dnav">
      <Tap onTap={() => onChange(addDays(value, -1))}><text>‹</text></Tap>
      <text className="b">{dayLabel(value, t)}</text>
      <Tap isOff={value >= day}
        onTap={() => onChange(addDays(value, 1))}><text>›</text></Tap>
    </view>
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
      <view className="head"><text className="h1">{t('Savdolar')}</text><DayChooser value={chosen} onChange={setChosen} /></view>
      <view className="kpis">
        <view className="kpi gr"><text>{t('Savdo')}</text><text className="b">{money(total, t)}</text></view>
        <view className="kpi"><text>{t('Soni')}</text><text className="b">{sales.length}</text></view>
        <view className="kpi"><text>{t('Qaytarildi')}</text><text className="b">{money(back, t)}</text></view>
      </view>
      {isOld && !old && <text className="p mut">{t('Yuklanmoqda…')}</text>}
      {isOld && old?.error && <text className="p err">{t('Eski kunlarni ko\'rish uchun internet kerak.')}</text>}
      {sales.length === 0 && (!isOld || old) && <Empty title={t("Bu kunda savdo yo'q")} />}
      {sales.length > 0 && (
        <LongList className="box2" rows={sales} draw={(sale) => (
          <Tap key={sale.id} className="irow" isOff={isOld}
            onTap={() => nav.open('saleView', { id: sale.id })}>
            <view>
              <text className="b">{sale.lines.map((line) => line.name).join(', ')}</text>
              <text className="small">
                {sale.number ? `№ ${sale.number}` : t('yuborilmagan')} · {localTimeOf(sale.happened_at)} ·{' '}
                {paymentOfSale(sale, t)}
                {sale.customer_id && ` · ${tables.customers.get(sale.customer_id)?.name ?? ''}`}
                {personName(sale.created_by) && ` · ${personName(sale.created_by)}`}
              </text>
            </view>
            <text className={`b ${sale.credit > 0 ? 'coral' : ''}`}>{number(sale.total)}</text>
          </Tap>
        )} />
      )}
    </>
  );
}
