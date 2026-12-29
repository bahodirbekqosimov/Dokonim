// One sale: goods, payment, returns, history of changes, receipt and cancelling.
import { useEffect, useState } from '@lynx-js/react';
import { debtOf } from 'core/data/ledger.js';
import { canUndo } from 'core/data/rights.js';
import { activeRows } from 'core/data/tables.js';
import { returnedBefore } from 'core/data/view_sales.js';
import { dayName, momentLabel, money, number, quantity } from 'core/texts/format.js';
import { paymentOfSale, saleReceipt, shopTitle } from 'core/texts/messages.js';
import { useShop } from '../../ui/context.jsx';
import { PrintButton } from '../../ui/PrintButton.jsx';
import { SendButtons } from '../../ui/SendButtons.jsx';
import { Empty } from '../../ui/rows.jsx';
import { Sheet } from '../../ui/Sheet.jsx';
import { Tap } from '../../ui/Tap.jsx';

/** How the sale looked before it was changed. Only the owner sees it, and only with internet. */
function SaleHistory({ id }) {
  const { app, t, personName } = useShop();
  const [versions, setVersions] = useState([]);
  useEffect(() => {
    app.api.get(`/sales/${id}/history`).then(setVersions).catch(() => {});
  }, [app, id]);
  if (versions.length === 0) return null;
  return (
    <view className="note ehist">
      <text className="b">✎ {t("O'zgartirildi")}</text>
      {versions.map((version) => (
        <text key={version.created_at}>
          {momentLabel(version.created_at, t)} · {personName(version.created_by)}: {t('oldin')}{' '}
          {money(version.before.total, t)} ({version.before.lines
            .map((line) => `${line.name} ${quantity(line.qty)}`).join(', ')})
        </text>
      ))}
    </view>
  );
}

/** Goods of the sale with how much came back. */
function Lines({ sale, returns }) {
  const { t } = useShop();
  return (
    <view className="mt">
      {sale.lines.map((line) => {
        const back = returnedBefore(returns, line.id).quantity;
        return (
          <view className="lp" key={line.id}>
            <view>
              <text className="b">{line.name}</text>
              <text className="small">
                {line.item_id && `${quantity(line.qty)} ${t(line.unit)} × ${number(line.price)}`}
                {back > 0 && ` · ${t('qaytdi')} ${quantity(back)}`}
              </text>
            </view>
            <text className="b">{number(line.total)}</text>
          </view>
        );
      })}
    </view>
  );
}

/** The window. */
export function SaleView({ id }) {
  const { t, nav, tables, debts, state, branch, branches, user, settings, isOwner, personName } = useShop();
  const sale = tables.sales.get(id);
  if (!sale || sale.is_deleted) return <Sheet title={t('Savdo')}><Empty title={t("Bu yozuv o'chirilgan.")} /></Sheet>;
  const customer = tables.customers.get(sale.customer_id);
  const returns = activeRows(tables, 'returns').filter((row) => row.sale_id === id);
  const plan = activeRows(tables, 'plans').find((row) => row.sale_id === id);
  const mayEdit = (isOwner || settings.sellers_can_edit_sales) && returns.length === 0 && !plan;
  const mayCancel = canUndo(sale, user, settings.sellers_can_edit_sales) && returns.length === 0;
  const canReturn = !plan && sale.lines.some((line) => returnedBefore(returns, line.id).quantity < line.qty);
  const text = saleReceipt({ sale, debt: customer ? debtOf(debts, customer.id).debt : null,
    shop: shopTitle(state.session.account, branch, branches) }, t);
  return (
    <Sheet title={`${t('Savdo')} ${sale.number ? `№ ${sale.number}` : ''}`}>
      <text className="p mut">
        {momentLabel(sale.happened_at, t)} · {paymentOfSale(sale, t)}
        {customer && ` · ${customer.name}`}{personName(sale.created_by) && ` · ${personName(sale.created_by)}`}
      </text>
      {sale.note && <text className="p mut sm">{sale.note}</text>}
      {sale.due_date && <text className="p mut sm">{t('Qaytarish sanasi')}: {dayName(sale.due_date, t)}</text>}
      <Lines sale={sale} returns={returns} />
      <view className="tot"><text>{t('Jami')}</text><text className="b">{money(sale.total, t)}</text></view>
      {isOwner && sale.at_loss && <text className="losst">{t('Olish narxidan arzon sotilgan')}</text>}
      {isOwner && <SaleHistory id={id} />}
      {returns.map((row) => (
        <view className="h r" key={row.id}>
          <view className="hh">
            <text className="mut sm">{momentLabel(row.happened_at, t)}</text><text className="b green">−{number(row.total)}</text>
          </view>
          <view>
            <text>↩ {t('Tovar qaytarildi')}</text>
            {canUndo(row, user) && (
              <Tap className="lnk" onTap={() => nav.replace('confirm', {
                question: t('Qaytarish bekor qilinsinmi?'), action: 'return.cancel', data: { id: row.id } })}>
                <text>{t('Bekor qilish')}</text>
              </Tap>
            )}
          </view>
        </view>
      ))}
      <SendButtons name={customer?.name} phone={customer?.phone} text={text}><PrintButton text={text} /></SendButtons>
      {canReturn && (
        <Tap className="btn ghost" onTap={() => nav.replace('returnGoods', { id })}><text>↩ {t('Tovar qaytarish')}</text></Tap>
      )}
      <view className="twobtn">
        {mayEdit && <Tap className="btn ghost" onTap={() => nav.replace('saleEdit', { id })}><text>{t("O'zgartirish")}</text></Tap>}
        {mayCancel && (
          <Tap className="btn danger" onTap={() => nav.replace('confirm', {
            question: t('Savdo bekor qilinsinmi?'), note: t('Mol omborga qaytadi, qarz kamayadi.'),
            action: 'sale.cancel', data: { id } })}><text>{t('Bekor qilish')}</text></Tap>
        )}
      </view>
    </Sheet>
  );
}
