// Goods come back, fully or in parts: less debt, or money back.
import { useState } from 'react';
import { debtInBranch } from '../../core/data/ledger.js';
import { activeRows } from '../../core/data/tables.js';
import { returnedBefore, returnTotal } from '../../core/data/view_sales.js';
import { nowIso } from '../../core/dates.js';
import { roundQuantity } from '../../core/rules/money.js';
import { money, number, quantity, readNumber } from '../../core/texts/format.js';
import { useShop } from '../../ui/context.jsx';
import { Choice, Toggle } from '../../ui/fields.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';

/** The form. */
export function ReturnForm({ id }) {
  const { t, nav, tables, debts, act, newId, show } = useShop();
  const sale = tables.sales.get(id);
  const returns = activeRows(tables, 'returns').filter((row) => row.sale_id === id);
  const [amounts, setAmounts] = useState({});
  const [isGood, setGood] = useState(true);
  const [error, setError] = useState('');
  const [way, setWay] = useState(sale.credit > 0 ? 'debt' : sale.paid_card > 0 ? 'card' : 'cash');

  const lines = sale.lines.map((line) => {
    const before = returnedBefore(returns, line.id);
    const most = roundQuantity(line.qty - before.quantity);
    const amount = Math.min(most, roundQuantity(readNumber(amounts[line.id])));
    return { line, most, amount, sum: amount > 0 ? returnTotal(line, before, amount) : 0 };
  }).filter(({ most }) => most > 0);
  const total = lines.reduce((sum, { sum: lineSum }) => sum + lineSum, 0);
  const debt = sale.customer_id
    ? debtInBranch(debts, sale.customer_id, sale.branch_id).ordinary.debt : 0;
  // What is above the debt is given back in cash.
  const offDebt = way === 'debt' ? Math.min(total, debt) : 0;

  const change = (lineId, text) => {
    setAmounts({ ...amounts, [lineId]: text });
    setError('');
    nav.setUnsaved(true);
  };
  const save = async () => {
    const chosen = lines.filter(({ amount }) => amount > 0);
    if (chosen.length === 0) {
      setError(t('Qaytgan miqdorni yozing.'));
      return;
    }
    nav.setUnsaved(false);
    await act('return.add', { id: newId(), happened_at: nowIso(), sale_id: id,
      cash_back: way === 'card' ? 0 : total - offDebt, card_back: way === 'card' ? total : 0,
      lines: chosen.map(({ line, amount }) => ({ id: newId(), sale_line_id: line.id, qty: amount, to_stock: isGood })) });
    show(`${t('Qaytarish yozildi')}: ${money(total, t)}`);
    nav.back();
  };

  const ways = [{ value: 'cash', label: t('Naqd') }, { value: 'card', label: t('Karta') }];
  if (debt > 0) ways.unshift({ value: 'debt', label: t('Qarzidan ayirish') });
  return (
    <Sheet title={t('Tovar qaytarish')}>
      <p className="mut sm">{t("Qaytgan miqdorni yozing. Qoldiq, kassa va qarz o'zi to'g'rilanadi.")}</p>
      {lines.map(({ line, most }) => (
        <div className="rrow" key={line.id}>
          <span>
            <b>{line.name}</b>
            <small>{t("qaytarsa bo'ladi")} {quantity(most)} {t(line.unit)} × {number(line.price)}</small>
          </span>
          <input className="fld" inputMode="decimal" placeholder="0" value={amounts[line.id] ?? ''}
            aria-label={t('Qaytgan miqdor')} onChange={(event) => change(line.id, event.target.value)} />
          <button className="chip" onClick={() => change(line.id, quantity(most))}>{t('Hammasi')}</button>
        </div>
      ))}
      <Toggle label={t('Mol butun, omborga qaytadi')} value={isGood} onChange={setGood} />
      <Choice label={t('Pul qanday qaytdi')} value={way} onChange={setWay} options={ways} />
      <div className="tot"><span>{t('Qaytariladi')}</span><b>{money(total, t)}</b></div>
      {way === 'debt' && total > offDebt && (
        <p className="mut sm">{t('Qarzdan')} {money(offDebt, t)}, {t('naqd')} {money(total - offDebt, t)}</p>
      )}
      <ErrorText>{error}</ErrorText>
      <button className="btn" onClick={save}>{t('Qaytarishni yozish')}</button>
    </Sheet>
  );
}
