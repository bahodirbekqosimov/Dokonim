// All records of a customer, newest first: purchases, payments and returns.
import { activeRows } from 'core/data/tables.js';
import { money, momentLabel, number, quantity } from 'core/texts/format.js';
import { paymentOfSale } from 'core/texts/messages.js';
import { useShop } from '../../ui/context.jsx';
import { LongList } from '../../ui/LongList.jsx';
import { Empty } from '../../ui/rows.jsx';
import { Tap } from '../../ui/Tap.jsx';

/** One line of a sale: "Shakar — 2 kg × 14 000 = 28 000". */
function lineText(line, t) {
  if (!line.item_id && line.qty === 1) return `${line.name} — ${number(line.total)}`;
  return `${line.name} — ${quantity(line.qty)} ${t(line.unit)} × ${number(line.price)} = ${number(line.total)}`;
}

/** Branch, time and author of a record, with the sum on the right. */
export function RecordHead({ record, sum, tone = '' }) {
  const { t, branches, branchName, personName } = useShop();
  return (
    <view className="hh">
      {branches.length > 1 && <text className="tag">{branchName(record.branch_id)}</text>}
      <view className="mut sm">
        <text>{momentLabel(record.happened_at, t)}
        {personName(record.created_by) && ` · ${t('yozdi')}: ${personName(record.created_by)}`}</text>
        {record.is_waiting && <text className="waiting"> · {t('yuborilmagan')}</text>}
      </view>
      <text className={`b ${tone}`}>{sum}</text>
    </view>
  );
}

/** A purchase. Tapping it opens the sale with returns and changes. */
function SaleRecord({ sale }) {
  const { t, nav } = useShop();
  return (
    <Tap className={sale.credit > 0 ? 'h' : 'h n'} onTap={() => nav.open('saleView', { id: sale.id })}>
      <RecordHead record={sale} tone={sale.credit > 0 ? 'coral' : ''}
        sum={sale.credit > 0 ? `+${number(sale.credit)}` : number(sale.total)} />
      <view className="ul">{sale.lines.map((line) => <text className="li" key={line.id}>{lineText(line, t)}</text>)}</view>
      <text className="mut sm">
        {t('jami')} {money(sale.total, t)} · {paymentOfSale(sale, t)}
        {sale.due_date && ` · ${t('Qaytarish sanasi')}: ${sale.due_date.split('-').reverse().join('.')}`}
        {sale.note && ` · ${sale.note}`}
      </text>
    </Tap>
  );
}

/** A payment. It can be cancelled if it was written by mistake. */
function PaymentRecord({ payment }) {
  const { t, nav, tables } = useShop();
  const plan = tables.plans.get(payment.plan_id);
  return (
    <Tap className="h p" onTap={() => nav.open('paymentView', { id: payment.id })}>
      <RecordHead record={payment} tone="green" sum={`−${number(payment.amount)}`} />
      <text>
        {t("To'lov qabul qilindi")} · {payment.method === 'card' ? t('Karta') : t('Naqd')}
        {plan && ` · ${plan.number ?? plan.title}`}
      </text>
      {payment.over_debt && <text className="losst">{t("Qarzdan ortiq to'langan")}</text>}
    </Tap>
  );
}

/** Goods that came back. */
function ReturnRecord({ returned }) {
  const { t, nav } = useShop();
  return (
    <Tap className="h r" onTap={() => nav.open('saleView', { id: returned.sale_id })}>
      <RecordHead record={returned} tone="green" sum={`−${number(returned.total)}`} />
      <text>↩ {t('Tovar qaytarildi')}</text>
    </Tap>
  );
}

/** The list. */
export function History({ customerId }) {
  const { t, tables } = useShop();
  const ofCustomer = (name) => activeRows(tables, name).filter((row) => row.customer_id === customerId);
  const records = [
    ...ofCustomer('sales').map((sale) => ({ record: sale, view: <SaleRecord sale={sale} /> })),
    ...ofCustomer('payments').map((payment) => ({ record: payment, view: <PaymentRecord payment={payment} /> })),
    ...ofCustomer('returns').map((returned) => ({ record: returned, view: <ReturnRecord returned={returned} /> })),
  ].sort((one, two) => Date.parse(two.record.happened_at) - Date.parse(one.record.happened_at));
  if (records.length === 0) return <Empty>{t("Hali yozuv yo'q.")}</Empty>;
  return <LongList rows={records} draw={({ record, view }) => <view key={record.id}>{view}</view>} />;
}
