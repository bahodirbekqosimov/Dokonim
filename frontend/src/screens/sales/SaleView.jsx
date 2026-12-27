// One sale: goods, payment, returns, history of changes, receipt and cancelling.
import { useEffect, useState } from 'react';
import { debtOf } from '../../core/data/ledger.js';
import { canUndo } from '../../core/data/rights.js';
import { activeRows } from '../../core/data/tables.js';
import { returnedBefore } from '../../core/data/view_sales.js';
import { dayName, momentLabel, money, number, quantity } from '../../core/texts/format.js';
import { paymentOfSale, saleReceipt, shopTitle } from '../../core/texts/messages.js';
import { useShop } from '../../ui/context.jsx';
import { PrintButton } from '../../ui/PrintButton.jsx';
import { SendButtons } from '../../ui/SendButtons.jsx';
import { Empty } from '../../ui/rows.jsx';
import { Sheet } from '../../ui/Sheet.jsx';

/** How the sale looked before it was changed. Only the owner sees it, and only with internet. */
function SaleHistory({ id }) {
  const { app, t, personName } = useShop();
  const [versions, setVersions] = useState([]);
  useEffect(() => {
    app.api.get(`/sales/${id}/history`).then(setVersions).catch(() => {});
  }, [app, id]);
  if (versions.length === 0) return null;
  return (
    <div className="note ehist">
      <b>✎ {t("O'zgartirildi")}</b>
      {versions.map((version) => (
        <div key={version.created_at}>
          {momentLabel(version.created_at, t)} · {personName(version.created_by)}: {t('oldin')}{' '}
          {money(version.before.total, t)} ({version.before.lines
            .map((line) => `${line.name} ${quantity(line.qty)}`).join(', ')})
        </div>
      ))}
    </div>
  );
}

/** Goods of the sale with how much came back. */
function Lines({ sale, returns }) {
  const { t } = useShop();
  return (
    <div className="mt">
      {sale.lines.map((line) => {
        const back = returnedBefore(returns, line.id).quantity;
        return (
          <div className="lp" key={line.id}>
            <span>
              <b>{line.name}</b>
              <small>
                {line.item_id && `${quantity(line.qty)} ${t(line.unit)} × ${number(line.price)}`}
                {back > 0 && ` · ${t('qaytdi')} ${quantity(back)}`}
              </small>
            </span>
            <b>{number(line.total)}</b>
          </div>
        );
      })}
    </div>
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
      <p className="mut">
        {momentLabel(sale.happened_at, t)} · {paymentOfSale(sale, t)}
        {customer && ` · ${customer.name}`}{personName(sale.created_by) && ` · ${personName(sale.created_by)}`}
      </p>
      {sale.note && <p className="mut sm">{sale.note}</p>}
      {sale.due_date && <p className="mut sm">{t('Qaytarish sanasi')}: {dayName(sale.due_date, t)}</p>}
      <Lines sale={sale} returns={returns} />
      <div className="tot"><span>{t('Jami')}</span><b>{money(sale.total, t)}</b></div>
      {isOwner && sale.at_loss && <span className="losst">{t('Olish narxidan arzon sotilgan')}</span>}
      {isOwner && <SaleHistory id={id} />}
      {returns.map((row) => (
        <div className="h r" key={row.id}>
          <div className="hh">
            <span className="mut sm">{momentLabel(row.happened_at, t)}</span><b className="green">−{number(row.total)}</b>
          </div>
          <div>
            ↩ {t('Tovar qaytarildi')}
            {canUndo(row, user) && (
              <button className="lnk" onClick={() => nav.replace('confirm', {
                question: t('Qaytarish bekor qilinsinmi?'), action: 'return.cancel', data: { id: row.id } })}>
                {t('Bekor qilish')}
              </button>
            )}
          </div>
        </div>
      ))}
      <SendButtons phone={customer?.phone} text={text}><PrintButton text={text} /></SendButtons>
      {canReturn && (
        <button className="btn ghost" onClick={() => nav.replace('returnGoods', { id })}>↩ {t('Tovar qaytarish')}</button>
      )}
      <div className="twobtn">
        {mayEdit && <button className="btn ghost" onClick={() => nav.replace('saleEdit', { id })}>{t("O'zgartirish")}</button>}
        {mayCancel && (
          <button className="btn danger" onClick={() => nav.replace('confirm', {
            question: t('Savdo bekor qilinsinmi?'), note: t('Mol omborga qaytadi, qarz kamayadi.'),
            action: 'sale.cancel', data: { id } })}>{t('Bekor qilish')}</button>
        )}
      </div>
    </Sheet>
  );
}
