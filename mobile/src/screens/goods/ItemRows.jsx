// Rows inside the product form: sizes (M6, M8) and bigger units (1 qop = 50 kg).
import { useShop } from '../../ui/context.jsx';
import { Input, MoneyField, QuantityField, Select } from '../../ui/fields.jsx';
import { Tap } from '../../ui/Tap.jsx';

/** Changes one row of a list. */
const changeRow = (rows, index, fields) =>
  rows.map((row, place) => (place === index ? { ...row, ...fields } : row));

/** Removes one row of a list. */
const removeRow = (rows, index) => rows.filter((_, place) => place !== index);

/** Sizes of a product. Each has its own price and stock. */
export function SizeRows({ sizes, price, isCounted, onChange }) {
  const { t } = useShop();
  return (
    <>
      <text className="h3 lbl">{t("O'lchamlar (masalan M6, M8, M10)")}</text>
      {sizes.map((size, index) => (
        <view className="vrow" key={size.id ?? index}>
          <Input placeholder="M8" value={size.name} maxLength={60}
            onChange={(name) => onChange(changeRow(sizes, index, { name }))} />
          <MoneyField value={size.price} placeholder={t('Narxi')}
            onChange={(value) => onChange(changeRow(sizes, index, { price: value }))} />
          {isCounted ? (
            <QuantityField value={size.stock} placeholder={t('Qoldiq')}
              onChange={(value) => onChange(changeRow(sizes, index, { stock: value }))} />
          ) : <view />}
          <Tap className="lnk"
            onTap={() => onChange(removeRow(sizes, index))}><text>×</text></Tap>
        </view>
      ))}
      <Tap className="lnk"
        onTap={() => onChange([...sizes, { name: '', price, stock: '' }])}><text>+ {t("O'lcham qo'shish")}</text></Tap>
    </>
  );
}

/** Bigger units of a product with their size and price. */
export function UnitRows({ rows, base, choices, onChange }) {
  const { t } = useShop();
  const free = choices.filter((unit) => unit !== base);
  return (
    <>
      <text className="h3 lbl">{t('Boshqa birlikda sotish (qop, quti, tonna)')}</text>
      {rows.map((row, index) => (
        <view className="vrow a" key={index}>
          <text>1</text>
          <Select value={row.name} options={free.map((unit) => ({ value: unit, label: t(unit) }))}
            onChange={(name) => onChange(changeRow(rows, index, { name }))} />
          <text>=</text>
          <QuantityField value={row.size}
            onChange={(value) => onChange(changeRow(rows, index, { size: value }))} />
          <text>{t(base)}</text>
          <Tap className="lnk"
            onTap={() => onChange(removeRow(rows, index))}><text>×</text></Tap>
          <view className="wide">
            <MoneyField value={row.price} placeholder={t('Shu birlikning narxi (ixtiyoriy)')} onChange={(value) => onChange(changeRow(rows, index, { price: value }))} />
          </view>
        </view>
      ))}
      <Tap className="lnk" onTap={() => onChange([...rows,
        { name: free.includes('qop') ? 'qop' : free[0], size: '', price: '' }])}><text>+ {t("Birlik qo'shish")}</text></Tap>
    </>
  );
}
