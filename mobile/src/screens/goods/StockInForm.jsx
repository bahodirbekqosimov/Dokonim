// "Mol keldi": goods arrive from a supplier, or go back to them. A seller writes only quantities.
import { useState } from '@lynx-js/react';
import { unitsOf } from 'core/catalog/units.js';
import { priceIdeas } from 'core/data/deliveries.js';
import { sellableItems } from 'core/data/goods.js';
import { supplierRows } from 'core/data/suppliers.js';
import { activeRows } from 'core/data/tables.js';
import { nowIso } from 'core/dates.js';
import { whole } from 'core/rules/money.js';
import { money, number, quantity, readNumber } from 'core/texts/format.js';
import { findByName } from 'core/texts/search.js';
import { useShop } from '../../ui/context.jsx';
import { Choice, Field, MoneyField, QuantityField, Select } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';
import { Tap } from '../../ui/Tap.jsx';

/** One product of the delivery: search, quantity, unit and price. */
function DeliveryRow({ row, products, canPrice, onChange, onRemove }) {
  const { t, nav, isOwner } = useShop();
  const [search, setSearch] = useState('');
  if (!row.item) {
    const found = findByName(products, search).slice(0, 6);
    return (
      <view className="inrow">
        <Field value={search} onChange={setSearch} placeholder={t('Mol nomi')} />
        <view className="insg">
          {found.map((product) => (
            <Tap key={product.item.id} className="chip"
              onTap={() => onChange({ item: product.item, name: product.name, unit: product.item.unit })}>
              <text>{product.name}</text>
            </Tap>
          ))}
          {search.trim() && isOwner && (
            <Tap className="chip" onTap={() => nav.open('itemForm', { name: search.trim() })}>
              <text>+ {t('Yangi mol')}</text>
            </Tap>
          )}
        </view>
      </view>
    );
  }
  const units = unitsOf(row.item);
  const size = units.find((unit) => unit.name === row.unit)?.size ?? 1;
  const amount = readNumber(row.amount);
  return (
    <view className="inrow">
      <view className="inh">
        <text className="b nm">{row.name}</text>
        <Tap className="rm" onTap={onRemove}><text>×</text></Tap>
      </view>
      <view className="in3">
        <QuantityField label={t('Soni')} value={row.amount} onChange={(value) => onChange({ amount: value })}
          placeholder="0" />
        <Select label={t("O'lchov")} value={row.unit} onChange={(unit) => onChange({ unit })}
          options={units.map((unit) => ({ value: unit.name, label: t(unit.name) }))} />
        {canPrice && (
          <MoneyField label={t('Kelish narxi')} value={row.price} onChange={(price) => onChange({ price })}
            placeholder="0" />
        )}
      </view>
      <view className="mut sm inf">
        {canPrice && row.price !== '' && <text>= {number(whole(amount * row.price))}</text>}
        {row.item.tracks_stock && (
          <text>{t('qoldiq')} {quantity(row.item.stock)} → {quantity(row.item.stock + amount * size)} {t(row.item.unit)}</text>
        )}
      </view>
    </view>
  );
}

