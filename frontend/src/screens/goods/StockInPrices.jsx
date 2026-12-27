// Prices of a delivery: writing them later, correcting them, and new sale prices.
import { useState } from 'react';
import { canUndo } from '../../core/data/rights.js';
import { activeRows } from '../../core/data/tables.js';
import { nowIso } from '../../core/dates.js';
import { whole } from '../../core/rules/money.js';
import { errorText } from '../../core/texts/errors.js';
import { momentLabel, money, number, quantity } from '../../core/texts/format.js';
import { useShop } from '../../ui/context.jsx';
import { MoneyField, Select } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';

/** A delivery with its lines. People who may see cost can write or correct the prices. */
export function StockInPrices({ id }) {
  const { t, nav, app, tables, user, isOwner, seesCost, act, show, personName } = useShop();
  const row = tables.stock_ins.get(id);
  const suppliers = activeRows(tables, 'suppliers');
  const { values, set, change, error, isBusy, submit } = useForm({
    supplierId: row.supplier_id ?? '', paid: row.paid || '',
    prices: Object.fromEntries(row.lines.map((line) => [line.id, line.price ?? ''])),
  });
  const total = row.lines.reduce((sum, line) => sum + whole(line.qty * (values.prices[line.id] || 0)), 0);

  const check = () => {
    if (row.lines.some((line) => values.prices[line.id] === '')) return t('Hamma mol narxini yozing.');
    return (values.paid || 0) > total ? t("To'lov jami summadan ko'p bo'lmaydi.") : '';
  };
  const save = async () => {
    const data = { happened_at: nowIso(), supplier_id: values.supplierId || null,
      prices: row.lines.map((line) => ({ line_id: line.id, price: values.prices[line.id] })),
      ...(isOwner ? { paid: values.paid || 0 } : {}) };
    let ideas = [];
    try {
      const answer = await app.api.put(`/stock-ins/${id}/prices`, data);
      ideas = answer.new_prices;
      app.syncNow();
    } catch (failure) {
      if (failure.status !== 0) throw failure;
      await act('stock_in.prices', { id, ...data });
    }
    show(t('Saqlandi'));
    if (ideas.length > 0 && isOwner) nav.replace('priceIdeas', { ideas });
    else nav.back();
  };

  return (
    <Sheet title={`${row.kind === 'in' ? t('Mol keldi') : t("Ta'minotchiga qaytarildi")} ${row.number ? `№ ${row.number}` : ''}`}>
      <p className="mut">{momentLabel(row.happened_at, t)} · {personName(row.created_by)}</p>
      {row.note && <p className="mut sm">{row.note}</p>}
      {row.lines.map((line) => (
        <div className="rrow" key={line.id}>
          <span><b>{line.name}</b><small>{quantity(line.qty)} {t(line.unit)}</small></span>
          {seesCost && (
            <MoneyField value={values.prices[line.id]} aria-label={t('Kelish narxi')} placeholder={t('Narxi')}
              onChange={(price) => change({ prices: { ...values.prices, [line.id]: price } })} />
          )}
          {seesCost && <b>{number(whole(line.qty * (values.prices[line.id] || 0)))}</b>}
        </div>
      ))}
      {seesCost && (
        <>
          <div className="tot"><span>{t('Jami')}</span><b>{money(total, t)}</b></div>
          <Select label={t("Ta'minotchi")} value={values.supplierId} onChange={set.supplierId}
            options={[{ value: '', label: t('Tanlanmagan') },
              ...suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))]} />
          {isOwner && (
            <MoneyField label={`${t("To'landi")}, ${t("so'm")}`} value={values.paid} onChange={set.paid} placeholder="0" />
          )}
          <ErrorText>{error}</ErrorText>
          <button className="btn" disabled={isBusy} onClick={() => submit(save, check)}>{t('Saqlash')}</button>
        </>
      )}
      {canUndo(row, user) && (
        <button className="btn danger" onClick={() => nav.replace('confirm', {
          question: t('Bekor qilinsinmi?'), note: t('Qoldiq va qarz oldingi holiga qaytadi.'),
          action: 'stock_in.cancel', data: { id } })}>{t('Bekor qilish')}</button>
      )}
    </Sheet>
  );
}

/** Offers new sale prices. Nothing changes until the owner agrees. */
export function PriceIdeas({ ideas }) {
  const { t, nav, tables, act, show } = useShop();
  const [rows, setRows] = useState(ideas.map((idea) => ({ ...idea, isChosen: true, value: idea.suggested })));
  const [error, setError] = useState('');
  const change = (id, fields) =>
    setRows(rows.map((row) => (row.item_id === id ? { ...row, ...fields } : row)));
  const save = async () => {
    try {
      for (const row of rows.filter((one) => one.isChosen && one.value)) {
        const item = tables.items.get(row.item_id);
        const { id, branch_id: branchId, parent_id: parentId, name, category, unit, units, price_usd: usd,
          barcode, min_stock: minimum, tracks_stock: isCounted } = item;
        await act('item.save', { id, happened_at: nowIso(), branch_id: branchId, parent_id: parentId, name,
          category, unit, units, price_usd: usd, barcode, min_stock: minimum, tracks_stock: isCounted,
          price: row.value });
      }
      show(t('Narx yangilandi'));
      nav.back();
    } catch (failure) {
      if (!failure.code) throw failure;
      setError(errorText(failure, t));
    }
  };
  return (
    <Sheet title={t('Sotish narxini yangilaymi?')}>
      <p className="mut sm">
        {t("Olish narxi o'zgardi. Yangi narx eski foyda ulushi bilan hisoblandi. Ilova narxni o'zi o'zgartirmaydi.")}
      </p>
      <div className="pplist">
        {rows.map((row) => (
          <div className="pprow" key={row.item_id}>
            <label className="ck">
              <input type="checkbox" checked={row.isChosen}
                onChange={(event) => change(row.item_id, { isChosen: event.target.checked })} />
              <b>{row.name}</b>
            </label>
            <div className="mut sm">{t('hozirgi narx')} {number(row.price)}</div>
            <MoneyField value={row.value} aria-label={t('Yangi sotish narxi')}
              onChange={(value) => change(row.item_id, { value })} />
          </div>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
      <button className="btn" onClick={save}>{t('Belgilanganlarni yangilash')}</button>
      <button className="btn ghost" onClick={() => nav.back()}>{t('Eski narxda qoldirish')}</button>
    </Sheet>
  );
}
