// Correcting a saved sale: quantities, prices, removed goods and the way of payment.
import { lossLines, sumOf } from '../../core/basket.js';
import { nowIso } from '../../core/dates.js';
import { roundQuantity } from '../../core/rules/money.js';
import { saleBody } from '../../core/selling.js';
import { money, quantity, readNumber } from '../../core/texts/format.js';
import { useShop } from '../../ui/context.jsx';
import { CustomerPicker, pickerProblem, savePicked } from '../../ui/CustomerPicker.jsx';
import { MoneyField } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';

/** The form. The old version stays in the history on the server. */
export function SaleEdit({ id }) {
  const shop = useShop();
  const { t, nav, tables, act, newId, show, seesCost } = shop;
  const sale = tables.sales.get(id);
  const { values, set, change, error, isBusy, submit } = useForm({
    rows: sale.lines.map((line) => ({ line, amount: quantity(line.qty), price: line.price })),
    cash: sale.paid_cash || '', card: sale.paid_card || '',
    person: sale.customer_id ? { id: sale.customer_id } : null,
  });

  // An untouched line keeps its written sum, for example "sugar for 5000".
  const lines = values.rows.map(({ line, amount, price }) => {
    const isSame = roundQuantity(readNumber(amount)) === line.qty && price === line.price;
    return { ...line, qty: roundQuantity(readNumber(amount)), price: price || 0,
      total: isSame ? line.total : undefined };
  }).filter((line) => line.qty > 0);
  const total = lines.reduce((sum, line) => sum + sumOf(line), 0);
  const credit = total - (values.cash || 0) - (values.card || 0);
  const loss = seesCost ? lossLines(lines, tables.items) : [];

  const changeRow = (index, fields) => change({
    rows: values.rows.map((row, place) => (place === index ? { ...row, ...fields } : row)),
  });
  const check = () => {
    if (lines.length === 0) return t("Hammasini olib tashlamoqchi bo'lsangiz, savdoni bekor qiling.");
    if (credit < 0) return t("To'lov jami summadan ko'p bo'lmaydi.");
    return credit > 0 ? pickerProblem(values.person, t) : '';
  };
  const save = async () => {
    const customerId = values.person ? await savePicked(values.person, shop) : null;
    const body = saleBody({ id, time: nowIso(), branchId: sale.branch_id, customerId, due: sale.due_date,
      cash: values.cash || 0, card: values.card || 0, note: sale.note,
      lines: lines.map((line) => ({ ...line, id: newId() })) });
    await act('sale.edit', { ...body, allow_loss: true, allow_over_limit: true });
    show(t("O'zgartirildi"));
    nav.back();
  };

  return (
    <Sheet title={t("Savdoni o'zgartirish")}>
      {values.rows.map(({ line, amount, price }, index) => (
        <div className="erow" key={line.id}>
          <b>{line.name}</b>
          <input className="fld" inputMode="decimal" value={amount} aria-label={t('Miqdori')}
            onChange={(event) => changeRow(index, { amount: event.target.value })} />
          <span>{t(line.unit)} ×</span>
          <MoneyField value={price} aria-label={t('Narxi')} onChange={(value) => changeRow(index, { price: value })} />
          <button className="lnk" aria-label={t("O'chirish")} onClick={() => changeRow(index, { amount: '0' })}>×</button>
        </div>
      ))}
      <div className="tot"><span>{t('Jami')}</span><b>{money(total, t)}</b></div>
      {loss.length > 0 && <span className="losst">{t('Olish narxidan arzon')}: {loss.map((line) => line.name).join(', ')}</span>}
      <div className="g2">
        <MoneyField label={t('Naqd')} value={values.cash} onChange={set.cash} placeholder="0" />
        <MoneyField label={t('Karta')} value={values.card} onChange={set.card} placeholder="0" />
      </div>
      <div className="chips">
        <button className="chip" onClick={() => change({ cash: Math.max(0, total - (values.card || 0)) })}>
          {t('Qolgani naqd')}
        </button>
      </div>
      <p className="mt">{t('Nasiya')}: <b className={credit > 0 ? 'coral' : ''}>{money(Math.max(0, credit), t)}</b></p>
      {credit > 0 && <CustomerPicker value={values.person} onChange={set.person} />}
      <ErrorText>{error}</ErrorText>
      <button className="btn" disabled={isBusy} onClick={() => submit(save, check)}>{t('Saqlash')}</button>
    </Sheet>
  );
}
