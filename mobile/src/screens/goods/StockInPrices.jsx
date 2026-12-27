// Prices of a delivery: writing them later, correcting them, and new sale prices.
import { useState } from '@lynx-js/react';
import { canUndo } from 'core/data/rights.js';
import { activeRows } from 'core/data/tables.js';
import { nowIso } from 'core/dates.js';
import { whole } from 'core/rules/money.js';
import { errorText } from 'core/texts/errors.js';
import { momentLabel, money, number, quantity } from 'core/texts/format.js';
import { useShop } from '../../ui/context.jsx';
import { MoneyField, Select, Toggle } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';
import { Tap } from '../../ui/Tap.jsx';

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
      <text className="p mut">{momentLabel(row.happened_at, t)} · {personName(row.created_by)}</text>
      {row.note && <text className="p mut sm">{row.note}</text>}
      {row.lines.map((line) => (
        <view className="rrow" key={line.id}>
          <view><text className="b">{line.name}</text><text className="small">{quantity(line.qty)} {t(line.unit)}</text></view>
          {seesCost && (
            <MoneyField value={values.prices[line.id]} placeholder={t('Narxi')}
              onChange={(price) => change({ prices: { ...values.prices, [line.id]: price } })} />
          )}
          {seesCost && <text className="b">{number(whole(line.qty * (values.prices[line.id] || 0)))}</text>}
        </view>
      ))}
      {seesCost && (
        <>
          <view className="tot"><text>{t('Jami')}</text><text className="b">{money(total, t)}</text></view>
          <Select label={t("Ta'minotchi")} value={values.supplierId} onChange={set.supplierId}
            options={[{ value: '', label: t('Tanlanmagan') },
              ...suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))]} />
          {isOwner && (
            <MoneyField label={`${t("To'landi")}, ${t("so'm")}`} value={values.paid} onChange={set.paid} placeholder="0" />
          )}
          <ErrorText>{error}</ErrorText>
          <Tap className="btn" isOff={isBusy} onTap={() => submit(save, check)}><text>{t('Saqlash')}</text></Tap>
        </>
      )}
      {canUndo(row, user) && (
        <Tap className="btn danger" onTap={() => nav.replace('confirm', {
          question: t('Bekor qilinsinmi?'), note: t('Qoldiq va qarz oldingi holiga qaytadi.'),
          action: 'stock_in.cancel', data: { id } })}><text>{t('Bekor qilish')}</text></Tap>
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
      <text className="p mut sm">
        {t("Olish narxi o'zgardi. Yangi narx eski foyda ulushi bilan hisoblandi. Ilova narxni o'zi o'zgartirmaydi.")}
      </text>
      <view className="pplist">
        {rows.map((row) => (
          <view className="pprow" key={row.item_id}>
            <Toggle label={row.name} value={row.isChosen}
              onChange={(isChosen) => change(row.item_id, { isChosen })} />
            <text className="mut sm">{t('hozirgi narx')} {number(row.price)}</text>
            <MoneyField value={row.value}
              onChange={(value) => change(row.item_id, { value })} />
          </view>
        ))}
      </view>
      <ErrorText>{error}</ErrorText>
      <Tap className="btn" onTap={save}><text>{t('Belgilanganlarni yangilash')}</text></Tap>
      <Tap className="btn ghost" onTap={() => nav.back()}><text>{t('Eski narxda qoldirish')}</text></Tap>
    </Sheet>
  );
}
