// All records of a customer, newest first: purchases, payments and returns, also the cancelled ones.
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

/**
 * The frame of a record. A cancelled one stays in the list, crossed out, and says who cancelled it
 * and when, so nothing disappears silently. It cannot be opened: nothing can be done with it.
 */
function RecordBox({ record, kind = '', sum, tone, onTap, children }) {
  const { t, personName } = useShop();
  if (record.is_deleted) {
    const about = [t('Bekor qilindi'), personName(record.deleted_by), momentLabel(record.deleted_at, t)];
    return (
      <view className="h gone">
        <RecordHead record={record} sum={sum} />
        {children}
        <text className="why">{about.filter(Boolean).join(' · ')}</text>
      </view>
    );
  }
  return (
    <Tap className={`h ${kind}`} onTap={onTap}>
      <RecordHead record={record} tone={tone} sum={sum} />
      {children}
    </Tap>
  );
}

/** A purchase. Tapping it opens the sale with returns and changes. */
function SaleRecord({ sale }) {
  const { t, nav } = useShop();
  const isCredit = sale.credit > 0;
  return (
    <RecordBox record={sale} kind={isCredit ? '' : 'n'} tone={isCredit ? 'coral' : ''}
      sum={isCredit ? `+${number(sale.credit)}` : number(sale.total)}
      onTap={() => nav.open('saleView', { id: sale.id })}>
      <view className="ul">{sale.lines.map((line) => <text className="li" key={line.id}>{lineText(line, t)}</text>)}</view>
      <text className="mut sm body">
        {t('jami')} {money(sale.total, t)} · {paymentOfSale(sale, t)}
        {sale.due_date && ` · ${t('Qaytarish sanasi')}: ${sale.due_date.split('-').reverse().join('.')}`}
        {sale.note && ` · ${sale.note}`}
      </text>
    </RecordBox>
  );
}

/** A payment. It can be cancelled if it was written by mistake. */
function PaymentRecord({ payment }) {
  const { t, nav, tables } = useShop();
  const plan = tables.plans.get(payment.plan_id);
  return (
    <RecordBox record={payment} kind="p" tone="green" sum={`−${number(payment.amount)}`}
      onTap={() => nav.open('paymentView', { id: payment.id })}>
      <text className="body">
        {t("To'lov qabul qilindi")} · {payment.method === 'card' ? t('Karta') : t('Naqd')}
        {plan && ` · ${plan.number ?? plan.title}`}
      </text>
      {payment.over_debt && <text className="losst">{t("Qarzdan ortiq to'langan")}</text>}
    </RecordBox>
  );
}

/** Goods that came back. */
function ReturnRecord({ returned }) {
  const { t, nav } = useShop();
  return (
    <RecordBox record={returned} kind="r" tone="green" sum={`−${number(returned.total)}`}
      onTap={() => nav.open('saleView', { id: returned.sale_id })}>
      <text className="body">↩ {t('Tovar qaytarildi')}</text>
    </RecordBox>
  );
}

/** The list. */
export function History({ customerId }) {
  const { t, tables } = useShop();
  const ofCustomer = (name) => [...tables[name].values()].filter((row) => row.customer_id === customerId);
  const records = [
    ...ofCustomer('sales').map((sale) => ({ record: sale, view: <SaleRecord sale={sale} /> })),
    ...ofCustomer('payments').map((payment) => ({ record: payment, view: <PaymentRecord payment={payment} /> })),
    ...ofCustomer('returns').map((returned) => ({ record: returned, view: <ReturnRecord returned={returned} /> })),
  ].sort((one, two) => Date.parse(two.record.happened_at) - Date.parse(one.record.happened_at));
  if (records.length === 0) return <Empty>{t("Hali yozuv yo'q.")}</Empty>;
  return <LongList rows={records} draw={({ record, view }) => <view key={record.id}>{view}</view>} />;
}