/** The form. `isReturn` means the goods go back to the supplier. */
export function StockInForm({ supplierId = '', isReturn = false }) {
  const { t, nav, app, tables, branch, seesCost, isOwner, act, newId, show } = useShop();
  const products = sellableItems(tables, branch.id);
  const suppliers = activeRows(tables, 'suppliers');
  const [rows, setRows] = useState([{ key: 1, item: null, amount: '', price: '' }]);
  const { values, set, change, error, isBusy, submit } = useForm({ supplierId, paid: '', method: 'cash', note: '' });
  const filled = rows.filter((row) => row.item && readNumber(row.amount) > 0);
  const total = filled.reduce((sum, row) => sum + whole(readNumber(row.amount) * (row.price || 0)), 0);
  const oldDebt = supplierRows(tables).find((row) => row.supplier.id === values.supplierId)?.debt ?? 0;

  const changeRow = (key, fields) => {
    let next = rows.map((row) => (row.key === key ? { ...row, ...fields } : row));
    // There is always an empty row for the next product.
    if (next.every((row) => row.item)) next = [...next, { key: Date.now(), item: null, amount: '', price: '' }];
    setRows(next);
    change({});
  };
  const check = () => {
    if (filled.length === 0) return t('Mol va sonini yozing.');
    if ((values.paid || 0) > total) return t("To'lov jami summadan ko'p bo'lmaydi.");
    return isOwner && !values.supplierId && (values.paid || 0) < total && total > 0
      ? t("Ta'minotchini tanlang yoki hammasini to'langan deb yozing.") : '';
  };
  const save = async () => {
    const before = tables.items;
    await act('stock_in.add', {
      id: newId(), happened_at: nowIso(), branch_id: branch.id, kind: isReturn ? 'return' : 'in',
      supplier_id: values.supplierId || null, note: values.note.trim(), method: values.method,
      ...(isOwner ? { paid: values.paid || 0 } : {}),
      lines: filled.map((row) => ({ id: newId(), item_id: row.item.id, qty: readNumber(row.amount), unit: row.unit,
        unit_size: unitsOf(row.item).find((unit) => unit.name === row.unit).size,
        price: seesCost && row.price !== '' ? row.price : null })),
    });
    show(t('Yozib qo\'yildi'));
    const ideas = isReturn || !seesCost ? []
      : priceIdeas(before, app.store.get().tables.items, filled.map((row) => row.item.id));
    if (ideas.length > 0 && isOwner) nav.replace('priceIdeas', { ideas });
    else nav.back();
  };

  return (
    <Sheet title={isReturn ? t("Ta'minotchiga qaytarish") : t('Mol keldi')}>
      {!seesCost && <text className="p mut sm">{t("Mol nomi va sonini yozing. Kelish narxini do'kon egasi yozadi.")}</text>}
      <Select label={t("Ta'minotchi")} value={values.supplierId} onChange={set.supplierId}
        options={[{ value: '', label: t('Tanlanmagan') },
          ...suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))]} />
      <Tap className="lnk" onTap={() => nav.open('supplierForm')}><text>+ {t("Yangi ta'minotchi")}</text></Tap>
      {rows.map((row) => (
        <DeliveryRow key={row.key} row={row} products={products} canPrice={seesCost}
          onChange={(fields) => changeRow(row.key, fields)}
          onRemove={() => setRows(rows.filter((one) => one.key !== row.key))} />
      ))}
      {seesCost && <view className="tot"><text>{t('Jami')}</text><text className="b">{money(total, t)}</text></view>}
      {isOwner && total > 0 && (
        <>
          <MoneyField label={`${isReturn ? t('Pul qaytdi') : t("Hozir to'ladim")}, ${t("so'm")}`} value={values.paid}
            onChange={set.paid} placeholder="0" />
          <view className="chips">
            <Tap className="chip" onTap={() => set.paid(total)}><text>{t("Hammasini to'ladim")}</text></Tap>
          </view>
          <Choice value={values.method} onChange={set.method}
            options={[{ value: 'cash', label: t('Naqd') }, { value: 'card', label: t('Karta') }]} />
          {values.supplierId && (
            <view className="insum">
              <view><text>{t('Hozirgi qarzim')}</text><text className="b">{number(oldDebt)}</text></view>
              <view>
                <text>{t("Qarzim bo'ladi")}</text>
                <text className="b">{number(oldDebt + (isReturn ? -1 : 1) * (total - (values.paid || 0)))}</text>
              </view>
            </view>
          )}
        </>
      )}
      <Field label={t('Izoh (ixtiyoriy)')} value={values.note} onChange={set.note} maxLength={300}
        placeholder={t('Masalan: chek raqami, muddati')} />
      <ErrorText>{error}</ErrorText>
      <Tap className="btn" isOff={isBusy} onTap={() => submit(save, check)}><text>{t("Yozib qo'yish")}</text></Tap>
    </Sheet>
  );
}
